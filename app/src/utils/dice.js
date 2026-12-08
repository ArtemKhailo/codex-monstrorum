// Dice for React pages (Workshop monsters, characters). The same rules as js/dice.js from Lab 3.
// Rolls happen only in the browser and are not sent anywhere.

// "2d6+3 slashing"; several parts are separated by ";" — the same rule as on the server
export const DAMAGE_PART_RE = /^\d{1,2}d(4|6|8|10|12|20|100)([+-]\d{1,3})?( [a-z][a-z ]{0,19})?$/;
export const isDamageFormula = (text) => text.split(';').map((part) => part.trim().toLowerCase().replace(/\s+/g, ' ')).every((part) => DAMAGE_PART_RE.test(part));

export const rollDie = (sides) => 1 + Math.floor(Math.random() * sides);
const sum = (list) => list.reduce((a, b) => a + b, 0);
const withSign = new Intl.NumberFormat('en-US', { signDisplay: 'always' });
export const signed = (n) => withSign.format(n);

/** normal: one d20; advantage: two, keep the higher; disadvantage: two, keep the lower */
export function rollD20(mode = 'normal') {
  if (mode === 'normal') {
    const roll = rollDie(20);
    return { kept: roll, text: `d20: ${roll}` };
  }
  const a = rollDie(20);
  const b = rollDie(20);
  const kept = mode === 'advantage' ? Math.max(a, b) : Math.min(a, b);
  return { kept, text: `2d20 [${a}, ${b}] → ${kept}` };
}

export function rollAttack(bonus, mode) {
  const d20 = rollD20(mode);
  const note = d20.kept === 20 ? ' — natural 20!' : d20.kept === 1 ? ' — natural 1' : '';
  return { total: d20.kept + bonus, details: `${d20.text} ${signed(bonus)}${note}`, natural: d20.kept };
}

export function rollDamage(formula) {
  const parts = formula.split(';').map((part) => {
    const [, count, sides, modifier = '0', type = ''] = part.trim().match(/^(\d+)d(\d+)([+-]\d+)?\s*(.*)$/);
    const rolls = Array.from({ length: Number(count) }, () => rollDie(Number(sides)));
    const total = Math.max(0, sum(rolls) + Number(modifier));
    const mod = Number(modifier) ? ` ${signed(Number(modifier))}` : '';
    return { total, text: `${count}d${sides} [${rolls.join(', ')}]${mod} = ${total}${type ? ` ${type}` : ''}` };
  });
  return { total: sum(parts.map((p) => p.total)), details: parts.map((p) => p.text).join('; ') };
}
