// Workshop helpers: allowed values, form <-> API conversion and reading a monster from an uploaded JSON file.

import { CR_VALUES } from '../api/dndApi.js';
import { isDamageFormula } from './dice.js';
import { ABILITY_KEYS, SPEED_MODES, FEATURE_LISTS, TEXT_FIELDS, EMPTY_DETAILS, MAX_ENTRIES, normalizeDetails } from './statblock.js';

export const SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'];
export const TYPES = ['aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey', 'fiend',
  'giant', 'humanoid', 'monstrosity', 'ooze', 'plant', 'undead'];
export { CR_VALUES };

export const EMPTY_MONSTER = {
  name: '', size: 'Medium', type: 'monstrosity', challenge_rating: '1', armor_class: '12', hit_points: '20', description: '',
};

/* ---------- details: API (numbers) <-> form (strings in inputs) ---------- */

/** API details → form values: numbers become strings for the inputs */
export function detailsForForm(details) {
  const d = normalizeDetails(details);
  return {
    ...d,
    speed: { ...Object.fromEntries(SPEED_MODES.map((m) => [m, String(d.speed[m] ?? 0)])), hover: Boolean(d.speed.hover) },
    abilities: Object.fromEntries(ABILITY_KEYS.map((k) => [k, String(d.abilities[k])])),
    ...Object.fromEntries(FEATURE_LISTS.map(([key]) => [key, d[key].map((f) => ({ ...f }))])),
  };
}

export const EMPTY_DETAILS_FORM = detailsForForm(EMPTY_DETAILS);

/** Form values → what the API expects (empty inputs are left out, the server puts defaults there) */
export function detailsForApi(form) {
  const number = (value) => (String(value).trim() === '' ? '' : Number(value));
  return {
    alignment: form.alignment.trim(),
    armorType: form.armorType.trim(),
    hitDice: form.hitDice.trim(),
    speed: { ...Object.fromEntries(SPEED_MODES.map((m) => [m, number(form.speed[m])])), hover: form.speed.hover },
    abilities: Object.fromEntries(ABILITY_KEYS.map((k) => [k, number(form.abilities[k])])),
    savingThrows: form.savingThrows,
    ...Object.fromEntries(TEXT_FIELDS.map((key) => [key, form[key].trim()])),
    ...Object.fromEntries(FEATURE_LISTS.map(([key]) => [key, form[key]
      .filter((f) => f.name.trim() || f.description.trim())
      .map((f) => ({ name: f.name.trim(), description: f.description.trim() }))])),
  };
}

/* ---------- import from a JSON file ---------- */

const SHORT_TO_KEY = { STR: 'strength', DEX: 'dexterity', CON: 'constitution', INT: 'intelligence', WIS: 'wisdom', CHA: 'charisma' };
const signedText = (n) => (n >= 0 ? `+${n}` : String(n));

/** ["fire", { name: "Poisoned" }] or "fire, cold" → "fire, Poisoned" */
const listText = (value) => (Array.isArray(value)
  ? value.map((item) => (typeof item === 'string' ? item : item?.name ?? '')).filter(Boolean).join(', ')
  : String(value ?? ''));

/** { walk: "40 ft.", fly: "80 ft.", hover: true } or { walk: 40 } → numbers */
function speedFrom(value) {
  const speed = { ...EMPTY_DETAILS.speed };
  if (value && typeof value === 'object') {
    for (const mode of SPEED_MODES) {
      if (value[mode] !== undefined) speed[mode] = Number.parseInt(value[mode], 10) || 0;
    }
    speed.hover = value.hover === true;
  } else if (value !== undefined) {
    speed.walk = Number.parseInt(value, 10) || 30;
  }
  return speed;
}

/** { darkvision: "60 ft.", passive_perception: 13 } or a string → "darkvision 60 ft." (passive Perception is counted by the site) */
function sensesFrom(value) {
  if (value && typeof value === 'object') {
    return Object.entries(value).filter(([sense]) => sense !== 'passive_perception')
      .map(([sense, v]) => `${sense.replace('_', ' ')} ${v}`).join(', ');
  }
  return String(value ?? '').replace(/,?\s*passive perception\s*\d+/i, '');
}

/** SRD armor: [{ type: "natural", value: 18 }] → "natural armor"; our export: armor_type */
function armorTypeFrom(data) {
  if (typeof data.armor_type === 'string') return data.armor_type;
  const first = Array.isArray(data.armor_class) ? data.armor_class[0] : null;
  if (!first || first.type === 'dex') return '';
  if (first.type === 'natural') return 'natural armor';
  if (first.type === 'armor' && Array.isArray(first.armor)) return first.armor.map((a) => a.name.toLowerCase()).join(', ');
  return String(first.type ?? '');
}

