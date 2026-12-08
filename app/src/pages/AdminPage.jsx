import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { useSelector } from 'react-redux';
import { api } from '../api/siteApi.js';
import { useApi, useTitle } from '../hooks.js';
import { formatCr } from '../utils/format.js';
import ErrorBox from '../components/ErrorBox.jsx';

/** One pending Workshop monster with Approve / Reject (reason required) */
function ModerationItem({ monster, onDone }) {
  const [note, setNote] = useState('');
  const [state, setState] = useState({ busy: false, error: null });

  const review = async (status) => {
    setState({ busy: true, error: null });
    try {
      await api('PATCH', `/api/homebrew/${monster.id}`, { body: { status, note } });
      onDone();
    } catch (error) {
      setState({ busy: false, error: error.message });
    }
  };

  return (
    <li className="moderation-item">
      <h3 className="card__name"><Link to={`/workshop/${monster.id}`}>{monster.name}</Link></h3>
      <p className="meta">{monster.size} {monster.type} · CR {formatCr(monster.challengeRating)} · AC {monster.armorClass} · HP {monster.hitPoints} · by {monster.author}</p>
      <p>{monster.description}</p>
      <div className="moderation-item__actions">
        <button className="button button--small" type="button" disabled={state.busy} onClick={() => review('approved')}>Approve</button>
        <label className="visually-hidden" htmlFor={`note-${monster.id}`}>Reason for rejection</label>
        <input type="text" id={`note-${monster.id}`} placeholder="Reason, if rejecting" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="button button--small button--ghost" type="button" disabled={state.busy} onClick={() => review('rejected')}>Reject</button>
      </div>
      {state.error && <p className="form-status form-status--error" role="alert">{state.error}</p>}
    </li>
  );
}

function Moderation() {
  const pending = useApi('/api/homebrew?status=pending');
  return (
    <section className="section" aria-labelledby="moderation-title">
      <h2 className="section__title" id="moderation-title">Moderation</h2>
      {pending.status === 'loading' && <p className="hint">Loading…</p>}
      {pending.status === 'failed' && <ErrorBox error={pending.error} onRetry={pending.reload} />}
      {pending.status === 'succeeded' && (pending.data.items.length
        ? <ul className="moderation-list">{pending.data.items.map((m) => <ModerationItem key={m.id} monster={m} onDone={pending.reload} />)}</ul>
        : <p className="hint">Nothing is waiting for moderation.</p>)}
    </section>
  );
}

