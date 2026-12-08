import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { setUser } from '../store/sessionSlice.js';
import Avatar from '../components/Avatar.jsx';
import { api } from '../api/siteApi.js';
import { useApi, useTitle } from '../hooks.js';
import ErrorBox from '../components/ErrorBox.jsx';
import { HomebrewCard } from './WorkshopPage.jsx';

const ROLE_NAMES = { dm: 'Dungeon Master', player: 'Player', both: 'Dungeon Master and player' };
const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** "My comments": portions of 10 from GET /api/comments?author=me&page=N, with a "Load more" button. */
function MyComments() {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [state, setState] = useState({ status: 'idle', error: null });

  const load = async (next) => {
    setState({ status: 'loading', error: null });
    try {
      const data = await api('GET', `/api/comments?author=me&page=${next}&perPage=10`);
      setItems((previous) => (next === 1 ? data.items : [...previous, ...data.items]));
      setPage(data.page);
      setTotalPages(data.totalPages);
      setState({ status: 'idle', error: null });
    } catch (error) {
      setState({ status: 'failed', error: { kind: error.kind, message: error.message } });
    }
  };

  useEffect(() => { load(1); }, []);

  const remove = async (id) => {
    try {
      await api('DELETE', `/api/comments/${id}`);
      setItems((previous) => previous.filter((item) => item.id !== id));
    } catch (error) {
      setState({ status: 'failed', error: { kind: error.kind, message: error.message } });
    }
  };

  return (
    <section className="section" aria-labelledby="my-comments-title" aria-busy={state.status === 'loading'}>
      <h2 className="section__title" id="my-comments-title">My Comments</h2>
      {state.status === 'failed' && <ErrorBox error={state.error} onRetry={() => load(page + 1 || 1)} />}
      {items.length === 0 && state.status === 'idle' && <p className="hint">No comments yet. Rate a monster on its page!</p>}
      <ul className="comments__list">
        {items.map((comment) => (
          <li key={comment.id}>
            <article className="comment">
              <header className="comment__head">
                <a href={`${comment.monster.href}#comments`}>{comment.monster.name}</a>
                <span className="stars" aria-label={`${comment.rating} out of 5 stars`}>{'★'.repeat(comment.rating)}{'☆'.repeat(5 - comment.rating)}</span>
                <time dateTime={comment.createdAt}>{DATE.format(new Date(comment.createdAt))}</time>
                <button type="button" className="link-button comment__delete" onClick={() => remove(comment.id)}>Delete</button>
              </header>
              <p>{comment.body}</p>
            </article>
          </li>
        ))}
      </ul>
      {page < totalPages && (
        <button className="button button--ghost" type="button" disabled={state.status === 'loading'} onClick={() => load(page + 1)}>
          {state.status === 'loading' ? 'Loading…' : 'Load more'}
        </button>
      )}
    </section>
  );
}

/** Avatar: the picture file is sent as the body of PUT /api/users/me/avatar */
function AvatarEditor({ user }) {
  const dispatch = useDispatch();
  const [state, setState] = useState({ busy: false, message: null });

  const send = async (method, file) => {
    setState({ busy: true, message: null });
    try {
      const response = await fetch('/api/users/me/avatar', { method, ...(file ? { headers: { 'Content-Type': file.type }, body: file } : {}) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error?.message ?? 'The picture was not saved.');
      dispatch(setUser(data.user)); // the header shows the new avatar at once
      setState({ busy: false, message: { type: 'success', text: file ? 'Avatar updated.' : 'Avatar removed.' } });
    } catch (error) {
      setState({ busy: false, message: { type: 'error', text: error.message } });
    }
  };

  const choose = (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 1024 * 1024) return setState({ busy: false, message: { type: 'error', text: 'The picture is larger than 1 MB.' } });
    send('PUT', file);
  };

  return (
    <div className="avatar-editor">
      <Avatar user={user} size="large" />
      <div>
        <label className="button button--small button--ghost" htmlFor="avatar-file">{state.busy ? 'Uploading…' : 'Upload an avatar…'}</label>
        <input className="visually-hidden" id="avatar-file" type="file" accept="image/png,image/jpeg,image/webp" onChange={choose} disabled={state.busy} />
        {user.avatar && <button className="link-button" type="button" onClick={() => send('DELETE')} disabled={state.busy}>Remove</button>}
        <p className="hint">PNG, JPEG or WebP, up to 1 MB.</p>
        {state.message && <p className={`form-status form-status--${state.message.type}`} role="status">{state.message.text}</p>}
      </div>
    </div>
  );
}

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

/**
 * Change the username: PATCH /api/users/me { username, password }.
 * While typing, GET /api/username-available tells whether the name is free (with a short pause).
 */
