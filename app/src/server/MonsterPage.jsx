import Layout from './Layout.jsx';
import { imageUrl } from '../api/dndApi.js';
import {
  abilityModifier, signed, formatCr, describeCreature,
  formatArmorClass, formatSpeed, formatSenses,
} from '../utils/format.js';
import { Stars, CommentItem, monsterHref } from './parts.jsx';

const ABILITIES = [
  ['STR', 'Strength', 'strength'], ['DEX', 'Dexterity', 'dexterity'], ['CON', 'Constitution', 'constitution'],
  ['INT', 'Intelligence', 'intelligence'], ['WIS', 'Wisdom', 'wisdom'], ['CHA', 'Charisma', 'charisma'],
];

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* ---------- Dice buttons (the same markup js/dice.js from Lab 3 expects) ---------- */

function rollsOf(action) {
  const attack = typeof action.attack_bonus === 'number' ? action.attack_bonus : null;
  const dice = (action.damage ?? [])
    .filter((part) => typeof part.damage_dice === 'string')
    .map((part) => `${part.damage_dice.replace(/\s/g, '')} ${part.damage_type?.name?.toLowerCase() ?? ''}`.trim());
  return { attack, dice };
}

function RollButtons({ action }) {
  const { attack, dice } = rollsOf(action);
  if (attack === null && dice.length === 0) return null;
  return (
    <span className="roll-buttons">
      {attack !== null && (
        <button type="button" className="roll-btn" data-roll="attack" data-name={action.name} data-bonus={attack} aria-label={`Roll ${action.name} attack`}>
          Attack {signed(attack)}
        </button>
      )}
      {dice.length > 0 && (
        <button type="button" className="roll-btn" data-roll="damage" data-name={action.name} data-dice={dice.join('; ')} aria-label={`Roll ${action.name} damage`}>
          Damage
        </button>
      )}
      <output className="roll-inline" />
    </span>
  );
}

function DiceTray() {
  return (
    <div className="dice-tray" id="dice-tray">
      <fieldset className="dice-mode">
        <legend>Attack rolls</legend>
        <label className="choice"><input type="radio" name="roll-mode" id="mode-normal" value="normal" defaultChecked /> Normal</label>
        <label className="choice"><input type="radio" name="roll-mode" id="mode-advantage" value="advantage" /> Advantage</label>
        <label className="choice"><input type="radio" name="roll-mode" id="mode-disadvantage" value="disadvantage" /> Disadvantage</label>
      </fieldset>
      <p className="dice-result" id="dice-result" aria-live="polite">Click <em>Attack</em> or <em>Damage</em> under an action to roll the dice.</p>
      <ol className="roll-log" id="roll-log" aria-label="Previous rolls" />
    </div>
  );
}

function Entries({ title, items, withDice = false, asList = false, intro }) {
  if (!items?.length) return null;
  const id = `${slug(title)}-title`;
  const entry = (item) => (
    <>
      <strong><em>{item.name}.</em></strong> {item.desc}
      {withDice && <RollButtons action={item} />}
    </>
  );
  return (
    <section className="statblock__section" aria-labelledby={id}>
      <h2 className="statblock__heading" id={id}>{title}</h2>
      {intro}
      {asList
        ? <ul className="legendary">{items.map((item) => <li key={item.name} id={slug(item.name)}>{entry(item)}</li>)}</ul>
        : items.map((item) => <p key={item.name} id={slug(item.name)}>{entry(item)}</p>)}
    </section>
  );
}

/* ---------- Stat block ---------- */

