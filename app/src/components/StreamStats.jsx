import { useSelector } from 'react-redux';

/** Shows that data is really streamed: how much is in memory right now and how much was unloaded. */
export default function StreamStats() {
  const entities = useSelector((state) => state.monsters.entities);
  const loadedTotal = useSelector((state) => state.monsters.loadedTotal);
  const unloadedTotal = useSelector((state) => state.monsters.unloadedTotal);

  const entries = Object.values(entities);
  const inMemory = entries.filter((entry) => entry.status === 'loaded').length;
  const loading = entries.filter((entry) => entry.status === 'loading').length;

  return (
    <p className="stream-stats" aria-live="off">
      <span>In memory: <b data-stat="memory">{inMemory}</b></span>
      <span>Loading: <b data-stat="loading">{loading}</b></span>
      <span>Loaded so far: <b data-stat="loaded">{loadedTotal}</b></span>
      <span>Unloaded: <b data-stat="unloaded">{unloadedTotal}</b></span>
    </p>
  );
}
