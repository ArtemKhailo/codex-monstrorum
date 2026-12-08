// Characters: list, editor, sheet, and the read-only shared sheet.
// Routes (src/main.jsx): /characters · /characters/new · /characters/:id · /characters/:id/edit · /characters/shared/:token

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useSelector } from 'react-redux';
import { api } from '../api/siteApi.js';
import { useApi, useTitle } from '../hooks.js';
import ErrorBox from '../components/ErrorBox.jsx';
import ActionsEditor, { actionsForApi, actionsForForm } from '../components/ActionsEditor.jsx';
import CharacterSheet, { ABILITIES } from '../components/CharacterSheet.jsx';

/** Guests are sent to the server's login page (as planned in Lab 1) and come back afterwards. */
function useLoginRequired(next) {
  const user = useSelector((state) => state.session.user);
  useEffect(() => {
    if (!user) window.location.assign(`/login.html?next=${encodeURIComponent(next)}`);
  }, [user, next]);
  return user;
}

/* ---------- /characters ---------- */

export function CharactersPage() {
  useTitle('Characters');
  const user = useLoginRequired('/characters');
  const list = useApi(user ? '/api/characters' : null);
  if (!user) return <p className="hint">Redirecting to the login page…</p>;
  return (
    <>
      <div className="page-intro">
        <h1 className="page-title">Characters</h1>
        <p>Your character sheets with dice for every attack. Share a sheet with your Dungeon Master by a read-only link.</p>
        <p><Link className="button" to="/characters/new">+ New character</Link></p>
      </div>
      {list.status === 'loading' && <p className="hint">Loading…</p>}
      {list.status === 'failed' && <ErrorBox error={list.error} onRetry={list.reload} />}
      {list.status === 'succeeded' && (list.data.items.length ? (
        <ul className="card-grid card-grid--3">
          {list.data.items.map((c) => (
            <li key={c.id}>
              <article className="card character-card">
                <span className="badge">Lvl {c.level}</span>
                {c.image && <img className="card__img" src={c.image} alt="" loading="lazy" />}
                <h2 className="card__name"><Link className="card__link" to={`/characters/${c.id}`}>{c.name}</Link></h2>
                <p className="meta">{c.race} {c.className}</p>
                <ul className="stats-inline">
                  <li><abbr title="Armor Class">AC</abbr> {c.armorClass}</li>
                  <li><abbr title="Hit Points">HP</abbr> {c.hitPoints}</li>
                </ul>
                {c.shareUrl && <p className="hint">Shared by link</p>}
              </article>
            </li>
          ))}
        </ul>
      ) : <p className="hint">No characters yet — create your first one.</p>)}
    </>
  );
}

/* ---------- /characters/new and /characters/:id/edit ---------- */

const PICTURE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_PICTURE = 1024 * 1024;

/** The portrait goes as the body of PUT /api/characters/{id}/image (after the sheet itself is saved) */
async function uploadPortrait(id, file) {
  const response = await fetch(`/api/characters/${id}/image`, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error?.message ?? 'The portrait was not uploaded.');
  return data.item;
}

/** Choose a portrait: a preview right away, the file is sent only with "Save" */
function PortraitPicker({ current, file, onFile, removed, onRemove, error }) {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file); // a temporary address of the local file, to show it before uploading
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const shown = preview ?? (removed ? null : current);

  return (
    <div className="field portrait-picker">
      <span className="portrait-picker__label" id="c-image-label">Portrait</span>
      <div className="portrait-picker__row">
        {shown
          ? <img className="portrait-picker__img" src={shown} alt="Portrait of the character" />
          : <span className="portrait-picker__empty" aria-hidden="true">?</span>}
        <div>
          <label className="button button--small button--ghost" htmlFor="c-image">{shown ? 'Choose another picture…' : 'Choose a picture…'}</label>
          <input className="visually-hidden" id="c-image" type="file" accept={PICTURE_TYPES.join(',')} aria-labelledby="c-image-label"
            onChange={(e) => { onFile(e.target.files[0] ?? null); e.target.value = ''; }} />
          {shown && <button className="link-button" type="button" onClick={onRemove}>Remove</button>}
          <p className="hint">PNG, JPEG or WebP, up to 1 MB.</p>
          {error && <p className="field-error" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  );
}

