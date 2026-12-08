import { useDispatch, useSelector } from 'react-redux';
import { discoverRealm } from '../store/realmSlice.js';
import { openMonster } from '../store/monstersSlice.js';
import { REALMS, REALM_IDS } from '../data/realms.js';
import { formatCr, formatCoordinates } from '../utils/format.js';
import ErrorBox from './ErrorBox.jsx';

const SKELETONS = [0, 1, 2, 3];

/** "Monsters of your realm": Geolocation API → realm by latitude → four monsters from the API. */
export default function RealmPanel() {
  const dispatch = useDispatch();
  const { status, coords, realmId, monsters, missing, error } = useSelector((state) => state.realm);
  const busy = status === 'locating' || status === 'loading';
  const realm = realmId ? REALMS[realmId] : null;

  const chooseByHand = (event) => {
    if (event.target.value) dispatch(discoverRealm(event.target.value));
  };

  return (
    <section className="section realm" aria-labelledby="realm-title" aria-busy={busy}>
      <h2 className="section__title" id="realm-title">Monsters of your realm</h2>
      <p className="realm__intro">
        Let the Codex see where you are, and it will tell you which creatures roam your part of the world.
      </p>

      <div className="realm__controls">
        <button className="button" type="button" disabled={busy} onClick={() => dispatch(discoverRealm())}>
          {status === 'locating' ? 'Locating…' : 'Find my realm'}
        </button>
        <span className="realm__or">or</span>
        <label className="visually-hidden" htmlFor="realm-pick">Choose a realm by hand</label>
        <select id="realm-pick" value="" disabled={busy} onChange={chooseByHand}>
          <option value="">choose a realm by hand…</option>
          {REALM_IDS.map((id) => <option key={id} value={id}>{REALMS[id].name}</option>)}
        </select>
      </div>

      <div role="status" className="realm__status">
        {status === 'locating' && <p>Asking your browser where you are… Allow access in the pop-up.</p>}
        {(status === 'loading' || status === 'succeeded') && realm && (
          <p>
            {coords ? <>You are at <strong>{formatCoordinates(coords)}</strong> — </> : 'You chose '}
            the <strong>{realm.name}</strong>. {realm.blurb}
            {status === 'succeeded' && ' Beware of:'}
          </p>
        )}
      </div>

      {status === 'failed' && (
        <ErrorBox error={error} onRetry={() => dispatch(discoverRealm(error.kind?.startsWith('geo') ? undefined : realmId))} />
      )}

      {status === 'loading' && (
        <ul className="card-grid card-grid--4" aria-hidden="true">
          {SKELETONS.map((i) => <li key={i}><div className="card card--mini card--skeleton"><div className="skeleton skeleton--thumb" /><div className="skeleton skeleton--line" /></div></li>)}
        </ul>
      )}

      {status === 'succeeded' && (
        <>
          <ul className="card-grid card-grid--4 realm__monsters">
            {monsters.map((monster) => (
              <li key={monster.index}>
                <article className="card card--mini">
                  <span className="realm__cr">CR {formatCr(monster.cr)}</span>
                  <div>
                    <h3 className="card__name">
                      <button className="card__link card__button" type="button" onClick={() => dispatch(openMonster(monster.index))}>
                        {monster.name}
                      </button>
                    </h3>
                    <p className="meta">{monster.size} {monster.type}</p>
                  </div>
                </article>
              </li>
            ))}
          </ul>
          <p className="realm__footer">
            {missing > 0 && <span className="hint">{missing} more could not be summoned (the server did not answer). </span>}
            <button className="link-button" type="button" disabled={busy} onClick={() => dispatch(discoverRealm(realmId))}>
              Summon others
            </button>
          </p>
        </>
      )}
    </section>
  );
}
