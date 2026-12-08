import { isDamageFormula } from '../utils/dice.js';

const EMPTY_ACTION = { name: '', attackBonus: '', damage: '', description: '' };

/** Editable list of actions for the Workshop form and the character sheet. */
export default function ActionsEditor({ actions, onChange, error, canAdd = actions.length < 30 }) {
  const update = (i, key, value) => onChange(actions.map((a, j) => (j === i ? { ...a, [key]: value } : a)));
  const remove = (i) => onChange(actions.filter((_, j) => j !== i));
  const add = () => onChange([...actions, { ...EMPTY_ACTION }]);

  return (
    <fieldset className="actions-editor">
      <legend>Actions</legend>
      <p className="hint">Damage like <code>2d6+3 slashing</code>; several parts with “;”, e.g. <code>2d10+8 piercing; 2d6 fire</code>. Leave the attack bonus empty for saving-throw effects.</p>
      {actions.map((action, i) => {
        const badDamage = action.damage.trim() !== '' && !isDamageFormula(action.damage);
        const id = (key) => `action-${i}-${key}`;
        return (
          <div className="actions-editor__row" key={i}>
            <div className="field">
              <label htmlFor={id('name')}>Name</label>
              <input id={id('name')} type="text" maxLength="60" value={action.name} onChange={(e) => update(i, 'name', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor={id('bonus')}>Attack bonus</label>
              <input id={id('bonus')} type="number" min="-5" max="30" value={action.attackBonus ?? ''} onChange={(e) => update(i, 'attackBonus', e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor={id('damage')}>Damage</label>
              <input id={id('damage')} type="text" placeholder="2d6+3 slashing" value={action.damage} onChange={(e) => update(i, 'damage', e.target.value)}
                aria-invalid={badDamage ? 'true' : undefined} aria-describedby={badDamage ? id('damage-error') : undefined} />
              {badDamage && <p className="field-error" id={id('damage-error')}>Write it like 2d6+3 slashing.</p>}
            </div>
            <div className="field actions-editor__desc">
              <label htmlFor={id('desc')}>Description</label>
              <input id={id('desc')} type="text" maxLength="300" value={action.description} onChange={(e) => update(i, 'description', e.target.value)} />
            </div>
            <button type="button" className="link-button actions-editor__remove" onClick={() => remove(i)} aria-label={`Remove action ${action.name || i + 1}`}>Remove</button>
          </div>
        );
      })}
      <button type="button" className="button button--small button--ghost" onClick={add} disabled={!canAdd}>+ Add an action</button>
      {error && <p className="field-error" role="alert">{error}</p>}
    </fieldset>
  );
}

/** Form values → what the API expects (attackBonus as a number or null) */
export const actionsForApi = (actions) => actions
  .filter((a) => a.name.trim() || a.damage.trim())
  .map((a) => ({
    name: a.name.trim(),
    attackBonus: a.attackBonus === '' || a.attackBonus === null || a.attackBonus === undefined ? null : Number(a.attackBonus),
    damage: a.damage.trim(),
    description: a.description.trim(),
  }));

/** API → form values (numbers become strings for the inputs) */
export const actionsForForm = (actions = []) => actions.map((a) => ({
  name: a.name ?? '', attackBonus: a.attackBonus ?? '', damage: a.damage ?? '', description: a.description ?? '',
}));
