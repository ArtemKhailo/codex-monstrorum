import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { loadMonster, unloadMonster, openMonster } from '../store/monstersSlice.js';
import { imageUrl } from '../api/dndApi.js';
import { formatCr, formatArmorClass } from '../utils/format.js';
import { useInView } from '../hooks.js';

const PLACEHOLDER = '/images/placeholder.webp';

/**
 * Streaming card.
 * - closer than 400 px to the screen  → load the monster's data;
 * - farther than 1600 px from the screen → unload it (the card keeps only the name).
 * The gap between the two margins stops a card from loading/unloading on every small scroll.
 */
export default function MonsterCard({ index, name }) {
  const dispatch = useDispatch();
  const cardRef = useRef(null);
  const near = useInView(cardRef, '400px 0px');
  const keep = useInView(cardRef, '1600px 0px');
  const entry = useSelector((state) => state.monsters.entities[index]);

  useEffect(() => {
    if (near) dispatch(loadMonster(index));
  }, [dispatch, index, near]);

  useEffect(() => {
    if (!keep) dispatch(unloadMonster(index));
  }, [dispatch, index, keep]);

  const status = entry?.status ?? 'unloaded';
  const monster = entry?.data;

  return (
    <article ref={cardRef} className={`card monster-card monster-card--${status}`} data-index={index}>
      {monster && <span className="badge">CR {formatCr(monster.challenge_rating)}</span>}

      {monster
        ? <img className="card__img" src={imageUrl(monster.image) ?? PLACEHOLDER} alt="" width="480" height="360" loading="lazy" />
        : <div className="card__img skeleton skeleton--img" aria-hidden="true" />}

      <h3 className="card__name">
        <button className="card__link card__button" type="button" onClick={() => dispatch(openMonster(index))}>
          {name}
        </button>
      </h3>

      {monster && (
        <>
          <p className="meta">{monster.size} {monster.type}</p>
          <ul className="stats-inline">
            <li><abbr title="Armor Class">AC</abbr> {formatArmorClass(monster.armor_class)}</li>
            <li><abbr title="Hit Points">HP</abbr> {monster.hit_points}</li>
          </ul>
        </>
      )}
      {(status === 'loading' || status === 'unloaded') && <p className="meta">Summoning…</p>}
      {status === 'failed' && (
        <p className="card__error">
          {entry.error.message}{' '}
          <button className="link-button" type="button" onClick={() => dispatch(loadMonster(index))}>Retry</button>
        </p>
      )}
    </article>
  );
}
