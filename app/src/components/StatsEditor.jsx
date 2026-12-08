import { abilityModifier, signed } from '../utils/format.js';
import { ABILITY_KEYS, ABILITY_SHORT, proficiencyBonus, passivePerception, normalizeDetails } from '../utils/statblock.js';

const ALIGNMENTS = ['lawful good', 'neutral good', 'chaotic good', 'lawful neutral', 'neutral', 'chaotic neutral',
  'lawful evil', 'neutral evil', 'chaotic evil', 'unaligned', 'any alignment'];
const LONG = { strength: 'Strength', dexterity: 'Dexterity', constitution: 'Constitution', intelligence: 'Intelligence', wisdom: 'Wisdom', charisma: 'Charisma' };

const EXTRA_SPEEDS = [['fly', 'Fly'], ['swim', 'Swim'], ['climb', 'Climb'], ['burrow', 'Burrow']];

const DEFENCES = [
  ['damageVulnerabilities', 'Damage vulnerabilities', 'bludgeoning'],
  ['damageResistances', 'Damage resistances', 'cold; bludgeoning, piercing, and slashing from nonmagical attacks'],
  ['damageImmunities', 'Damage immunities', 'fire, poison'],
  ['conditionImmunities', 'Condition immunities', 'charmed, frightened'],
];

/**
 * Speed, ability scores, saving throws, skills, defences, senses and languages of a Workshop monster.
 * The numbers that follow from others (modifiers, save bonuses, passive Perception) are counted as you type.
 */
export default function StatsEditor({ details, onChange, fieldErrors, cr }) {
  const set = (key, value) => onChange({ ...details, [key]: value });
  const setIn = (group, key, value) => onChange({ ...details, [group]: { ...details[group], [key]: value } });
  // ticking a movement gives it 30 ft. to start with; unticking sets it back to 0 (= the monster has none)
  const toggleSpeed = (mode, on) => onChange({
    ...details,
    speed: { ...details.speed, [mode]: on ? '30' : '0', ...(mode === 'fly' && !on ? { hover: false } : {}) },
  });
  const toggleSave = (key) => set('savingThrows', details.savingThrows.includes(key)
    ? details.savingThrows.filter((k) => k !== key)
    : [...details.savingThrows, key]);

  const score = (key) => Number(details.abilities[key]) || 10;
  const bonus = proficiencyBonus(Number(cr) || 0);
  const errorOf = (name) => fieldErrors[name] && <p className="field-error" id={`h-${name}-error`}>{fieldErrors[name]}</p>;
  const aria = (name) => ({ id: `h-${name}`, name, 'aria-invalid': fieldErrors[name] ? 'true' : undefined, 'aria-describedby': fieldErrors[name] ? `h-${name}-error` : undefined });
  const firstAbilityError = ABILITY_KEYS.find((key) => fieldErrors[key]);
  const passive = passivePerception(normalizeDetails({ ...details, abilities: { ...details.abilities, wisdom: score('wisdom') } }));

  return (
    <>
      <fieldset className="speed-editor">
        <legend>Speed (feet)</legend>
        <div className="field speed-editor__walk">
          <label htmlFor="h-speed-walk">Walk</label>
          <input id="h-speed-walk" type="number" min="0" max="9999" step="5" value={details.speed.walk}
            onChange={(e) => setIn('speed', 'walk', e.target.value)} aria-invalid={fieldErrors.speed ? 'true' : undefined} />
        </div>
        {/* other kinds of movement: only for monsters that have them — a tick shows the field */}
        {EXTRA_SPEEDS.map(([mode, label]) => {
          const on = Number(details.speed[mode]) > 0;
          return (
            <div className="speed-editor__extra" key={mode}>
              <label className="choice">
                <input type="checkbox" checked={on} onChange={(e) => toggleSpeed(mode, e.target.checked)} /> {label}
              </label>
              {on && (
                <span className="speed-editor__value">
                  <input id={`h-speed-${mode}`} type="number" min="5" max="9999" step="5" value={details.speed[mode]}
                    onChange={(e) => setIn('speed', mode, e.target.value)} aria-label={`${label} speed in feet`}
                    aria-invalid={fieldErrors.speed ? 'true' : undefined} />
                  <span>ft.</span>
                  {mode === 'fly' && (
                    <label className="choice">
                      <input type="checkbox" checked={details.speed.hover} onChange={(e) => setIn('speed', 'hover', e.target.checked)} /> hover
                    </label>
                  )}
                </span>
              )}
            </div>
          );
        })}
        {fieldErrors.speed && <p className="field-error">{fieldErrors.speed}</p>}
      </fieldset>

      <fieldset className="abilities-editor">
        <legend>Ability scores</legend>
        {ABILITY_KEYS.map((key) => (
          <div className="field" key={key}>
            <label htmlFor={`h-${key}`}><abbr title={LONG[key]}>{ABILITY_SHORT[key].toUpperCase()}</abbr></label>
            <input type="number" min="1" max="30" value={details.abilities[key]} onChange={(e) => setIn('abilities', key, e.target.value)} {...aria(key)} />
            <span className="ability-mod" aria-label={`${LONG[key]} modifier`}>{signed(abilityModifier(score(key)))}</span>
          </div>
        ))}
        {firstAbilityError && <p className="field-error" id={`h-${firstAbilityError}-error`}>{fieldErrors[firstAbilityError]}</p>}
      </fieldset>

      <fieldset className="abilities-editor saves-editor">
        <legend>Saving throw proficiencies</legend>
        <p className="hint">Proficiency bonus at this CR: {signed(bonus)}. The site adds it to the ability modifier.</p>
        {ABILITY_KEYS.map((key) => (
          <label className="choice" key={key}>
            <input type="checkbox" checked={details.savingThrows.includes(key)} onChange={() => toggleSave(key)} />
            {' '}{ABILITY_SHORT[key]} <span className="hint">{signed(abilityModifier(score(key)) + (details.savingThrows.includes(key) ? bonus : 0))}</span>
          </label>
        ))}
        {errorOf('savingThrows')}
      </fieldset>

      <div className="summon-form__grid summon-form__grid--2">
        <div className="field">
          <label htmlFor="h-skills">Skills</label>
          <input type="text" maxLength="200" value={details.skills} placeholder="Perception +4, Stealth +6" onChange={(e) => set('skills', e.target.value)} {...aria('skills')} />
          {errorOf('skills')}
        </div>
        <div className="field">
          <label htmlFor="h-senses">Senses</label>
          <input type="text" maxLength="200" value={details.senses} placeholder="darkvision 60 ft." onChange={(e) => set('senses', e.target.value)} {...aria('senses')} />
          <p className="hint">+ passive Perception {passive} (counted from Wisdom or a Perception skill).</p>
          {errorOf('senses')}
        </div>
        {DEFENCES.map(([key, label, example]) => (
          <div className="field" key={key}>
            <label htmlFor={`h-${key}`}>{label}</label>
            <input type="text" maxLength="200" value={details[key]} placeholder={example} onChange={(e) => set(key, e.target.value)} {...aria(key)} />
            {errorOf(key)}
          </div>
        ))}
        <div className="field">
          <label htmlFor="h-languages">Languages</label>
          <input type="text" maxLength="200" value={details.languages} placeholder="Common, Draconic" onChange={(e) => set('languages', e.target.value)} {...aria('languages')} />
          {errorOf('languages')}
        </div>
      </div>
    </>
  );
}

export { ALIGNMENTS };
