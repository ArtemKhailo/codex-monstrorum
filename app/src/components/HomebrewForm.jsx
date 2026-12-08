import { useState } from 'react';
import { api } from '../api/siteApi.js';
import { formatCr } from '../utils/format.js';
import {
  SIZES, TYPES, CR_VALUES, EMPTY_MONSTER, EMPTY_DETAILS_FORM, monsterFromJson, readTextFile, detailsForForm, detailsForApi,
} from '../utils/homebrew.js';
import { averageHitPoints, suggestHitDice, HIT_DICE_RE, MAX_ENTRIES, MAX_HIT_POINTS } from '../utils/statblock.js';
import ActionsEditor, { actionsForApi, actionsForForm } from './ActionsEditor.jsx';
import StatsEditor, { ALIGNMENTS } from './StatsEditor.jsx';
import FeaturesEditor from './FeaturesEditor.jsx';

const MAX_IMAGE = 1024 * 1024;

/** Sends a picture file as the request body (PUT); returns the updated monster. */
async function uploadImage(id, file) {
  const response = await fetch(`/api/homebrew/${id}/image`, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error?.message ?? 'The picture was not uploaded.');
  return data.item;
}

/**
 * Create (POST /api/homebrew) or edit (PUT /api/homebrew/{id}) a Workshop monster.
 * Fields can be filled from an uploaded JSON file; a picture can be attached.
 */
