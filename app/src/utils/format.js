const FRACTIONS = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };

export const formatCr = (cr) => FRACTIONS[cr] ?? String(cr);

export const abilityModifier = (score) => Math.floor((score - 10) / 2);

const withSign = new Intl.NumberFormat('en-US', { signDisplay: 'always' });
export const signed = (n) => withSign.format(n);

export const capitalize = (text = '') => text.charAt(0).toUpperCase() + text.slice(1);

/** "Large dragon (chromatic), chaotic evil" */
export function describeCreature({ size, type, subtype, alignment }) {
  const kind = subtype ? `${type} (${subtype})` : type;
  return [`${size} ${kind}`, alignment].filter(Boolean).join(', ');
}

/** armor_class is an array of { type, value } in the current API, a number in older versions */
export function formatArmorClass(armorClass) {
  if (!Array.isArray(armorClass)) return String(armorClass ?? '—');
  return armorClass
    .map(({ value, type }) => (type && type !== 'dex' ? `${value} (${type} armor)` : String(value)))
    .join(', ');
}

/** { walk: "40 ft.", fly: "80 ft.", hover: true } → "40 ft., fly 80 ft." */
export function formatSpeed(speed = {}) {
  return Object.entries(speed)
    .filter(([, value]) => typeof value === 'string')
    .map(([mode, value]) => (mode === 'walk' ? value : `${mode} ${value}`))
    .join(', ');
}

/** { darkvision: "60 ft.", passive_perception: 13 } → "darkvision 60 ft., passive Perception 13" */
export function formatSenses(senses = {}) {
  return Object.entries(senses)
    .map(([sense, value]) => (sense === 'passive_perception'
      ? `passive Perception ${value}`
      : `${sense.replace('_', ' ')} ${value}`))
    .join(', ');
}

export function formatCoordinates({ latitude, longitude }) {
  const lat = `${Math.abs(latitude).toFixed(2)}° ${latitude >= 0 ? 'N' : 'S'}`;
  const lon = `${Math.abs(longitude).toFixed(2)}° ${longitude >= 0 ? 'E' : 'W'}`;
  return `${lat}, ${lon}`;
}

/** Where a comment lives: an SRD monster page, or a Workshop monster (stored as "hb:<id>") */
export const commentTargetHref = (index) => (String(index).startsWith('hb:')
  ? `/workshop/${String(index).slice(3)}`
  : `/monster.html?index=${encodeURIComponent(index)}`);
