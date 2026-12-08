'use strict';
/* =====================================================================
   Codex Monstrorum — Lab 3: dice rolls on the monster page
   ---------------------------------------------------------------------
   Attack buttons roll d20 + bonus, damage buttons roll the damage dice.
   BONUS TASK: the same "click" on an Attack button runs a different
   function depending on the mode the user picked (Normal / Advantage /
   Disadvantage). The choice is made ONLY by the event system:
   every radio button's "change" event removes the old click handler
   from the Attack buttons and attaches a new one. No if/switch/ternary
   decides which roll to make.
   Rolls stay in the browser — nobody else sees them.
   ===================================================================== */

const LOG_LIMIT = 8;
const resultBox = document.getElementById('dice-result');
const log = document.getElementById('roll-log');
const attackButtons = document.querySelectorAll('.roll-btn[data-roll="attack"]');
const damageButtons = document.querySelectorAll('.roll-btn[data-roll="damage"]');

/* ---------- Dice ---------- */

const rollDie = (sides) => Math.floor(Math.random() * sides) + 1;
const rollMany = (count, sides) => Array.from({ length: count }, () => rollDie(sides));
const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);
const withSign = new Intl.NumberFormat('en-US', { signDisplay: 'always' }); // 14 → "+14"
const signed = (n) => withSign.format(n);

// Notes for special d20 results — a lookup table instead of if/else
const D20_NOTES = Array(21).fill('');
D20_NOTES[20] = ' — natural 20!';
D20_NOTES[1] = ' — natural 1';

// "2d10+8 piercing" → { count: 2, sides: 10, modifier: 8, type: "piercing" }
function parseDamage(part) {
  const match = part.trim().match(/^(\d+)d(\d+)([+-]\d+)?\s*(.*)$/i);
  return {
    count: Number(match[1]),
    sides: Number(match[2]),
    modifier: Number(match[3] ?? 0),
    type: match[4],
  };
}

/* ---------- Three ways to roll a d20 (one per mode) ---------- */

function d20Normal() {
  const roll = rollDie(20);
  return { kept: roll, text: `d20: ${roll}` };
}
function d20Advantage() {
  const rolls = [rollDie(20), rollDie(20)];
  const kept = Math.max(...rolls);
  return { kept, text: `advantage [${rolls.join(', ')}] → ${kept}` };
}
function d20Disadvantage() {
  const rolls = [rollDie(20), rollDie(20)];
  const kept = Math.min(...rolls);
  return { kept, text: `disadvantage [${rolls.join(', ')}] → ${kept}` };
}

/* ---------- Showing results on the page ---------- */

function report(button, title, total, details, kept) {
  // big result in the dice tray
  resultBox.innerHTML = '';
  const strong = document.createElement('strong');
  strong.textContent = total;
  resultBox.append(`${title}: `, strong, ` (${details})`);
  resultBox.classList.toggle('is-crit', kept === 20);
  resultBox.classList.toggle('is-fumble', kept === 1);

  // small result right next to the button
  const inline = button.parentElement.querySelector('.roll-inline');
  inline.textContent = `= ${total}`;

  // entry at the top of the roll log, old entries drop off the bottom
  const item = document.createElement('li');
  item.textContent = `${title}: ${total} — ${details}`;
  log.prepend(item);
  [...log.children].slice(LOG_LIMIT).forEach((old) => old.remove());

  // little shake animation (CSS @keyframes dice-shake), restarted on every click
  button.classList.remove('is-rolling');
  void button.offsetWidth;
  button.classList.add('is-rolling');
}

// Builds a click handler for attack buttons from one of the d20 functions
function makeAttackHandler(rollD20) {
  return (event) => {
    const button = event.currentTarget;
    const bonus = Number(button.dataset.bonus);
    const d20 = rollD20();
    const total = d20.kept + bonus;
    const note = D20_NOTES[d20.kept];
    report(button, `${button.dataset.name} attack`, total, `${d20.text} ${signed(bonus)}${note}`, d20.kept);
  };
}

const attackNormal = makeAttackHandler(d20Normal);
const attackAdvantage = makeAttackHandler(d20Advantage);
const attackDisadvantage = makeAttackHandler(d20Disadvantage);

/* ---------- BONUS: switching handlers through events only ---------- */

let currentAttack = attackNormal;

function useAttackHandler(handler) {
  attackButtons.forEach((button) => {
    button.removeEventListener('click', currentAttack);
    button.addEventListener('click', handler);
  });
  currentAttack = handler;
}

// each radio knows its own handler — the browser tells us which radio was chosen
document.getElementById('mode-normal').addEventListener('change', () => useAttackHandler(attackNormal));
document.getElementById('mode-advantage').addEventListener('change', () => useAttackHandler(attackAdvantage));
document.getElementById('mode-disadvantage').addEventListener('change', () => useAttackHandler(attackDisadvantage));

attackButtons.forEach((button) => button.addEventListener('click', currentAttack));

/* ---------- Damage ---------- */

damageButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const parts = button.dataset.dice.split(';').map(parseDamage);
    let total = 0;
    const details = parts.map((dmg) => {
      const rolls = rollMany(dmg.count, dmg.sides);
      const value = sum(rolls) + dmg.modifier;
      total += value;
      const modifier = dmg.modifier === 0 ? '' : ` ${signed(dmg.modifier)}`; // damage is not part of the bonus task
      return `${dmg.count}d${dmg.sides} [${rolls.join(', ')}]${modifier} = ${value} ${dmg.type}`;
    });
    report(button, `${button.dataset.name} damage`, total, details.join('; '), 0);
  });
});