export default function HomebrewForm({ existing = null, onSaved, title = 'Summon a Monster' }) {
  const [values, setValues] = useState(existing ? {
    name: existing.name, size: existing.size, type: existing.type, challenge_rating: String(existing.challengeRating),
    armor_class: String(existing.armorClass), hit_points: String(existing.hitPoints), description: existing.description,
  } : EMPTY_MONSTER);
  const [actions, setActions] = useState(actionsForForm(existing?.actions));
  const [details, setDetails] = useState(existing ? detailsForForm(existing.details) : EMPTY_DETAILS_FORM);
  const [image, setImage] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [status, setStatus] = useState({ type: '', text: '' });
  const [sending, setSending] = useState(false);

  const change = (event) => setValues((v) => ({ ...v, [event.target.name]: event.target.value }));

  // Upload of a JSON file: read in the browser, put into the form
  const importFile = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 200_000) throw new Error('The file is too big (max 200 KB).');
      const data = JSON.parse(await readTextFile(file));
      const imported = monsterFromJson(data);
      setValues(imported.values);
      setDetails(imported.details);
      setActions(imported.actions);
      setFieldErrors({});
      setStatus({ type: 'success', text: `“${data.name}” loaded from ${file.name}. Check the fields and press “${existing ? 'Save' : 'Summon'}”.` });
    } catch (error) {
      setStatus({ type: 'error', text: error instanceof SyntaxError ? 'This is not a valid JSON file.' : error.message });
    } finally {
      event.target.value = '';
    }
  };

  const chooseImage = (event) => {
    const file = event.target.files[0];
    if (!file) return setImage(null);
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      event.target.value = '';
      return setStatus({ type: 'error', text: 'The picture must be PNG, JPEG or WebP.' });
    }
    if (file.size > MAX_IMAGE) {
      event.target.value = '';
      return setStatus({ type: 'error', text: 'The picture is larger than 1 MB.' });
    }
    setImage(file);
    setStatus({ type: '', text: '' });
  };

  const submit = async (event) => {
    event.preventDefault();
    setSending(true); // one request at a time
    setStatus({ type: '', text: 'Sending…' });
    try {
      const body = {
        ...values,
        challenge_rating: Number(values.challenge_rating), armor_class: Number(values.armor_class), hit_points: Number(values.hit_points),
        actions: actionsForApi(actions),
        details: detailsForApi(details),
      };
      let { item } = existing
        ? await api('PUT', `/api/homebrew/${existing.id}`, { body })
        : await api('POST', '/api/homebrew', { body });
      if (image) item = await uploadImage(item.id, image);
      setFieldErrors({});
      if (!existing) {
        setValues(EMPTY_MONSTER);
        setActions([]);
        setDetails(EMPTY_DETAILS_FORM);
        setImage(null);
      }
      setStatus({ type: 'success', text: `“${item.name}” is sent to the moderators.` });
      onSaved?.(item);
    } catch (error) {
      setFieldErrors(error.fields ?? {});
      setStatus({ type: 'error', text: error.message });
    } finally {
      setSending(false);
    }
  };

  // Hit dice: the average they give, and a suggestion from size + HP + Constitution
  const setDetail = (key, value) => setDetails((d) => ({ ...d, [key]: value }));
  const average = averageHitPoints(details.hitDice);
  const badHitDice = details.hitDice.trim() !== '' && !HIT_DICE_RE.test(details.hitDice.replace(/\s/g, ''));
  // one limit for the whole stat block (actions, traits, reactions, legendary actions together)
  const entries = actions.length + details.traits.length + details.reactions.length + details.legendaryActions.length;
  const canAdd = entries < MAX_ENTRIES;
  const suggestDice = () => setDetail('hitDice', suggestHitDice(values.size, values.hit_points, details.abilities.constitution));

  const field = (name, label, input) => (
    <div className="field">
      <label htmlFor={`h-${name}`}>{label}</label>
      {input}
      {fieldErrors[name] && <p className="field-error" id={`h-${name}-error`}>{fieldErrors[name]}</p>}
    </div>
  );
  const aria = (name) => ({ id: `h-${name}`, name, 'aria-invalid': fieldErrors[name] ? 'true' : undefined, 'aria-describedby': fieldErrors[name] ? `h-${name}-error` : undefined });

  return (
    <form className="summon-form" onSubmit={submit} aria-labelledby="summon-title" noValidate>
      <h2 className="section__title" id="summon-title">{title}</h2>
      {existing && <p className="hint">After saving, the monster goes back to moderation.</p>}
      <div className="summon-form__import">
        <label className="button button--small button--ghost" htmlFor="h-file">Import from a JSON file…</label>
        <input className="visually-hidden" type="file" id="h-file" accept=".json,application/json" onChange={importFile} />
        <span className="hint">Use a file exported from the bestiary or the Workshop.</span>
      </div>
      <div className="summon-form__grid">
        {field('name', 'Name', <input type="text" maxLength="60" value={values.name} onChange={change} {...aria('name')} />)}
        {field('size', 'Size', <select value={values.size} onChange={change} {...aria('size')}>{SIZES.map((s) => <option key={s}>{s}</option>)}</select>)}
        {field('type', 'Type', <select value={values.type} onChange={change} {...aria('type')}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>)}
        {field('challenge_rating', 'Challenge rating', <select value={values.challenge_rating} onChange={change} {...aria('challenge_rating')}>{CR_VALUES.map((cr) => <option key={cr} value={cr}>{formatCr(cr)}</option>)}</select>)}
        {field('armor_class', 'Armor Class', <input type="number" min="1" max="30" value={values.armor_class} onChange={change} {...aria('armor_class')} />)}
        {field('hit_points', 'Hit Points', <input type="number" min="1" max={MAX_HIT_POINTS} value={values.hit_points} onChange={change} {...aria('hit_points')} />)}
        {field('alignment', 'Alignment', <>
          <input type="text" maxLength="40" list="h-alignments" value={details.alignment} placeholder="chaotic evil"
            onChange={(e) => setDetail('alignment', e.target.value)} {...aria('alignment')} />
          <datalist id="h-alignments">{ALIGNMENTS.map((a) => <option key={a} value={a} />)}</datalist>
        </>)}
        {field('armorType', 'Armor type', <input type="text" maxLength="40" value={details.armorType} placeholder="natural armor"
          onChange={(e) => setDetail('armorType', e.target.value)} {...aria('armorType')} />)}
        {field('hitDice', 'Hit dice', <>
          <input type="text" maxLength="12" value={details.hitDice} placeholder="10d8+10"
            onChange={(e) => setDetail('hitDice', e.target.value)} {...aria('hitDice')} />
          <p className="hint hit-dice-hint">
            {badHitDice && 'Write it like 10d8+10. '}
            {average !== null && <>Average {average} HP. {String(average) !== String(values.hit_points) && (
              <button type="button" className="link-button" onClick={() => setValues((v) => ({ ...v, hit_points: String(average) }))}>Use as Hit Points</button>
            )} </>}
            <button type="button" className="link-button" onClick={suggestDice}>Suggest from size, HP and CON</button>
          </p>
        </>)}
      </div>
      {field('description', 'Description', <textarea rows="4" maxLength="5000" value={values.description} onChange={change} {...aria('description')} placeholder="What is it, where does it live, how does it fight?" />)}
      <StatsEditor details={details} onChange={setDetails} fieldErrors={fieldErrors} cr={values.challenge_rating} />
      <FeaturesEditor id="trait" title="Traits" items={details.traits} onChange={(list) => setDetail('traits', list)} canAdd={canAdd}
        error={fieldErrors.traits} placeholder="Amphibious" hint="Special abilities that are always on: Amphibious, Magic Resistance, Pack Tactics…" />
      <ActionsEditor actions={actions} onChange={setActions} error={fieldErrors.actions} canAdd={canAdd} />
      <p className="hint entries-count" aria-live="polite">{entries} of {MAX_ENTRIES} entries in the stat block (actions, traits, reactions and legendary actions together).</p>
      <FeaturesEditor id="reaction" title="Reactions" items={details.reactions} onChange={(list) => setDetail('reactions', list)} canAdd={canAdd}
        error={fieldErrors.reactions} placeholder="Parry" />
      <FeaturesEditor id="legendary" title="Legendary Actions" items={details.legendaryActions} onChange={(list) => setDetail('legendaryActions', list)} canAdd={canAdd}
        error={fieldErrors.legendaryActions} placeholder="Tail Attack (Costs 2 Actions)"
        hint="Only for boss monsters: the creature can take 3 legendary actions, one at the end of another creature's turn." />
      <div className="field">
        <label htmlFor="h-image">Picture (PNG, JPEG or WebP, up to 1 MB){existing?.image && ' — replaces the current one'}</label>
        <input type="file" id="h-image" accept="image/png,image/jpeg,image/webp" onChange={chooseImage} />
      </div>
      <p className={status.type ? `form-status form-status--${status.type}` : 'form-status'} role="status">{status.text}</p>
      <button className="button" type="submit" disabled={sending}>{sending ? 'Sending…' : existing ? 'Save and send to moderation' : 'Summon'}</button>
    </form>
  );
}
