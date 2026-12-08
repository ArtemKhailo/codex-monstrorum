import Tabs from './Tabs.jsx';
import ActionsPanel from './ActionsPanel.jsx';
import { abilityModifier, signed } from '../utils/format.js';

export const ABILITIES = [
  ['STR', 'Strength', 'strength'], ['DEX', 'Dexterity', 'dexterity'], ['CON', 'Constitution', 'constitution'],
  ['INT', 'Intelligence', 'intelligence'], ['WIS', 'Wisdom', 'wisdom'], ['CHA', 'Charisma', 'charisma'],
];

/** Proficiency bonus by level (D&D 5e): +2 at 1–4, +3 at 5–8 … +6 at 17–20 */
export const proficiency = (level) => 2 + Math.floor((level - 1) / 4);

/** The character sheet: tabs Stats / Actions / Notes. Used by the owner and by the shared read-only link. */
export default function CharacterSheet({ character, toolbar }) {
  const c = character;
  return (
    <article className="statblock character-sheet" aria-labelledby="character-name">
      <header className="statblock__header">
        <h1 className="statblock__name" id="character-name">{c.name}</h1>
        <p className="meta">{c.race} {c.className}, level {c.level} · player: {c.owner}</p>
      </header>

      <Tabs label="Character sheet sections" tabs={[
        {
          id: 'stats',
          label: 'Stats',
          content: (
            <>
              {c.image && (
                <figure className="statblock__figure character-portrait">
                  <img src={c.image} alt={`Portrait of ${c.name}`} />
                </figure>
              )}
              <dl className="props">
                <div><dt>Armor Class</dt><dd>{c.armorClass}</dd></div>
                <div><dt>Hit Points</dt><dd>{c.hitPoints}</dd></div>
                <div><dt>Speed</dt><dd>{c.speed} ft.</dd></div>
                <div><dt>Proficiency Bonus</dt><dd>{signed(proficiency(c.level))}</dd></div>
              </dl>
              <table className="abilities">
                <caption className="visually-hidden">Ability scores and modifiers</caption>
                <thead><tr>{ABILITIES.map(([short, long]) => <th key={short} scope="col"><abbr title={long}>{short}</abbr></th>)}</tr></thead>
                <tbody><tr>{ABILITIES.map(([short, , key]) => <td key={short}>{c.abilities[key]} ({signed(abilityModifier(c.abilities[key]))})</td>)}</tr></tbody>
              </table>
            </>
          ),
        },
        { id: 'actions', label: 'Actions', content: <ActionsPanel actions={c.actions} /> },
        { id: 'backstory', label: 'Backstory', content: c.backstory ? <p className="character-notes">{c.backstory}</p> : <p className="hint">No backstory yet.</p> },
        { id: 'notes', label: 'Notes', content: c.notes ? <p className="character-notes">{c.notes}</p> : <p className="hint">No notes.</p> },
      ]} />
      {toolbar}
    </article>
  );
}
