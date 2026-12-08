import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../api/siteApi.js';
import { useApi, useTitle } from '../hooks.js';
import { formatCr, abilityModifier, signed, describeCreature } from '../utils/format.js';
import { ABILITY_KEYS, xpForCr, speedText, savingThrowsText, sensesText, proficiencyBonus, normalizeDetails } from '../utils/statblock.js';
import ErrorBox from '../components/ErrorBox.jsx';
import Tabs from '../components/Tabs.jsx';
import ActionsPanel from '../components/ActionsPanel.jsx';
import CommentsPanel from '../components/CommentsPanel.jsx';
import { StatusBadge } from './WorkshopPage.jsx';

const LONG = { strength: 'Strength', dexterity: 'Dexterity', constitution: 'Constitution', intelligence: 'Intelligence', wisdom: 'Wisdom', charisma: 'Charisma' };

/** Traits, reactions, legendary actions: the same markup as on an SRD monster page */
function Features({ id, title, items, intro, asList = false }) {
  if (!items?.length) return null;
  const entry = (f) => <><strong><em>{f.name}.</em></strong> {f.description}</>;
  return (
    <section className="statblock__section" aria-labelledby={`${id}-title`}>
      <h2 className="statblock__heading" id={`${id}-title`}>{title}</h2>
      {intro && <p>{intro}</p>}
      {asList
        ? <ul className="legendary">{items.map((f, i) => <li key={i}>{entry(f)}</li>)}</ul>
        : items.map((f, i) => <p key={i}>{entry(f)}</p>)}
    </section>
  );
}

/** The "Stats" tab: everything an SRD stat block has, built from the Workshop monster */
function HomebrewStats({ monster }) {
  const d = monster.details;
  const saves = savingThrowsText(d, monster.challengeRating);
  const optional = [
    ['Saving Throws', saves], ['Skills', d.skills],
    ['Damage Vulnerabilities', d.damageVulnerabilities], ['Damage Resistances', d.damageResistances],
    ['Damage Immunities', d.damageImmunities], ['Condition Immunities', d.conditionImmunities],
  ].filter(([, value]) => value);
  return (
    <>
      {monster.image && (
        <figure className="statblock__figure">
          <img src={monster.image} alt={`${monster.name}, picture by ${monster.author}`} />
        </figure>
      )}
      <p className="lead">{monster.description}</p>
      <dl className="props">
        <div><dt>Armor Class</dt><dd>{monster.armorClass}{d.armorType && ` (${d.armorType})`}</dd></div>
        <div><dt>Hit Points</dt><dd>{monster.hitPoints}{d.hitDice && ` (${d.hitDice})`}</dd></div>
        <div><dt>Speed</dt><dd>{speedText(d.speed)}</dd></div>
      </dl>
      <table className="abilities">
        <caption className="visually-hidden">Ability scores and modifiers</caption>
        <thead><tr>{ABILITY_KEYS.map((k) => <th key={k} scope="col"><abbr title={LONG[k]}>{k.slice(0, 3).toUpperCase()}</abbr></th>)}</tr></thead>
        <tbody><tr>{ABILITY_KEYS.map((k) => <td key={k}>{d.abilities[k]} ({signed(abilityModifier(d.abilities[k]))})</td>)}</tr></tbody>
      </table>
      <dl className="props">
        {optional.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        <div><dt>Senses</dt><dd>{sensesText(d)}</dd></div>
        <div><dt>Languages</dt><dd>{d.languages || '—'}</dd></div>
        <div><dt>Challenge</dt><dd>{formatCr(monster.challengeRating)} ({xpForCr(monster.challengeRating).toLocaleString('en-US')} XP)</dd></div>
        <div><dt>Proficiency Bonus</dt><dd>{signed(proficiencyBonus(monster.challengeRating))}</dd></div>
      </dl>
      <Features id="traits" title="Traits" items={d.traits} />
    </>
  );
}

// Route /workshop/:id — the :id part of the address comes from useParams()
export default function HomebrewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { status, data, error, reload } = useApi(`/api/homebrew/${encodeURIComponent(id)}`);
  const [deleting, setDeleting] = useState({ step: 'idle', error: null });
  // details are filled with defaults if the server sent none (an older server or an older monster)
  const monster = data?.item ? { ...data.item, details: normalizeDetails(data.item.details) } : null;
  useTitle(monster?.name ?? 'Workshop');

  const remove = async () => {
    if (deleting.step !== 'confirm') return setDeleting({ step: 'confirm', error: null });
    setDeleting({ step: 'busy', error: null });
    try {
      await api('DELETE', `/api/homebrew/${monster.id}`);
      navigate('/workshop');
    } catch (err) {
      setDeleting({ step: 'idle', error: err.message });
    }
  };

  return (
    <>
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li><a href="/">Home</a></li>
          <li><Link to="/workshop">Workshop</Link></li>
          <li><span aria-current="page">{monster?.name ?? '…'}</span></li>
        </ol>
      </nav>

      {status === 'loading' && <p className="hint" aria-busy="true">Summoning…</p>}
      {status === 'failed' && <ErrorBox error={error} onRetry={error.kind === 'not-found' ? undefined : reload} />}

      {monster && (
        <>
          <article className="statblock" aria-labelledby="homebrew-name">
            <header className="statblock__header">
              <h1 className="statblock__name" id="homebrew-name">{monster.name}</h1>
              <p className="meta">{describeCreature({ size: monster.size, type: monster.type, alignment: monster.details.alignment })} · forged by {monster.author}</p>
            </header>
            {monster.status !== 'approved' && (
              <p><StatusBadge status={monster.status} /> {monster.reviewNote && <span className="hint">Moderator: {monster.reviewNote}</span>}</p>
            )}

            <Tabs label="Monster sections" tabs={[
              {
                id: 'stats',
                label: 'Stats',
                content: <HomebrewStats monster={monster} />,
              },
              {
                id: 'actions',
                label: 'Actions',
                content: (
                  <>
                    <ActionsPanel actions={monster.actions} />
                    <Features id="reactions" title="Reactions" items={monster.details.reactions} />
                    <Features id="legendary" title="Legendary Actions" items={monster.details.legendaryActions} asList
                      intro={`The ${monster.name.toLowerCase()} can take 3 legendary actions, choosing from the options below. Only one legendary action option can be used at a time and only at the end of another creature's turn. The ${monster.name.toLowerCase()} regains spent legendary actions at the start of its turn.`} />
                  </>
                ),
              },
            ]} />

            <p className="homebrew-actions">
              {/* a file download from the API: Content-Disposition: attachment */}
              <a className="button button--small" href={`/api/homebrew/${monster.id}/export`} download>Download JSON</a>
              <a className="button button--small button--ghost" href={`/api/homebrew/${monster.id}/export?format=md`} download>Markdown</a>
              <button className="button button--small button--ghost" type="button" onClick={() => window.print()}>Print</button>
              {monster.canEdit && <Link className="button button--small button--ghost" to={`/workshop/${monster.id}/edit`}>Edit</Link>}
              {monster.canDelete && (
                <button className="button button--small button--ghost" type="button" onClick={remove} disabled={deleting.step === 'busy'}>
                  {deleting.step === 'confirm' ? 'Sure? Click again to delete' : 'Delete'}
                </button>
              )}
            </p>
            {deleting.error && <p className="form-status form-status--error" role="alert">{deleting.error}</p>}
          </article>

          <CommentsPanel url={`/api/homebrew/${monster.id}/comments`} canPost={monster.status === 'approved'} loginNext={`/workshop/${monster.id}`} />
        </>
      )}
    </>
  );
}