function Users({ me }) {
  const users = useApi('/api/users');
  const [error, setError] = useState(null);
  const call = async (method, user, body) => {
    setError(null);
    try {
      await api(method, `/api/users/${user.id}`, body ? { body } : undefined);
      users.reload();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <section className="section" aria-labelledby="users-title">
      <h2 className="section__title" id="users-title">Users</h2>
      {users.status === 'failed' && <ErrorBox error={users.error} onRetry={users.reload} />}
      {error && <p className="form-status form-status--error" role="alert">{error}</p>}
      {users.status === 'succeeded' && (
        <div className="table-scroll">
          <table className="admin-table">
            <caption className="visually-hidden">All registered users</caption>
            <thead><tr><th scope="col">User</th><th scope="col">E-mail</th><th scope="col">Plays as</th><th scope="col">Comments</th><th scope="col">Monsters</th><th scope="col">Site role</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
            <tbody>
              {users.data.items.map((user) => (
                <tr key={user.id} className={user.isBlocked ? 'is-blocked' : undefined}>
                  <th scope="row">
                    {user.username}
                    {user.isAdmin && <span className="status-badge status-badge--approved">admin</span>}
                    {user.isBlocked && <span className="status-badge status-badge--rejected">blocked</span>}
                  </th>
                  <td>{user.email}</td>
                  <td>{user.role}</td>
                  <td>{user.comments}</td>
                  <td>{user.homebrew}</td>
                  <td>
                    {user.id === me.id ? 'you' : (
                      <button className="link-button" type="button" onClick={() => call('PATCH', user, { isAdmin: !user.isAdmin })}>
                        {user.isAdmin ? 'Make a user' : 'Make an admin'}
                      </button>
                    )}
                  </td>
                  <td className="admin-table__actions">
                    {user.id !== me.id && (
                      <>
                        <button className="link-button" type="button" onClick={() => call('PATCH', user, { isBlocked: !user.isBlocked })}>{user.isBlocked ? 'Unblock' : 'Block'}</button>
                        <button className="link-button" type="button" onClick={() => call('DELETE', user)}>Delete</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function LatestComments() {
  const comments = useApi('/api/comments?perPage=10');
  const remove = async (id) => {
    await api('DELETE', `/api/comments/${id}`).catch(() => {});
    comments.reload();
  };
  return (
    <section className="section" aria-labelledby="admin-comments-title">
      <h2 className="section__title" id="admin-comments-title">Latest Comments</h2>
      {comments.status === 'failed' && <ErrorBox error={comments.error} onRetry={comments.reload} />}
      {comments.status === 'succeeded' && (
        <ul className="comments__list">
          {comments.data.items.map((c) => (
            <li key={c.id}>
              <article className="comment">
                <header className="comment__head">
                  <strong>{c.author}</strong> on <a href={`${c.monster.href}#comments`}>{c.monster.name}</a>
                  <button type="button" className="link-button comment__delete" onClick={() => remove(c.id)}>Delete</button>
                </header>
                <p>{c.body}</p>
              </article>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Overview() {
  const stats = useApi('/api/admin/stats');
  const cards = [
    ['users', 'Users', '/admin/users'], ['blocked', 'Blocked', '/admin/users'], ['pending', 'Waiting for moderation', '/admin/moderation'],
    ['published', 'Published Workshop monsters', '/workshop'], ['comments', 'Comments', '/admin/comments'], ['characters', 'Character sheets', null],
  ];
  return (
    <section className="section" aria-labelledby="overview-title">
      <h2 className="section__title" id="overview-title">Overview</h2>
      {stats.status === 'failed' && <ErrorBox error={stats.error} onRetry={stats.reload} />}
      {stats.status === 'succeeded' && (
        <ul className="stat-cards">
          {cards.map(([key, label, to]) => (
            <li key={key} className={key === 'pending' && stats.data.pending > 0 ? 'stat-card stat-card--alert' : 'stat-card'}>
              <span className="stat-card__number">{stats.data[key]}</span>
              {to ? <Link to={to}>{label}</Link> : <span>{label}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Nested routes: /admin, /admin/moderation, /admin/users, /admin/comments → <Outlet />
export function AdminOverview() { return <Overview />; }
export function AdminModeration() { return <Moderation />; }
export function AdminComments() { return <LatestComments />; }
export function AdminUsers() {
  const user = useSelector((state) => state.session.user);
  return <Users me={user} />;
}

export default function AdminLayout() {
  useTitle('Admin');
  const user = useSelector((state) => state.session.user);
  if (!user?.isAdmin) {
    return (
      <div className="page-intro">
        <h1 className="page-title">Admin</h1>
        <p className="form-status form-status--error">This page is only for administrators. {!user && <a href="/login.html?next=%2Fadmin">Log in</a>}</p>
      </div>
    );
  }
  return (
    <>
      <div className="page-intro">
        <h1 className="page-title">Admin panel</h1>
      </div>
      <nav className="admin-tabs" aria-label="Admin sections">
        <NavLink to="/admin" end>Overview</NavLink>
        <NavLink to="/admin/moderation">Moderation</NavLink>
        <NavLink to="/admin/users">Users</NavLink>
        <NavLink to="/admin/comments">Comments</NavLink>
      </nav>
      <Outlet />
    </>
  );
}
