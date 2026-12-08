import { useState } from 'react';
import { rollAttack, rollDamage, signed } from '../utils/dice.js';

const LOG_LIMIT = 8;

/**
 * List of actions with "Attack" and "Damage" buttons and a dice tray (normal / advantage / disadvantage).
 * The same look as the dice on the server-rendered monster page (Lab 3).
 */
export default function ActionsPanel({ actions }) {
  const [mode, setMode] = useState('normal');
  const [last, setLast] = useState(null);
  const [log, setLog] = useState([]);

  const record = (entry) => {
    setLast(entry);
    setLog((previous) => [entry, ...previous].slice(0, LOG_LIMIT));
  };

  const attack = (action) => {
    const r = rollAttack(action.attackBonus, mode);
    record({ id: Date.now() + Math.random(), title: `${action.name} attack`, total: r.total, details: r.details, crit: r.natural === 20, fumble: r.natural === 1 });
  };
  const damage = (action) => {
    const r = rollDamage(action.damage);
    record({ id: Date.now() + Math.random(), title: `${action.name} damage`, total: r.total, details: r.details });
  };

  if (!actions?.length) return <p className="hint">No actions yet.</p>;

  return (
    <>
      <div className="dice-tray">
        <fieldset className="dice-mode">
          <legend>Attack rolls</legend>
          {['normal', 'advantage', 'disadvantage'].map((m) => (
            <label className="choice" key={m}>
              <input type="radio" name="roll-mode" value={m} checked={mode === m} onChange={() => setMode(m)} /> {m[0].toUpperCase() + m.slice(1)}
            </label>
          ))}
        </fieldset>
        <p className={`dice-result${last?.crit ? ' is-crit' : ''}${last?.fumble ? ' is-fumble' : ''}`} aria-live="polite">
          {last
            ? <>{last.title}: <strong>{last.total}</strong> ({last.details})</>
            : <>Click <em>Attack</em> or <em>Damage</em> under an action to roll the dice.</>}
        </p>
        {log.length > 0 && (
          <ol className="roll-log" aria-label="Previous rolls">
            {log.map((entry) => <li key={entry.id}>{entry.title}: {entry.total} — {entry.details}</li>)}
          </ol>
        )}
      </div>

      {actions.map((action, i) => (
        <p key={`${i}-${action.name}`}>
          <strong><em>{action.name}.</em></strong>{' '}
          {action.attackBonus !== null && action.attackBonus !== undefined && <><em>Attack:</em> {signed(action.attackBonus)} to hit. </>}
          {action.damage && <><em>Hit:</em> {action.damage}. </>}
          {action.description}
          <span className="roll-buttons">
            {action.attackBonus !== null && action.attackBonus !== undefined && (
              <button type="button" className="roll-btn" onClick={() => attack(action)} aria-label={`Roll ${action.name} attack`}>Attack {signed(action.attackBonus)}</button>
            )}
            {action.damage && (
              <button type="button" className="roll-btn" onClick={() => damage(action)} aria-label={`Roll ${action.name} damage`}>
                {/healing/.test(action.damage) ? 'Roll' : 'Damage'}
              </button>
            )}
          </span>
        </p>
      ))}
    </>
  );
}