function StatBlock({ monster, hasRolls }) {
  const picture = imageUrl(monster.image);
  const proficiencies = monster.proficiencies ?? [];
  const listOf = (prefix) => proficiencies
    .filter((p) => p.proficiency?.name?.startsWith(prefix))
    .map((p) => `${p.proficiency.name.slice(prefix.length)} ${signed(p.value)}`)
    .join(', ');
  const saves = listOf('Saving Throw: ');
  const skills = listOf('Skill: ');
  const join = (list) => (list?.length ? list.map((item) => item.name ?? item).join(', ') : null);
  const lead = Array.isArray(monster.desc) ? monster.desc.join(' ') : monster.desc;

  return (
    <article className="statblock" aria-labelledby="monster-name">
      <header className="statblock__header">
        <h1 className="statblock__name" id="monster-name">{monster.name}</h1>
        <p className="meta">{describeCreature(monster)}</p>
      </header>

      {/* Stats / Actions tabs: js/tabs.js turns these two blocks into tabs; without JavaScript both are shown */}
      <div data-tabs="Monster sections">
      <div data-tab-panel="Stats">
      {picture && (
        <figure className="statblock__figure">
          <img src={picture} alt={`${monster.name}, illustration from the SRD`} width="400" height="400" />
          <figcaption>Illustration: D&amp;D 5e API</figcaption>
        </figure>
      )}

      {lead && <p className="lead">{lead}</p>}

      <dl className="props">
        <div><dt>Armor Class</dt><dd>{formatArmorClass(monster.armor_class)}</dd></div>
        <div><dt>Hit Points</dt><dd>{monster.hit_points} ({monster.hit_points_roll ?? monster.hit_dice})</dd></div>
        <div><dt>Speed</dt><dd>{formatSpeed(monster.speed)}</dd></div>
      </dl>

      <table className="abilities">
        <caption className="visually-hidden">Ability scores and modifiers</caption>
        <thead>
          <tr>{ABILITIES.map(([short, long]) => <th key={short} scope="col"><abbr title={long}>{short}</abbr></th>)}</tr>
        </thead>
        <tbody>
          <tr>{ABILITIES.map(([short, , key]) => <td key={short}>{monster[key]} ({signed(abilityModifier(monster[key]))})</td>)}</tr>
        </tbody>
      </table>

      <dl className="props">
        {saves && <div><dt>Saving Throws</dt><dd>{saves}</dd></div>}
        {skills && <div><dt>Skills</dt><dd>{skills}</dd></div>}
        {join(monster.damage_vulnerabilities) && <div><dt>Damage Vulnerabilities</dt><dd>{join(monster.damage_vulnerabilities)}</dd></div>}
        {join(monster.damage_resistances) && <div><dt>Damage Resistances</dt><dd>{join(monster.damage_resistances)}</dd></div>}
        {join(monster.damage_immunities) && <div><dt>Damage Immunities</dt><dd>{join(monster.damage_immunities)}</dd></div>}
        {join(monster.condition_immunities) && <div><dt>Condition Immunities</dt><dd>{join(monster.condition_immunities)}</dd></div>}
        <div><dt>Senses</dt><dd>{formatSenses(monster.senses)}</dd></div>
        <div><dt>Languages</dt><dd>{monster.languages || '—'}</dd></div>
        <div><dt>Challenge</dt><dd>{formatCr(monster.challenge_rating)} ({monster.xp?.toLocaleString('en-US')} XP)</dd></div>
      </dl>

      <Entries title="Traits" items={monster.special_abilities} />
      </div>

      <div data-tab-panel="Actions">
        {/* the dice tray goes into the first section that has actions */}
        <Entries title="Actions" items={monster.actions} withDice intro={hasRolls ? <DiceTray /> : null} />
        <Entries title="Legendary Actions" items={monster.legendary_actions} withDice asList
          intro={hasRolls && !monster.actions?.length ? <DiceTray /> : null} />
        <Entries title="Reactions" items={monster.reactions} />
      </div>
      </div>
    </article>
  );
}

/* ---------- Comments (from the database, 5 per page) ---------- */

function Pagination({ index, page, totalPages }) {
  if (totalPages <= 1) return null;
  const href = (n) => `${monsterHref(index)}&page=${n}#comments`;
  return (
    <nav className="pagination" aria-label="Comment pages">
      {page > 1 ? <a href={href(page - 1)} rel="prev">← Newer</a> : <span aria-hidden="true">← Newer</span>}
      <ol>
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
          <li key={n}>
            {n === page
              ? <a href={href(n)} aria-current="page">{n}</a>
              : <a href={href(n)} aria-label={`Page ${n}`}>{n}</a>}
          </li>
        ))}
      </ol>
      {page < totalPages ? <a href={href(page + 1)} rel="next">Older →</a> : <span aria-hidden="true">Older →</span>}
    </nav>
  );
}

const RATINGS = [[5, 'Legendary'], [4, 'Great'], [3, 'Fine'], [2, 'Weak'], [1, 'Avoid']];