const EMPTY = {
  name: '', race: '', className: '', level: '1', armorClass: '12', hitPoints: '10', speed: '30', notes: '', backstory: '',
  abilities: Object.fromEntries(ABILITIES.map(([, , key]) => [key, '10'])),
};
const toForm = (c) => ({
  name: c.name, race: c.race, className: c.className, level: String(c.level), armorClass: String(c.armorClass),
  hitPoints: String(c.hitPoints), speed: String(c.speed), notes: c.notes, backstory: c.backstory ?? '',
  abilities: Object.fromEntries(ABILITIES.map(([, , key]) => [key, String(c.abilities[key])])),
});

function CharacterForm({ existing }) {
  const navigate = useNavigate();
  const [values, setValues] = useState(existing ? toForm(existing) : EMPTY);
  const [actions, setActions] = useState(actionsForForm(existing?.actions));
  const [portrait, setPortrait] = useState({ file: null, removed: false, error: null });
  const [fieldErrors, setFieldErrors] = useState({});
  const [status, setStatus] = useState({ type: '', text: '' });
  const [sending, setSending] = useState(false);

  const change = (e) => setValues((v) => ({ ...v, [e.target.name]: e.target.value }));
  const choosePortrait = (file) => {
    if (!file) return;
    if (!PICTURE_TYPES.includes(file.type)) return setPortrait((p) => ({ ...p, error: 'The picture must be PNG, JPEG or WebP.' }));
    if (file.size > MAX_PICTURE) return setPortrait((p) => ({ ...p, error: 'The picture is larger than 1 MB.' }));
    setPortrait({ file, removed: false, error: null });
  };
  const removePortrait = () => setPortrait({ file: null, removed: true, error: null });
  const changeAbility = (e) => setValues((v) => ({ ...v, abilities: { ...v.abilities, [e.target.name]: e.target.value } }));

  const submit = async (event) => {
    event.preventDefault();
    setSending(true);
    setStatus({ type: '', text: 'Saving…' });
    const number = (x) => Number(x);
    const body = {
      ...values,
      level: number(values.level), armorClass: number(values.armorClass), hitPoints: number(values.hitPoints), speed: number(values.speed),
      abilities: Object.fromEntries(Object.entries(values.abilities).map(([k, v]) => [k, number(v)])),
      actions: actionsForApi(actions),
    };
    try {
      const { item } = existing
        ? await api('PUT', `/api/characters/${existing.id}`, { body })
        : await api('POST', '/api/characters', { body });
      try {
        if (portrait.file) await uploadPortrait(item.id, portrait.file);
        else if (portrait.removed && existing?.image) await api('DELETE', `/api/characters/${item.id}/image`);
      } catch (error) {
        // the sheet is saved; only the picture failed — say so on the sheet's own form
        setStatus({ type: 'error', text: `The sheet is saved, but: ${error.message}` });
        setSending(false);
        if (!existing) navigate(`/characters/${item.id}/edit`, { replace: true });
        return;
      }
      navigate(`/characters/${item.id}`);
    } catch (error) {
      setFieldErrors(error.fields ?? {});
      setStatus({ type: 'error', text: error.message });
      setSending(false);
    }
  };

  const input = (name, label, props = {}) => (
    <div className="field">
      <label htmlFor={`c-${name}`}>{label}</label>
      <input id={`c-${name}`} name={name} value={values[name]} onChange={change} {...props}
        aria-invalid={fieldErrors[name] ? 'true' : undefined} aria-describedby={fieldErrors[name] ? `c-${name}-error` : undefined} />
      {fieldErrors[name] && <p className="field-error" id={`c-${name}-error`}>{fieldErrors[name]}</p>}
    </div>
  );

  return (
    <form className="summon-form" onSubmit={submit} noValidate aria-labelledby="character-form-title">
      <h1 className="page-title" id="character-form-title">{existing ? `Edit ${existing.name}` : 'New character'}</h1>
      <div className="summon-form__grid">
        {input('name', 'Name', { type: 'text', maxLength: 60 })}
        {input('race', 'Race', { type: 'text', maxLength: 40, placeholder: 'Hill Dwarf' })}
        {input('className', 'Class', { type: 'text', maxLength: 40, placeholder: 'Fighter' })}
        {input('level', 'Level', { type: 'number', min: 1, max: 20 })}
        {input('armorClass', 'Armor Class', { type: 'number', min: 1, max: 30 })}
        {input('hitPoints', 'Hit Points', { type: 'number', min: 1, max: 9999 })}
        {input('speed', 'Speed, ft.', { type: 'number', min: 0, max: 9999, step: 5 })}
      </div>
      <PortraitPicker current={existing?.image} file={portrait.file} removed={portrait.removed}
        onFile={choosePortrait} onRemove={removePortrait} error={portrait.error} />
      <fieldset className="abilities-editor">
        <legend>Ability scores</legend>
        {ABILITIES.map(([short, long, key]) => (
          <div className="field" key={key}>
            <label htmlFor={`c-${key}`}><abbr title={long}>{short}</abbr></label>
            <input id={`c-${key}`} name={key} type="number" min="1" max="30" value={values.abilities[key]} onChange={changeAbility}
              aria-invalid={fieldErrors[key] ? 'true' : undefined} />
          </div>
        ))}
        {ABILITIES.some(([, , k]) => fieldErrors[k]) && <p className="field-error">Ability scores are whole numbers from 1 to 30.</p>}
      </fieldset>
      <ActionsEditor actions={actions} onChange={setActions} error={fieldErrors.actions} />
      <div className="field">
        <label htmlFor="c-backstory">Backstory</label>
        <textarea id="c-backstory" name="backstory" rows="8" maxLength="20000" value={values.backstory} onChange={change}
          placeholder="Where does your hero come from? Family, home, the moment everything changed…"
          aria-invalid={fieldErrors.backstory ? 'true' : undefined} />
        {fieldErrors.backstory && <p className="field-error">{fieldErrors.backstory}</p>}
      </div>
      <div className="field">
        <label htmlFor="c-notes">Notes</label>
        <textarea id="c-notes" name="notes" rows="6" maxLength="20000" value={values.notes} onChange={change}
          placeholder="Quests, debts, loot, names of NPCs…" aria-invalid={fieldErrors.notes ? 'true' : undefined} />
        {fieldErrors.notes && <p className="field-error">{fieldErrors.notes}</p>}
      </div>
      <p className={status.type ? `form-status form-status--${status.type}` : 'form-status'} role="status">{status.text}</p>
      <p className="homebrew-actions">
        <button className="button" type="submit" disabled={sending}>{sending ? 'Saving…' : 'Save'}</button>
        <Link className="button button--ghost" to={existing ? `/characters/${existing.id}` : '/characters'}>Cancel</Link>
      </p>
    </form>
  );
}

