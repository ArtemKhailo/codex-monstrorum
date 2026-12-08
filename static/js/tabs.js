'use strict';
/* =====================================================================
   Codex Monstrorum — tabs and the Print button on server-rendered pages.
   <div data-tabs="Label">
     <div data-tab-panel="Stats">…</div>
     <div data-tab-panel="Actions">…</div>
   </div>
   Without JavaScript all panels are simply shown one after another.
   With it they become tabs (WAI-ARIA tabs pattern: arrow keys move between tabs).
   [data-print] buttons open the browser's print dialog ("Save as PDF").
   ===================================================================== */

document.querySelectorAll('[data-tabs]').forEach((container, n) => {
  const panels = [...container.querySelectorAll(':scope > [data-tab-panel]')];
  if (panels.length < 2) return;

  const list = document.createElement('div');
  list.className = 'tabs__list';
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', container.dataset.tabs);

  const tabs = panels.map((panel, i) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'tabs__tab';
    tab.textContent = panel.dataset.tabPanel;
    tab.id = `tab-${n}-${i}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `panel-${n}-${i}`);
    panel.id = `panel-${n}-${i}`;
    panel.className = 'tabs__panel';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    list.append(tab);
    return tab;
  });

  const select = (index, focus = false) => {
    tabs.forEach((tab, i) => {
      const active = i === index;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[i].hidden = !active;
    });
    if (focus) tabs[index].focus();
  };

  list.addEventListener('click', (event) => {
    const i = tabs.indexOf(event.target.closest('[role="tab"]'));
    if (i !== -1) select(i);
  });
  list.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const current = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    select((current + step + tabs.length) % tabs.length, true);
  });

  container.classList.add('tabs');
  container.prepend(list);

  // a link to an action (e.g. #bite) opens the tab that contains it
  const target = location.hash && container.querySelector(location.hash.replace(/[^#\w-]/g, ''));
  select(target ? Math.max(0, panels.findIndex((panel) => panel.contains(target))) : 0);
});

document.querySelectorAll('[data-print]').forEach((button) => {
  button.hidden = false;
  button.addEventListener('click', () => window.print());
});
