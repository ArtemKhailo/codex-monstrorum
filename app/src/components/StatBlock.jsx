import { imageUrl } from '../api/dndApi.js';
import {
  abilityModifier, signed, formatCr, describeCreature,
  formatArmorClass, formatSpeed, formatSenses,
} from '../utils/format.js';

const ABILITIES = [
  ['STR', 'strength'], ['DEX', 'dexterity'], ['CON', 'constitution'],
  ['INT', 'intelligence'], ['WIS', 'wisdom'], ['CHA', 'charisma'],
];

function Traits({ title, items }) {
  if (!items?.length) return null;
  return (
    <section className="statblock__section">
      <h3 className="statblock__heading">{title}</h3>
      {items.map((item) => (
        <p key={item.name}><strong><em>{item.name}.</em></strong> {item.desc}</p>
      ))}
    </section>
  );
}

/** Full stat block, the same look as the static monster.html page. */
export default function StatBlock({ monster, titleId }) {
  const picture = imageUrl(monster.image);
  const immunities = monster.damage_immunities?.join(', ');
  const conditions = monster.condition_immunities?.map((c) => c.name).join(', ');

  return (
    <article className="statblock statblock--dialog">
      <header className="statblock__header">
        <h2 className="statblock__name" id={titleId}>{monster.name}</h2>
        <p className="meta">{describeCreature(monster)}</p>
      </header>

      {picture && (
        <img className="statblock__picture" src={picture} alt={`${monster.name}, illustration from the SRD`} loading="lazy" />
      )}

      <dl className="props">
        <div><dt>Armor Class</dt><dd>{formatArmorClass(monster.armor_class)}</dd></div>
        <div><dt>Hit Points</dt><dd>{monster.hit_points} ({monster.hit_points_roll ?? monster.hit_dice})</dd></div>
        <div><dt>Speed</dt><dd>{formatSpeed(monster.speed)}</dd></div>
      </dl>

      <table className="abilities">
        <thead>
          <tr>{ABILITIES.map(([short]) => <th key={short} scope="col">{short}</th>)}</tr>
        </thead>
        <tbody>
          <tr>
            {ABILITIES.map(([short, key]) => (
              <td key={short}>{monster[key]} ({signed(abilityModifier(monster[key]))})</td>
            ))}
          </tr>
        </tbody>
      </table>

      <dl className="props">
        {immunities && <div><dt>Damage Immunities</dt><dd>{immunities}</dd></div>}
        {conditions && <div><dt>Condition Immunities</dt><dd>{conditions}</dd></div>}
        <div><dt>Senses</dt><dd>{formatSenses(monster.senses)}</dd></div>
        <div><dt>Languages</dt><dd>{monster.languages || '—'}</dd></div>
        <div><dt>Challenge</dt><dd>{formatCr(monster.challenge_rating)} ({monster.xp?.toLocaleString('en-US')} XP)</dd></div>
      </dl>

      <Traits title="Traits" items={monster.special_abilities} />
      <Traits title="Actions" items={monster.actions} />
      <Traits title="Legendary Actions" items={monster.legendary_actions} />
      <Traits title="Reactions" items={monster.reactions} />
    </article>
  );
}
