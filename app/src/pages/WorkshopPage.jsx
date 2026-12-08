import { Link } from 'react-router';
import { useSelector } from 'react-redux';
import { useApi, useTitle } from '../hooks.js';
import { formatCr } from '../utils/format.js';
import ErrorBox from '../components/ErrorBox.jsx';
import HomebrewForm from '../components/HomebrewForm.jsx';

const STATUS_LABEL = { pending: 'Waiting for moderation', approved: 'Published', rejected: 'Rejected' };

export function StatusBadge({ status }) {
  return <span className={`status-badge status-badge--${status}`}>{STATUS_LABEL[status]}</span>;
}

export function HomebrewCard({ monster, showStatus = false }) {
  return (
    <article className="card homebrew-card">
      <span className="badge">CR {formatCr(monster.challengeRating)}</span>
      <img className="card__img" src={monster.image ?? '/images/placeholder.webp'} alt="" loading="lazy" />
      <h3 className="card__name"><Link className="card__link" to={`/workshop/${monster.id}`}>{monster.name}</Link></h3>
      <p className="meta">{monster.size} {monster.type} · by {monster.author}</p>
      <ul className="stats-inline">
        <li><abbr title="Armor Class">AC</abbr> {monster.armorClass}</li>
        <li><abbr title="Hit Points">HP</abbr> {monster.hitPoints}</li>
      </ul>
      {showStatus && <p><StatusBadge status={monster.status} /></p>}
      {showStatus && monster.reviewNote && <p className="hint">Moderator: {monster.reviewNote}</p>}
    </article>
  );
}

export default function WorkshopPage() {
  useTitle('Workshop');
  const user = useSelector((state) => state.session.user);
  const published = useApi('/api/homebrew');
  const mine = useApi(user ? '/api/homebrew?mine=1' : null);

  return (
    <>
      <div className="page-intro">
        <h1 className="page-title">Workshop</h1>
        <p>Monsters forged by the community. Every new monster is checked by a moderator before it appears here.</p>
      </div>

      <section className="section" aria-labelledby="published-title" aria-busy={published.status === 'loading'}>
        <h2 className="section__title" id="published-title">Community Monsters</h2>
        {published.status === 'loading' && <p className="hint">Loading…</p>}
        {published.status === 'failed' && <ErrorBox error={published.error} onRetry={published.reload} />}
        {published.status === 'succeeded' && (
          <ul className="card-grid card-grid--3">
            {published.data.items.map((monster) => <li key={monster.id}><HomebrewCard monster={monster} /></li>)}
          </ul>
        )}
      </section>

      {user ? (
        <>
          <section className="section">
            <HomebrewForm onSaved={mine.reload} />
          </section>
          <section className="section" aria-labelledby="mine-title">
            <h2 className="section__title" id="mine-title">My Creations</h2>
            {mine.status === 'failed' && <ErrorBox error={mine.error} onRetry={mine.reload} />}
            {mine.status === 'succeeded' && (mine.data.items.length
              ? <ul className="card-grid card-grid--3">{mine.data.items.map((m) => <li key={m.id}><HomebrewCard monster={m} showStatus /></li>)}</ul>
              : <p className="hint">You have not summoned anything yet.</p>)}
          </section>
        </>
      ) : (
        <p className="comment-login">
          <a className="button button--small" href="/login.html?next=%2Fworkshop">Log in</a> to forge your own monsters.
        </p>
      )}
    </>
  );
}
