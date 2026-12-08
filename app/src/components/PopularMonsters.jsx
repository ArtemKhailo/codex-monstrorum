import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { loadMonster, openMonster } from '../store/monstersSlice.js';
import { imageUrl } from '../api/dndApi.js';
import { formatCr } from '../utils/format.js';

// The API has no popularity data, so the top list is chosen by hand (ratings come later with the server)
const POPULAR = [
  { index: 'adult-red-dragon', stars: 5 },
  { index: 'lich', stars: 4 },
  { index: 'owlbear', stars: 4 },
  { index: 'mimic', stars: 3 },
];
const PLACEHOLDER = '/images/placeholder.webp';

function PopularCard({ index, stars }) {
  const dispatch = useDispatch();
  const entry = useSelector((state) => state.monsters.entities[index]);
  const monster = entry?.data;

  useEffect(() => { dispatch(loadMonster(index)); }, [dispatch, index]);

  if (entry?.status === 'failed') {
    return (
      <article className="card">
        <div className="card__img skeleton" aria-hidden="true" />
        <p className="card__error">
          {entry.error.message}{' '}
          <button className="link-button" type="button" onClick={() => dispatch(loadMonster(index))}>Retry</button>
        </p>
      </article>
    );
  }

  if (!monster) {
    return (
      <article className="card card--skeleton" aria-hidden="true">
        <div className="card__img skeleton" />
        <div className="skeleton skeleton--line" />
        <div className="skeleton skeleton--line skeleton--short" />
      </article>
    );
  }

  return (
    <article className="card">
      <span className="badge">CR {formatCr(monster.challenge_rating)}</span>
      <img className="card__img" src={imageUrl(monster.image) ?? PLACEHOLDER} alt="" />
      <h3 className="card__name">
        <button className="card__link card__button" type="button" onClick={() => dispatch(openMonster(index))}>
          {monster.name}
        </button>
      </h3>
      <p className="meta">{monster.size} {monster.type}</p>
      <p className="rating" aria-label={`Rating: ${stars} out of 5`}>{'★'.repeat(stars)}{'☆'.repeat(5 - stars)}</p>
    </article>
  );
}

export default function PopularMonsters() {
  return (
    <section className="section" aria-labelledby="popular-title">
      <div className="section__head">
        <h2 className="section__title" id="popular-title">Popular Monsters</h2>
        <a className="section__more" href="bestiary.html">See all monsters <span aria-hidden="true">→</span></a>
      </div>
      <ol className="card-grid card-grid--4 ranking">
        {POPULAR.map((monster) => (
          <li key={monster.index}><PopularCard {...monster} /></li>
        ))}
      </ol>
    </section>
  );
}
