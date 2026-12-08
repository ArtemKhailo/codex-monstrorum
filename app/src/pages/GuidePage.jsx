import { Link } from 'react-router';
import { useTitle } from '../hooks.js';
import { formatCr } from '../utils/format.js';

const VIDEO_ID = 'QoELQ7px9ws'; // Matthew Colville on making 5e monster fights more exciting (dragon as the example)

// Challenge rating → experience points (SRD 5.1, "Experience Points by Challenge Rating")
const CR_XP = [
  [0, '0 or 10'], [0.125, 25], [0.25, 50], [0.5, 100], [1, 200], [2, 450], [3, 700], [4, 1100], [5, 1800],
  [6, 2300], [7, 2900], [8, 3900], [9, 5000], [10, 5900], [11, 7200], [12, 8400], [13, 10000], [14, 11500],
  [15, 13000], [16, 15000], [17, 18000], [18, 20000], [19, 22000], [20, 25000], [21, 33000], [22, 41000],
  [23, 50000], [24, 62000], [30, 155000],
];
// Proficiency bonus of a monster by its CR: +2 up to CR 4, then +1 every 4 ratings
const proficiencyByCr = (cr) => (cr < 5 ? 2 : 2 + Math.ceil((cr - 4) / 4));

// Parts of a stat block, top to bottom
const PARTS = [
  ['Name and type line', 'Size, creature type (beast, dragon, undead…) and alignment. The type matters for spells like Hold Person, which work only on humanoids.'],
  ['Armor Class (AC)', 'The number an attack roll must reach or beat to hit. In brackets — where it comes from: natural armor, a shield, plate.'],
  ['Hit Points (HP)', 'How much damage the creature can take. The dice formula (e.g. 19d12+133) lets you roll a tougher or weaker version.'],
  ['Speed', 'Feet per turn: walking, and also fly, swim, climb or burrow if the creature can.'],
  ['Ability scores', 'STR, DEX, CON, INT, WIS, CHA. The modifier in brackets is added to checks and saving throws: (score − 10) ÷ 2, rounded down.'],
  ['Saves, skills, senses', 'Saving throws and skills where the creature is trained; darkvision, blindsight; passive Perception — what it notices without trying.'],
  ['Immunities and resistances', 'Damage types that do nothing (immunity) or half damage (resistance). Plan your spells around them.'],
  ['Challenge', 'How dangerous the creature is for a party of four characters of about that level, and the XP for defeating it (table below).'],
  ['Traits', 'Always-on abilities: Legendary Resistance, Amphibious, Pack Tactics…'],
  ['Actions', 'What the creature does on its turn. “+14 to hit” is the attack bonus added to a d20; “Hit: 19 (2d10 + 8)” is average damage and its dice. On the monster page, the Attack and Damage buttons roll exactly these dice.'],
  ['Legendary actions', 'Extra actions a boss takes at the end of other creatures’ turns, so a single monster can fight a whole party.'],
];

export default function GuidePage() {
  useTitle('Guide');
  return (
    <>
      <div className="page-intro">
        <h1 className="page-title">Guide</h1>
        <p>How to read a stat block, how dangerous a challenge rating is — and how to make your monsters memorable at the table.</p>
      </div>

      <article className="section guide-article" aria-labelledby="statblock-title">
        <h2 className="section__title" id="statblock-title">How to Read a Stat Block</h2>
        <p>A stat block is a monster’s whole rulebook on one card. Read it from top to bottom — the order is always the same.</p>
        <dl className="guide-parts">
          {PARTS.map(([term, text]) => (
            <div key={term}><dt>{term}</dt><dd>{text}</dd></div>
          ))}
        </dl>
        <p>See it on a real monster: <a href="/monster.html?index=adult-red-dragon">Adult Red Dragon</a>.</p>
      </article>

      <section className="section" aria-labelledby="cr-title">
        <h2 className="section__title" id="cr-title">Challenge Rating Table</h2>
        <div className="table-scroll">
          <table className="admin-table cr-table">
            <caption className="visually-hidden">Experience points and proficiency bonus by challenge rating</caption>
            <thead><tr><th scope="col">CR</th><th scope="col">XP</th><th scope="col">Proficiency bonus</th></tr></thead>
            <tbody>
              {CR_XP.map(([cr, xp]) => (
                <tr key={cr}>
                  <th scope="row">{formatCr(cr)}</th>
                  <td>{typeof xp === 'number' ? xp.toLocaleString('en-US') : xp}</td>
                  <td>+{proficiencyByCr(cr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hint">A creature of CR 0 that has no effective attacks gives 0 XP, otherwise 10 XP.</p>
      </section>

      <section className="section" aria-labelledby="video-title">
        <h2 className="section__title" id="video-title">Make Monsters Fun to Fight</h2>
        <p>A Dungeon Master’s view on running monsters in 5th edition, with a dragon as the example.</p>
        <div className="video">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}`}
            title="Video: running more exciting monster fights in D&D 5e"
            loading="lazy"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
        <p className="hint">If the video does not play here, <a href={`https://www.youtube.com/watch?v=${VIDEO_ID}`} rel="external">watch it on YouTube</a>.</p>
      </section>

      <section className="section" aria-labelledby="howto-title">
        <h2 className="section__title" id="howto-title">Using the Codex</h2>
        <ol className="guide-steps">
          <li><strong>Seek.</strong> Search the <Link to="/bestiary">Bestiary</Link> by name, challenge rating, type and size, or let it find the monsters of your realm by your location.</li>
          <li><strong>Study.</strong> Open a monster’s full page to roll its attacks with advantage or disadvantage, rate it and read how it played at other tables.</li>
          <li><strong>Forge.</strong> Create your own creature with its actions and picture in the <Link to="/workshop">Workshop</Link>, or import one from a JSON file. A moderator checks it before it goes public.</li>
          <li><strong>Play.</strong> Keep your <Link to="/characters">character sheets</Link> with dice for every attack, and share one with your Dungeon Master by a read-only link.</li>
          <li><strong>Keep.</strong> Download stat blocks as JSON or Markdown, print any sheet to PDF, and find everything of yours in your <Link to="/profile">profile</Link>.</li>
        </ol>
        <p>For developers: everything the site does is also available through our REST API — see the <a href="/api/docs">interactive API documentation</a>.</p>
      </section>
    </>
  );
}
