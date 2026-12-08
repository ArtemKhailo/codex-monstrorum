import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { setQuery, setCrRange, setSort, setTypeFilter, setSizeFilter, resetFilters, loadCatalog } from '../store/catalogSlice.js';
import { loadMonsterIndex } from '../store/monsterIndexSlice.js';
import { SIZES, TYPES } from '../utils/homebrew.js';
import { CR_VALUES } from '../api/dndApi.js';
import { formatCr } from '../utils/format.js';
import { useDebouncedValue } from '../hooks.js';

export default function Filters() {
  const dispatch = useDispatch();
  const { crMin, crMax, sort, type, size } = useSelector((state) => state.catalog.filters);
  const index = useSelector((state) => state.monsterIndex);

  // the type & size table is asked for only once per visit
  useEffect(() => { dispatch(loadMonsterIndex()); }, [dispatch]);
  const loading = useSelector((state) => state.catalog.status === 'loading');

  // The name filter works on the list that is already loaded, so it does not hit the server.
  // It waits until the user stops typing (debounce) before filtering.
  // The search form on the home page sends ?q=… — start with that text
  const [text, setText] = useState(() => new URLSearchParams(window.location.search).get('q') ?? '');
  const debouncedText = useDebouncedValue(text, 300);
  useEffect(() => {
    dispatch(setQuery(debouncedText.trim()));
  }, [dispatch, debouncedText]);

  const changeCr = (key) => (event) => {
    dispatch(setCrRange({ crMin, crMax, [key]: Number(event.target.value) }));
  };

  const reset = () => {
    setText('');
    dispatch(resetFilters());
  };

  const crOptions = CR_VALUES.map((cr) => (
    <option key={cr} value={cr}>{formatCr(cr)}</option>
  ));

  return (
    <form className="filters" aria-labelledby="filters-title" onSubmit={(event) => event.preventDefault()}>
      <h2 className="filters__title" id="filters-title">Filter monsters</h2>

      <div className="field">
        <label htmlFor="f-name">Name</label>
        <input
          type="search"
          id="f-name"
          placeholder="e.g. dragon"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>

      {/* Disabled while the list is loading: one list request at a time */}
      <fieldset className="field field--range" disabled={loading} aria-describedby="cr-hint">
        <legend>Challenge rating</legend>
        <label htmlFor="f-cr-min">From</label>
        <select id="f-cr-min" value={crMin} onChange={changeCr('crMin')}>{crOptions}</select>
        <label htmlFor="f-cr-max">to</label>
        <select id="f-cr-max" value={crMax} onChange={changeCr('crMax')}>{crOptions}</select>
      </fieldset>
      <p className="hint" id="cr-hint">
        {loading ? 'Asking the server…' : 'Changing the rating asks the server for a new list.'}
      </p>

      <fieldset className="field field--pair" disabled={index.status !== 'succeeded'} aria-describedby="ts-hint">
        <legend>Type and size</legend>
        <label className="visually-hidden" htmlFor="f-type">Type</label>
        <select id="f-type" value={type} onChange={(e) => dispatch(setTypeFilter(e.target.value))}>
          <option value="">any type</option>
          {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <label className="visually-hidden" htmlFor="f-size">Size</label>
        <select id="f-size" value={size} onChange={(e) => dispatch(setSizeFilter(e.target.value))}>
          <option value="">any size</option>
          {SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </fieldset>
      <p className="hint" id="ts-hint">
        {index.status === 'loading' && 'Preparing the type and size table on our server…'}
        {index.status === 'failed' && <>The type and size table is not available. <button type="button" className="link-button" onClick={() => dispatch(loadMonsterIndex())}>Try again</button></>}
      </p>

      <fieldset className="field">
        <legend>Order</legend>
        <label className="choice">
          <input type="radio" name="sort" value="asc" checked={sort === 'asc'} onChange={() => dispatch(setSort('asc'))} />
          Name A → Z
        </label>
        <label className="choice">
          <input type="radio" name="sort" value="desc" checked={sort === 'desc'} onChange={() => dispatch(setSort('desc'))} />
          Name Z → A
        </label>
      </fieldset>

      <div className="filters__actions">
        <button className="button button--ghost" type="button" onClick={reset} disabled={loading}>Reset</button>
      </div>

      <details className="error-lab">
        <summary>Test error handling</summary>
        <p className="hint">Each button sends a request that fails on purpose.</p>
        <div className="error-lab__buttons">
          <button className="button button--small button--ghost" type="button" disabled={loading}
            onClick={() => dispatch(loadCatalog({ broken: 'not-found' }))}>Wrong monster (404)</button>
          <button className="button button--small button--ghost" type="button" disabled={loading}
            onClick={() => dispatch(loadCatalog({ broken: 'timeout' }))}>Timeout</button>
          <button className="button button--small button--ghost" type="button" disabled={loading}
            onClick={() => dispatch(loadCatalog({ broken: 'network' }))}>Unknown server</button>
        </div>
      </details>
    </form>
  );
}