function Comments({ monster, user, comments, page, totalPages, summary, posted, form, formError }) {
  const back = `${monsterHref(monster.index)}#comments`;
  return (
    // data-* tell js/comments.js (Lab 6) which monster and which page is shown
    <section className="section comments" id="comments" aria-labelledby="comments-title"
      data-index={monster.index} data-page={page} data-total-pages={totalPages}>
      <h2 className="section__title" id="comments-title">Ratings &amp; Comments</h2>

      <p className="rating rating--big" id="rating-summary">
        {summary.n > 0
          ? <><Stars value={summary.average} /> <span>{summary.average} out of 5 · {summary.n} {summary.n === 1 ? 'rating' : 'ratings'}</span></>
          : 'No comments yet — be the first to share how this monster played at your table.'}
      </p>

      {posted && <p className="form-status form-status--success" role="status">Thank you! Your comment is saved.</p>}

      <p className="hint" id="comments-position">{summary.n > 0 ? `Page ${page} of ${totalPages} · newest first` : ''}</p>
      <ul className="comments__list" id="comments-list" aria-live="polite">
        {comments.map((comment) => <CommentItem key={comment.id} comment={comment} viewer={user} />)}
      </ul>

      {/* Without JavaScript: ordinary page links (GET ?page=N). With it: the "Load more" button below. */}
      <Pagination index={monster.index} page={page} totalPages={totalPages} />
      <p className="load-more" hidden>
        <button type="button" className="button button--ghost" id="load-more">Load more comments</button>
        <span className="form-status" id="load-more-status" role="status" />
      </p>

      {user ? (
        <form className="comment-form" id="comment-form" method="post" action={monsterHref(monster.index)} aria-labelledby="comment-form-title">
          <h3 className="comment-form__title" id="comment-form-title">Leave a comment as {user.username}</h3>
          <div className="field">
            <label htmlFor="c-rating">Your rating</label>
            <select id="c-rating" name="rating" defaultValue={String(form.rating ?? 5)}>
              {RATINGS.map(([value, label]) => (
                <option key={value} value={value}>{'★'.repeat(value)}{'☆'.repeat(5 - value)} — {label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="c-text">Comment</label>
            <textarea id="c-text" name="body" rows="4" maxLength="1000" placeholder="How did this monster play at your table?" required defaultValue={form.body ?? ''} />
          </div>
          <p className={formError ? 'form-status form-status--error' : 'form-status'} id="comment-status" role="status">{formError}</p>
          <button className="button" type="submit">Post comment</button>
        </form>
      ) : (
        <p className="comment-login">
          <a className="button button--small" href={`/login.html?next=${encodeURIComponent(back)}`}>Log in</a>
          {' '}or <a href="/signup.html">create an account</a> to leave a comment.
        </p>
      )}
    </section>
  );
}

export default function MonsterPage(props) {
  const { user, theme, path, monster } = props;
  const all = [...(monster.actions ?? []), ...(monster.legendary_actions ?? [])];
  const hasRolls = all.some((action) => {
    const { attack, dice } = rollsOf(action);
    return attack !== null || dice.length > 0;
  });

  return (
    <Layout
      title={monster.name}
      description={`${monster.name}: stat block, dice rolls and comments.`}
      user={user}
      theme={theme}
      path={path}
      current="bestiary"
      scripts={hasRolls ? ['/js/tabs.js', '/js/dice.js', '/js/comments.js'] : ['/js/tabs.js', '/js/comments.js']}
    >
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li><a href="/">Home</a></li>
          <li><a href="/bestiary">Bestiary</a></li>
          <li><a href={monsterHref(monster.index)} aria-current="page">{monster.name}</a></li>
        </ol>
      </nav>

      <StatBlock monster={monster} hasRolls={hasRolls} />
      {/* Lab 6: files from the API */}
      <p className="downloads">
        <button type="button" className="button button--small button--ghost" data-print hidden>Print</button>{' '}
        Download the stat block:{' '}
        <a href={`/api/monsters/${monster.index}/export`} download>JSON</a>{' · '}
        <a href={`/api/monsters/${monster.index}/export?format=md`} download>Markdown</a>
      </p>
      <Comments {...props} />
    </Layout>
  );
}
