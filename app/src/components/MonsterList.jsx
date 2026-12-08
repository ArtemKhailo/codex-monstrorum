import { useEffect, useRef, useState } from 'react';
import { useInView } from '../hooks.js';
import MonsterCard from './MonsterCard.jsx';

const PAGE = 12;

/**
 * Infinite scroll: shows PAGE cards and adds the next PAGE when the invisible
 * "sentinel" at the end of the list comes within 600 px of the screen.
 * Every card loads and unloads its own data (see MonsterCard).
 */
export default function MonsterList({ monsters }) {
  const [shown, setShown] = useState(PAGE);
  const sentinelRef = useRef(null);
  const nearEnd = useInView(sentinelRef, '600px 0px');

  useEffect(() => {
    if (nearEnd && shown < monsters.length) {
      setShown((count) => Math.min(count + PAGE, monsters.length));
    }
  }, [nearEnd, shown, monsters.length]);

  return (
    <>
      <ul className="card-grid card-grid--3 monster-list">
        {monsters.slice(0, shown).map((monster) => (
          <li key={monster.index}>
            <MonsterCard index={monster.index} name={monster.name} />
          </li>
        ))}
      </ul>
      <div ref={sentinelRef} className="list-end" aria-hidden="true">
        {shown < monsters.length ? 'More monsters are coming…' : '— the end of the bestiary —'}
      </div>
    </>
  );
}
