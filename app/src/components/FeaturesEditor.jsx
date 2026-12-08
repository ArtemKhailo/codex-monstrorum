/** Editable list of "name + description" entries: traits, reactions, legendary actions of a Workshop monster. */
export default function FeaturesEditor({ id, title, items, onChange, max, error, hint, placeholder }) {
  const update = (i, key, value) => onChange(items.map((item, j) => (j === i ? { ...item, [key]: value } : item)));
  const remove = (i) => onChange(items.filter((_, j) => j !== i));
  const add = () => onChange([...items, { name: '', description: '' }]);
  const singular = title.replace(/s$/, '').toLowerCase();

  return (
    <fieldset className="actions-editor features-editor">
      <legend>{title}</legend>
      {hint && <p className="hint">{hint}</p>}
      {items.map((item, i) => {
        const field = (key) => `${id}-${i}-${key}`;
        return (
          <div className="features-editor__row" key={i}>
            <div className="field">
              <label htmlFor={field('name')}>Name</label>
              <input id={field('name')} type="text" maxLength="60" value={item.name} placeholder={placeholder}
                onChange={(e) => update(i, 'name', e.target.value)} />
            </div>
            <button type="button" className="link-button actions-editor__remove" onClick={() => remove(i)}
              aria-label={`Remove ${singular} ${item.name || i + 1}`}>Remove</button>
            <div className="field features-editor__desc">
              <label htmlFor={field('desc')}>Description</label>
              <textarea id={field('desc')} rows="2" maxLength="1000" value={item.description}
                onChange={(e) => update(i, 'description', e.target.value)} />
            </div>
          </div>
        );
      })}
      <button type="button" className="button button--small button--ghost" onClick={add} disabled={items.length >= max}>
        + Add {singular === 'legendary action' ? 'a legendary action' : `a ${singular}`}
      </button>
      {error && <p className="field-error" role="alert">{error}</p>}
    </fieldset>
  );
}
