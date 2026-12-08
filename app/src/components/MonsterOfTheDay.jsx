import { useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { loadCatalog } from '../store/catalogSlice.js';
import { loadMonster, openMonster } from '../store/monstersSlice.js';
import { imageUrl } from '../api/dndApi.js';
import { formatCr, formatArmorClass, describeCreature } from '../utils/format.js';
import ErrorBox from './ErrorBox.jsx';

const PLACEHOLDER = '/images/placeholder.webp';

/** The same monster for the whole day, a new one tomorrow. */
function pickOfTheDay(list) {
  const day = Math.floor(Date.now() / 86_400_000); // days since 1 Jan 1970
  return list[(day * 7919) % list.length];          // 7919 is prime: neighbouring days get distant monsters
}

/** Short text for the card: the description if the API has one, otherwise the first trait. */
function blurb(monster) {
  const desc = Array.isArray(monster.desc) ? monster.desc.join(' ') : monster.desc;
  const trait = monster.special_abilities?.[0] ?? monster.actions?.[0];
  const text = desc || (trait ? `${trait.name}. ${trait.desc}` : '');
  return text.length > 240 ? `${text.slice(0, 240).trimEnd()}…` : text;
}

export default function MonsterOfTheDay() {
  const dispatch = useDispatch();
  const { status: listStatus, items, error: listError } = useSelector((state) => state.catalog);
  const chosen = useMemo(() => (items.length ? pickOfTheDay(items) : null), [items]);
  const entry = useSelector((state) => (chosen ? state.monsters.entities[chosen.index] : undefined));

  // Step 1: the list of all monsters. Step 2: the full data of today's monster.
  useEffect(() => { dispatch(loadCatalog()); }, [dispatch]);
  useEffect(() => { if (chosen) dispatch(loadMonster(chosen.index)); }, [dispatch, chosen]);

  const monster = entry?.data;
  const failed = listStatus === 'failed' ? listError : entry?.status === 'failed' ? entry.error : null;
  const retry = () => (listStatus === 'failed' ? dispatch(loadCatalog()) : dispatch(loadMonster(chosen.index)));

  return (
    <section className="section" aria-labelledby="motd-title" aria-busy={!monster && !failed}>
      <h2 className="section__title" id="motd-title">Monster of the Day</h2>

      {failed && <ErrorBox error={failed} onRetry={retry} />}

      {!failed && !monster && (
        <div className="featured" aria-hidden="true">
          <div className="featured__img skeleton" />
          <div className="featured__body">
            <div className="skeleton skeleton--title" />
            <div className="skeleton skeleton--line" />
            <div className="skeleton skeleton--line" />
            <div className="skeleton skeleton--line skeleton--short" />
          </div>
        </div>
      )}

      {monster && (
        <article className="featured">
          <img className="featured__img featured__img--api" src={imageUrl(monster.image) ?? PLACEHOLDER} alt={monster.image ? `${monster.name}, illustration from the SRD` : ''} />
          <div className="featured__body">
            <h3 className="featured__name">{monster.name}</h3>
            <p className="meta">{describeCreature(monster)}</p>
            <ul className="stats-inline">
              <li><abbr title="Armor Class">AC</abbr> {formatArmorClass(monster.armor_class)}</li>
              <li><abbr title="Hit Points">HP</abbr> {monster.hit_points}</li>
              <li><abbr title="Challenge Rating">CR</abbr> {formatCr(monster.challenge_rating)}</li>
            </ul>
            <p>{blurb(monster)}</p>
            <button className="button" type="button" onClick={() => dispatch(openMonster(monster.index))}>View details</button>
          </div>
        </article>
      )}
    </section>
  );
}
