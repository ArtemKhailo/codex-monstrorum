import Layout from './Layout.jsx';
import ErrorBox from '../components/ErrorBox.jsx';
import { imageUrl } from '../api/dndApi.js';
import { formatCr, formatArmorClass, describeCreature, commentTargetHref } from '../utils/format.js';
import { Stars, CommentDate, monsterHref } from './parts.jsx';

const PLACEHOLDER = '/images/placeholder.webp';

function blurb(monster) {
  const desc = Array.isArray(monster.desc) ? monster.desc.join(' ') : monster.desc;
  const trait = monster.special_abilities?.[0] ?? monster.actions?.[0];
  const text = desc || (trait ? `${trait.name}. ${trait.desc}` : '');
  return text.length > 240 ? `${text.slice(0, 240).trimEnd()}…` : text;
}

function MonsterOfTheDay({ motd }) {
  return (
    <section className="section" aria-labelledby="motd-title">
      <h2 className="section__title" id="motd-title">Monster of the Day</h2>
      {motd.error && <ErrorBox error={motd.error} />}
      {motd.monster && (
        <article className="featured">
          <img className="featured__img featured__img--api" src={imageUrl(motd.monster.image) ?? PLACEHOLDER} alt="" />
          <div className="featured__body">
            <h3 className="featured__name">{motd.monster.name}</h3>
            <p className="meta">{describeCreature(motd.monster)}</p>
            <ul className="stats-inline">
              <li><abbr title="Armor Class">AC</abbr> {formatArmorClass(motd.monster.armor_class)}</li>
              <li><abbr title="Hit Points">HP</abbr> {motd.monster.hit_points}</li>
              <li><abbr title="Challenge Rating">CR</abbr> {formatCr(motd.monster.challenge_rating)}</li>
            </ul>
            <p>{blurb(motd.monster)}</p>
            <a className="button" href={monsterHref(motd.monster.index)}>View details</a>
          </div>
        </article>
      )}
    </section>
  );
}

function PopularMonsters({ popular }) {
  return (
    <section className="section" aria-labelledby="popular-title">
      <div className="section__head">
        <h2 className="section__title" id="popular-title">Popular Monsters</h2>
        <a className="section__more" href="/bestiary">See all monsters <span aria-hidden="true">→</span></a>
      </div>
      <p className="hint">The most discussed monsters on the site — counted from the comments in our database.</p>
      <ol className="card-grid card-grid--4 ranking">
        {popular.map(({ index, monster, name, votes, average }) => (
          <li key={index}>
            <article className="card">
              {monster && <span className="badge">CR {formatCr(monster.challenge_rating)}</span>}
              <img className="card__img" src={imageUrl(monster?.image) ?? PLACEHOLDER} alt="" />
              <h3 className="card__name"><a className="card__link" href={monsterHref(index)}>{monster?.name ?? name}</a></h3>
              {monster && <p className="meta">{monster.size} {monster.type}</p>}
              {votes > 0
                ? <p className="rating"><Stars value={average} /> <span className="rating__count">{average} · {votes} {votes === 1 ? 'review' : 'reviews'}</span></p>
                : <p className="rating rating__count">No reviews yet</p>}
            </article>
          </li>
        ))}
      </ol>
    </section>
  );
}

function LatestComments({ latest }) {
  if (latest.length === 0) return null;
  return (
    <section className="section" aria-labelledby="latest-title">
      <h2 className="section__title" id="latest-title">Latest Comments</h2>
      <ul className="comments__list">
        {latest.map((comment) => (
          <li key={comment.id}>
            <article className="comment">
              <header className="comment__head">
                <strong>{comment.username}</strong> on <a href={`${commentTargetHref(comment.monster_index)}#comments`}>{comment.monster_name}</a>
                <CommentDate iso={comment.created_at} />
              </header>
              <p><Stars value={comment.rating} /> {comment.body}</p>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function HomePage({ user, theme, path, greeting, welcome, motd, popular, latest, community = [] }) {
  return (
    <Layout title="Home" description="Codex Monstrorum — a D&D 5e monster compendium. Seek. Study. Forge." user={user} theme={theme} path={path} current="home">
      {welcome && user && (
        <p className="form-status form-status--success banner" role="status">
          Welcome to the Codex, {user.username}! Your account is ready and you are logged in.
        </p>
      )}

      <section className="hero" aria-labelledby="hero-title">
        <img className="hero__img hero__img--day" src="/images/hero-day.webp" alt="" width="1600" height="900" />
        <img className="hero__img hero__img--night" src="/images/hero-night.webp" alt="" width="1600" height="900" />
        <div className="hero__content">
          <h1 id="hero-title" className="hero__title">Codex Monstrorum</h1>
          <p className="hero__slogan">Seek. Study. Forge.</p>
          <p className="hero__subtitle">
            {user ? `${greeting}, ${user.username}! ` : `${greeting}, traveller! `}
            A D&amp;D 5e Monster Compendium
          </p>
          <form className="search" action="/bestiary" method="get" role="search">
            <label className="visually-hidden" htmlFor="hero-search">Monster name</label>
            <input type="search" id="hero-search" name="q" placeholder="Search for a monster…" />
            <button className="button" type="submit">Search</button>
          </form>
        </div>
      </section>

      <MonsterOfTheDay motd={motd} />
      <PopularMonsters popular={popular} />
      <LatestComments latest={latest} />

      <section className="section" aria-labelledby="community-title">
        <div className="section__head">
          <h2 className="section__title" id="community-title">New from the Community</h2>
          <a className="button button--small" href="/workshop">Summon a Monster</a>
        </div>
        {/* approved Workshop monsters from the database */}
        <ul className="card-grid card-grid--3">
          {community.map((monster) => (
            <li key={monster.id}>
              <article className="card card--mini">
                <img className="card__thumb" src={monster.image ? `/uploads/${monster.image}` : '/images/placeholder.webp'} alt="" width="72" height="72" />
                <div>
                  <h3 className="card__name"><a className="card__link" href={`/workshop/${monster.id}`}>{monster.name}</a></h3>
                  <p className="meta">by {monster.author}</p>
                </div>
              </article>
            </li>
          ))}
        </ul>
        {community.length === 0 && <p className="hint">Nothing yet — be the first to forge a monster.</p>}
      </section>
    </Layout>
  );
}
