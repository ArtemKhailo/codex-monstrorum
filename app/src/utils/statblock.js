// The full stat block of a Workshop monster (course project): the same parts an SRD monster has.
// Shared by the server (validation, export) and React (form, stat block) — plain JavaScript, no JSX.

import { abilityModifier, signed } from './format.js';

export const ABILITY_KEYS = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
export const ABILITY_SHORT = { strength: 'Str', dexterity: 'Dex', constitution: 'Con', intelligence: 'Int', wisdom: 'Wis', charisma: 'Cha' };
export const SPEED_MODES = ['walk', 'fly', 'swim', 'climb', 'burrow'];
// One limit for the whole stat block: actions + traits + reactions + legendary actions together
export const MAX_ENTRIES = 30;
export const MAX_HIT_POINTS = 9999;
export const FEATURE_LISTS = [
  ['traits', 'Traits'],
  ['reactions', 'Reactions'],
  ['legendaryActions', 'Legendary Actions'],
];
export const TEXT_FIELDS = ['skills', 'damageVulnerabilities', 'damageResistances', 'damageImmunities', 'conditionImmunities', 'senses', 'languages'];

// "10d8+10": dice for hit points (no d100 here)
export const HIT_DICE_RE = /^(\d{1,3})d(4|6|8|10|12|20)([+-]\d{1,4})?$/;
/** Hit die by creature size (Monster Manual) */
export const HIT_DIE_BY_SIZE = { Tiny: 4, Small: 6, Medium: 8, Large: 10, Huge: 12, Gargantuan: 20 };

const XP = {
  0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900,
  9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000,
  19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000,
  29: 135000, 30: 155000,
};
export const xpForCr = (cr) => XP[cr] ?? 0;

/** CR 0–4 → +2, 5–8 → +3, … 29–30 → +9 */
export const proficiencyBonus = (cr) => 2 + Math.floor(Math.max(0, Math.ceil(cr) - 1) / 4);

/** "10d8+10" → 55 (average of the dice + modifier) or null */
export function averageHitPoints(hitDice) {
  const found = HIT_DICE_RE.exec(String(hitDice ?? '').replace(/\s/g, ''));
  if (!found) return null;
  const [, count, sides, bonus] = found;
  return Math.max(1, Math.floor(Number(count) * (Number(sides) + 1) / 2) + Number(bonus ?? 0));
}

/** Suggested hit dice for the HP and Constitution: Medium, 55 HP, Con 13 → "10d8+10" */
export function suggestHitDice(size, hitPoints, constitution) {
  const sides = HIT_DIE_BY_SIZE[size] ?? 8;
  const mod = abilityModifier(Number(constitution) || 10);
  const perDie = (sides + 1) / 2 + mod;
  const count = Math.min(999, Math.max(1, Math.round(Number(hitPoints) / Math.max(perDie, 1))));
  const bonus = count * mod;
  return `${count}d${sides}${bonus ? signed(bonus) : ''}`;
}

export const EMPTY_DETAILS = {
  alignment: '',
  armorType: '',
  hitDice: '',
  speed: { walk: 30, fly: 0, swim: 0, climb: 0, burrow: 0, hover: false },
  abilities: { strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 },
  savingThrows: [],
  skills: '',
  damageVulnerabilities: '',
  damageResistances: '',
  damageImmunities: '',
  conditionImmunities: '',
  senses: '',
  languages: '',
  traits: [],
  reactions: [],
  legendaryActions: [],
};

/** Whatever is stored (older monsters have nothing) → a complete details object */
export function normalizeDetails(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const list = (value) => (Array.isArray(value) ? value.filter((f) => f && f.name).map((f) => ({ name: String(f.name), description: String(f.description ?? '') })) : []);
  return {
    ...EMPTY_DETAILS,
    ...Object.fromEntries(['alignment', 'armorType', 'hitDice', ...TEXT_FIELDS].map((key) => [key, typeof d[key] === 'string' ? d[key] : ''])),
    speed: { ...EMPTY_DETAILS.speed, ...(d.speed ?? {}) },
    abilities: { ...EMPTY_DETAILS.abilities, ...(d.abilities ?? {}) },
    savingThrows: Array.isArray(d.savingThrows) ? d.savingThrows.filter((k) => ABILITY_KEYS.includes(k)) : [],
    traits: list(d.traits),
    reactions: list(d.reactions),
    legendaryActions: list(d.legendaryActions),
  };
}

/* ---------- text for the stat block ---------- */

/** { walk: 30, fly: 60, hover: true } → "30 ft., fly 60 ft. (hover)" */
export function speedText(speed) {
  const parts = SPEED_MODES
    .filter((mode) => mode === 'walk' || speed[mode] > 0)
    .map((mode) => {
      const feet = `${speed[mode] ?? 0} ft.`;
      if (mode === 'walk') return feet;
      return mode === 'fly' && speed.hover ? `fly ${feet} (hover)` : `${mode} ${feet}`;
    });
  return parts.join(', ');
}

/** ["dexterity", "wisdom"] at CR 3 with Dex 14, Wis 12 → "Dex +4, Wis +3" */
export function savingThrowsText(details, cr) {
  const bonus = proficiencyBonus(cr);
  return ABILITY_KEYS
    .filter((key) => details.savingThrows.includes(key))
    .map((key) => `${ABILITY_SHORT[key]} ${signed(abilityModifier(details.abilities[key]) + bonus)}`)
    .join(', ');
}

/** 10 + Perception: the bonus written in Skills ("Perception +5"), otherwise the Wisdom modifier */
export function passivePerception(details) {
  const found = /perception\s*([+-]\s*\d+)/i.exec(details.skills);
  const bonus = found ? Number(found[1].replace(/\s/g, '')) : abilityModifier(details.abilities.wisdom);
  return 10 + bonus;
}

/** "darkvision 60 ft." → "darkvision 60 ft., passive Perception 13" */
export function sensesText(details) {
  const own = details.senses.trim().replace(/,?\s*passive perception\s*\d+/i, '');
  return [own, `passive Perception ${passivePerception(details)}`].filter(Boolean).join(', ');
}