export function CharacterNewPage() {
  useTitle('New character');
  const user = useLoginRequired('/characters/new');
  return user ? <CharacterForm /> : <p className="hint">Redirecting to the login page…</p>;
}

export function CharacterEditPage() {
  const { id } = useParams();
  const user = useLoginRequired(`/characters/${id}/edit`);
  const { status, data, error, reload } = useApi(user ? `/api/characters/${encodeURIComponent(id)}` : null);
  useTitle(data?.item ? `Edit ${data.item.name}` : 'Edit character');
  if (!user) return <p className="hint">Redirecting to the login page…</p>;
  if (status === 'failed') return <ErrorBox error={error} onRetry={reload} />;
  return data?.item ? <CharacterForm key={data.item.id} existing={data.item} /> : <p className="hint">Loading…</p>;
}

/* ---------- /characters/:id — the owner's sheet ---------- */

export function CharacterSheetPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useLoginRequired(`/characters/${id}`);
  const { status, data, error, reload } = useApi(user ? `/api/characters/${encodeURIComponent(id)}` : null);
  const [character, setCharacter] = useState(null);
  const [message, setMessage] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const c = character ?? data?.item;
  useTitle(c?.name ?? 'Character');

  if (!user) return <p className="hint">Redirecting to the login page…</p>;
  if (status === 'loading') return <p className="hint">Loading…</p>;
  if (status === 'failed') return <ErrorBox error={error} onRetry={error.kind === 'not-found' ? undefined : reload} />;
  if (!c) return null;

  const shareLink = c.shareUrl ? `${window.location.origin}${c.shareUrl}` : null;
  const toggleShare = async () => {
    try {
      const { item } = await api(c.shareUrl ? 'DELETE' : 'POST', `/api/characters/${c.id}/share`);
      setCharacter(item);
      setMessage(item.shareUrl ? { type: 'success', text: 'Anyone with the link can now view this sheet (but not change it).' } : { type: 'success', text: 'The link is turned off: the old link does not work any more.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setMessage({ type: 'success', text: 'The link is copied.' });
    } catch {
      setMessage({ type: 'error', text: 'Could not copy — select the link and copy it by hand.' });
    }
  };
  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true);
    try {
      await api('DELETE', `/api/characters/${c.id}`);
      navigate('/characters');
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  return (
    <>
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol><li><Link to="/characters">Characters</Link></li><li><span aria-current="page">{c.name}</span></li></ol>
      </nav>
      <CharacterSheet character={c} toolbar={(
        <div className="sheet-toolbar">
          <p className="homebrew-actions">
            <Link className="button button--small" to={`/characters/${c.id}/edit`}>Edit</Link>
            <button className="button button--small button--ghost" type="button" onClick={toggleShare}>{c.shareUrl ? 'Stop sharing' : 'Share a read-only link'}</button>
            <a className="button button--small button--ghost" href={`/api/characters/${c.id}/export`} download>Download JSON</a>
            <button className="button button--small button--ghost" type="button" onClick={() => window.print()}>Print</button>
            <button className="button button--small button--ghost" type="button" onClick={remove}>{confirmDelete ? 'Sure? Click again' : 'Delete'}</button>
          </p>
          {shareLink && (
            <p className="share-link">
              <label htmlFor="share-url">Read-only link:</label>{' '}
              <input id="share-url" type="text" readOnly value={shareLink} onFocus={(e) => e.target.select()} />
              <button className="button button--small" type="button" onClick={copy}>Copy</button>
            </p>
          )}
          {message && <p className={`form-status form-status--${message.type}`} role="status">{message.text}</p>}
        </div>
      )} />
    </>
  );
}

/* ---------- /characters/shared/:token — read-only, no login needed ---------- */

export function SharedCharacterPage() {
  const { token } = useParams();
  const { status, data, error, reload } = useApi(`/api/shared/characters/${encodeURIComponent(token)}`);
  useTitle(data?.item?.name ?? 'Shared character');
  if (status === 'loading') return <p className="hint">Loading…</p>;
  if (status === 'failed') return <ErrorBox error={error} onRetry={error.kind === 'not-found' ? undefined : reload} />;
  return (
    <>
      <p className="hint shared-note">A character shared by <strong>{data.item.owner}</strong> — view only.</p>
      <CharacterSheet character={data.item} toolbar={(
        <p className="homebrew-actions">
          <button className="button button--small button--ghost" type="button" onClick={() => window.print()}>Print</button>
        </p>
      )} />
    </>
  );
}
