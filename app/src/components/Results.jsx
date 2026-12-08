import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { loadCatalog } from '../store/catalogSlice.js';
import { formatCr } from '../utils/format.js';
import ErrorBox from './ErrorBox.jsx';
import MonsterList from './MonsterList.jsx';
import StreamStats from './StreamStats.jsx';

const SKELETONS = Array.from({ length: 9 }, (_, i) => i);

export default function Results() {
  const dispatch = useDispatch();
  const { status, items, error } = useSelector((state) => state.catalog);
  const { query, sort, crMin, crMax } = useSelector((state) => state.catalog.filters);

  // Name filter and order are applied here, on the already loaded list
  const visible = useMemo(() => {
    const needle = query.toLowerCase();
    const found = items.filter((monster) => monster.name.toLowerCase().includes(needle));
    found.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'desc') found.reverse();
    return found;
  }, [items, query, sort]);

  // The list is "remounted" (scroll position, loaded pages) whenever its content changes
  const listKey = `${crMin}-${crMax}-${query}-${sort}-${items.length}`;

  return (
    <section className="results" aria-labelledby="results-title" aria-busy={status === 'loading'}>
      <h2 className="visually-hidden" id="results-title">Results</h2>

      <p className="results__count" role="status">
        {status === 'loading' && 'Summoning the list of monsters…'}
        {status === 'succeeded' && `Showing ${visible.length} of ${items.length} monsters · CR ${formatCr(crMin)}–${formatCr(crMax)}`}
        {status === 'failed' && 'The list could not be loaded.'}
      </p>

      {status === 'loading' && (
        <ul className="card-grid card-grid--3" aria-hidden="true">
          {SKELETONS.map((i) => <li key={i}><div className="card card--skeleton"><div className="skeleton skeleton--img" /><div className="skeleton skeleton--line" /><div className="skeleton skeleton--line skeleton--short" /></div></li>)}
        </ul>
      )}

      {status === 'failed' && <ErrorBox error={error} onRetry={() => dispatch(loadCatalog())} />}

      {status === 'succeeded' && visible.length === 0 && (
        <p className="empty">No monster matches these filters. Try another name or a wider rating range.</p>
      )}

      {status === 'succeeded' && visible.length > 0 && (
        <>
          <StreamStats />
          <MonsterList key={listKey} monsters={visible} />
        </>
      )}
    </section>
  );
}