function UsernameEditor({ user }) {
  const dispatch = useDispatch();
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState(user.username);
  const [password, setPassword] = useState('');
  const [check, setCheck] = useState(null); // { text, ok }
  const [fieldErrors, setFieldErrors] = useState({});
  const [state, setState] = useState({ busy: false, message: null });

  useEffect(() => {
    if (!open) return undefined;
    const name = username.trim();
    if (name === user.username) {
      setCheck(null);
      return undefined;
    }
    if (!USERNAME_RE.test(name)) {
      setCheck({ ok: false, text: 'Use 3–20 Latin letters, digits or underscores.' });
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api('GET', `/api/username-available?username=${encodeURIComponent(name)}`, { signal: controller.signal });
        const own = name.toLowerCase() === user.username.toLowerCase(); // only the letter case changes
        setCheck(data.available || own ? { ok: true, text: 'This username is free.' } : { ok: false, text: 'This username is already taken.' });
      } catch {
        // no answer: the server will check it on saving anyway
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [username, open, user.username]);

  const close = () => {
    setOpen(false);
    setUsername(user.username);
    setPassword('');
    setFieldErrors({});
    setCheck(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    setState({ busy: true, message: null });
    try {
      const data = await api('PATCH', '/api/users/me', { body: { username: username.trim(), password } });
      dispatch(setUser(data.user)); // the header shows the new name at once
      setOpen(false);
      setPassword('');
      setFieldErrors({});
      setCheck(null);
      setState({ busy: false, message: { type: 'success', text: `Your username is now ${data.user.username}. Use it the next time you log in.` } });
    } catch (error) {
      setFieldErrors(error.fields ?? {});
      setState({ busy: false, message: { type: 'error', text: error.message } });
    }
  };

  if (!open) {
    return (
      <div className="username-change">
        <button className="link-button" type="button" onClick={() => { setOpen(true); setState({ busy: false, message: null }); }}>Change username</button>
        {state.message && <p className={`form-status form-status--${state.message.type}`} role="status">{state.message.text}</p>}
      </div>
    );
  }

  const usernameError = fieldErrors.username ?? (check && !check.ok ? check.text : null);
  return (
    <form className="username-form" onSubmit={submit} noValidate aria-label="Change username">
      <div className="field">
        <label htmlFor="new-username">New username</label>
        <input id="new-username" type="text" maxLength="20" autoComplete="username" value={username} autoFocus
          onChange={(e) => { setUsername(e.target.value); setFieldErrors((f) => ({ ...f, username: undefined })); }}
          aria-invalid={usernameError ? 'true' : undefined} aria-describedby="new-username-note" />
        <p id="new-username-note" className={usernameError ? 'field-error' : 'hint'}>{usernameError ?? check?.text ?? 'Letters, digits, underscores.'}</p>
      </div>
      <div className="field">
        <label htmlFor="current-password">Current password</label>
        <input id="current-password" type="password" autoComplete="current-password" value={password}
          onChange={(e) => { setPassword(e.target.value); setFieldErrors((f) => ({ ...f, password: undefined })); }}
          aria-invalid={fieldErrors.password ? 'true' : undefined} aria-describedby={fieldErrors.password ? 'current-password-error' : undefined} />
        {fieldErrors.password && <p className="field-error" id="current-password-error">{fieldErrors.password}</p>}
      </div>
      <div className="username-form__buttons">
        <button className="button button--small" type="submit" disabled={state.busy || (check && !check.ok) || username.trim() === user.username}>
          {state.busy ? 'Saving…' : 'Save'}
        </button>
        <button className="button button--small button--ghost" type="button" onClick={close}>Cancel</button>
      </div>
      {state.message && <p className={`form-status form-status--${state.message.type}`} role="status">{state.message.text}</p>}
    </form>
  );
}

function MyCharacters() {
  const list = useApi('/api/characters');
  return (
    <section className="section" id="characters" aria-labelledby="my-characters-title">
      <h2 className="section__title" id="my-characters-title">My Characters</h2>
      {list.status === 'failed' && <ErrorBox error={list.error} onRetry={list.reload} />}
      {list.status === 'succeeded' && (list.data.items.length
        ? <ul className="link-list">{list.data.items.map((c) => <li key={c.id}><Link to={`/characters/${c.id}`}>{c.name}</Link> — {c.race} {c.className}, level {c.level}</li>)}</ul>
        : <p className="hint">No characters yet — <Link to="/characters/new">create one</Link>.</p>)}
    </section>
  );
}

export default function ProfilePage() {
  useTitle('Profile');
  const user = useSelector((state) => state.session.user);
  const mine = useApi(user ? '/api/homebrew?mine=1' : null);

  // A guest is sent to the server's login page, and comes back here afterwards
  useEffect(() => {
    if (!user) window.location.assign('/login.html?next=%2Fprofile');
  }, [user]);
  if (!user) return <p className="hint">Redirecting to the login page…</p>;

  return (
    <>
      <div className="page-intro profile-head">
        <AvatarEditor user={user} />
        <div className="profile-head__name">
          <h1 className="page-title">{user.username}</h1>
          <p className="meta">{ROLE_NAMES[user.role] ?? user.role}{user.isAdmin && ' · administrator'}</p>
          <UsernameEditor user={user} />
        </div>
      </div>
      <MyComments />
      <MyCharacters />
      <section className="section" id="monsters" aria-labelledby="my-monsters-title">
        <h2 className="section__title" id="my-monsters-title">My Monsters</h2>
        {mine.status === 'failed' && <ErrorBox error={mine.error} onRetry={mine.reload} />}
        {mine.status === 'succeeded' && (mine.data.items.length
          ? <ul className="card-grid card-grid--3">{mine.data.items.map((m) => <li key={m.id}><HomebrewCard monster={m} showStatus /></li>)}</ul>
          : <p className="hint">Nothing yet — <Link to="/workshop">forge your first monster</Link>.</p>)}
      </section>
    </>
  );
}
