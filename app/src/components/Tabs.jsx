import { useId, useRef, useState } from 'react';

/**
 * Accessible tabs (WAI-ARIA pattern): role="tablist", arrow keys move between tabs.
 * tabs = [{ id: 'stats', label: 'Stats', content: <…/> }, …]
 */
export default function Tabs({ tabs, label }) {
  const [current, setCurrent] = useState(tabs[0].id);
  const base = useId();
  const buttons = useRef({});

  const onKeyDown = (event) => {
    const i = tabs.findIndex((tab) => tab.id === current);
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = tabs[(i + step + tabs.length) % tabs.length].id;
    setCurrent(next);
    buttons.current[next]?.focus();
    event.preventDefault();
  };

  return (
    <div className="tabs">
      <div className="tabs__list" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            ref={(el) => { buttons.current[tab.id] = el; }}
            type="button"
            role="tab"
            id={`${base}-${tab.id}-tab`}
            aria-controls={`${base}-${tab.id}`}
            aria-selected={tab.id === current}
            tabIndex={tab.id === current ? 0 : -1}
            className="tabs__tab"
            onClick={() => setCurrent(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        // every panel stays in the page (hidden), so "Print" prints all of them
        <section key={tab.id} role="tabpanel" id={`${base}-${tab.id}`} aria-labelledby={`${base}-${tab.id}-tab`}
          className="tabs__panel" hidden={tab.id !== current}>
          {tab.content}
        </section>
      ))}
    </div>
  );
}