const featuresFrom = (list, max) => (Array.isArray(list) ? list : [])
  .filter((f) => f?.name)
  .slice(0, max)
  .map((f) => ({ name: String(f.name).slice(0, 60), description: String(f.desc ?? f.description ?? '').slice(0, 2000) }));

/** Our actions ({ attackBonus, damage: "2d6+3 slashing" }) or SRD actions ({ attack_bonus, damage: [...], desc }) */
export function actionsFrom(list) {
  return (Array.isArray(list) ? list : []).filter((a) => a?.name).slice(0, MAX_ENTRIES).map((a) => {
    let damage = a.damage ?? '';
    if (Array.isArray(damage)) {
      damage = damage
        .filter((part) => typeof part?.damage_dice === 'string')
        .map((part) => `${part.damage_dice.replace(/\s/g, '')} ${part.damage_type?.name?.toLowerCase() ?? ''}`.trim())
        .join('; ');
    }
    if (damage && !isDamageFormula(damage)) damage = '';
    const bonus = a.attackBonus ?? a.attack_bonus;
    return {
      name: String(a.name).slice(0, 60),
      attackBonus: typeof bonus === 'number' ? bonus : '',
      damage,
      description: String(a.description ?? a.desc ?? '').slice(0, 300),
    };
  });
}

/**
 * Accepts our own export (/api/homebrew/{id}/export), a stat block exported from the bestiary
 * (/api/monsters/{index}/export) or any D&D 5e API monster.
 * → { values, details, actions } ready for the form
 */
export function monsterFromJson(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('The file does not contain a monster object.');
  if (!data.name) throw new Error('The file has no "name" field — is it a monster?');
  const ac = Array.isArray(data.armor_class) ? data.armor_class[0]?.value : data.armor_class ?? data.armorClass;
  const desc = Array.isArray(data.desc) ? data.desc.join(' ') : data.desc ?? data.description;
  const size = SIZES.find((s) => s.toLowerCase() === String(data.size ?? '').toLowerCase());
  const type = String(data.type ?? '').toLowerCase();

  // SRD proficiencies: [{ proficiency: { name: "Saving Throw: DEX" }, value: 6 }, { …"Skill: Perception" }]
  const proficiencies = Array.isArray(data.proficiencies) ? data.proficiencies : [];
  const fromProficiencies = (prefix) => proficiencies.filter((p) => p.proficiency?.name?.startsWith(prefix));
  const savingThrows = Array.isArray(data.saving_throws)
    ? data.saving_throws
    : fromProficiencies('Saving Throw: ').map((p) => SHORT_TO_KEY[p.proficiency.name.slice(14)]).filter(Boolean);
  const skills = typeof data.skills === 'string'
    ? data.skills
    : fromProficiencies('Skill: ').map((p) => `${p.proficiency.name.slice(7)} ${signedText(p.value)}`).join(', ');

  const details = normalizeDetails({
    alignment: String(data.alignment ?? '').slice(0, 40),
    armorType: armorTypeFrom(data).slice(0, 40),
    hitDice: String(data.hit_points_roll ?? data.hit_dice ?? '').replace(/\s/g, ''),
    speed: speedFrom(data.speed),
    abilities: Object.fromEntries(ABILITY_KEYS.map((k) => [k, Number(data[k] ?? data.abilities?.[k] ?? 10)])),
    savingThrows,
    skills: skills.slice(0, 200),
    damageVulnerabilities: listText(data.damage_vulnerabilities).slice(0, 200),
    damageResistances: listText(data.damage_resistances).slice(0, 200),
    damageImmunities: listText(data.damage_immunities).slice(0, 200),
    conditionImmunities: listText(data.condition_immunities).slice(0, 200),
    senses: sensesFrom(data.senses).slice(0, 200),
    languages: String(data.languages ?? '').slice(0, 200),
    traits: featuresFrom(data.special_abilities ?? data.traits, MAX_ENTRIES),
    reactions: featuresFrom(data.reactions, MAX_ENTRIES),
    legendaryActions: featuresFrom(data.legendary_actions ?? data.legendaryActions, MAX_ENTRIES),
  });

  return {
    values: {
      name: String(data.name).slice(0, 60),
      size: size ?? EMPTY_MONSTER.size,
      type: TYPES.includes(type) ? type : EMPTY_MONSTER.type,
      challenge_rating: String(data.challenge_rating ?? data.challengeRating ?? EMPTY_MONSTER.challenge_rating),
      armor_class: String(ac ?? EMPTY_MONSTER.armor_class),
      hit_points: String(data.hit_points ?? data.hitPoints ?? EMPTY_MONSTER.hit_points),
      description: String(desc ?? '').slice(0, 5000),
    },
    details: detailsForForm(details),
    actions: actionsFrom(data.actions),
  };
}

/** File → text, wrapped in a Promise (FileReader works with events) */
export function readTextFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result)));
    reader.addEventListener('error', () => reject(new Error('The file could not be read.')));
    reader.readAsText(file);
  });
}
