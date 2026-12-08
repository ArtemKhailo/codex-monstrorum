import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { loadMonster, closeMonster } from '../store/monstersSlice.js';
import ErrorBox from './ErrorBox.jsx';
import StatBlock from './StatBlock.jsx';

/** Modal window with the full stat block. Uses the native <dialog> element. */
export default function MonsterDialog() {
  const dispatch = useDispatch();
  const dialogRef = useRef(null);
  const index = useSelector((state) => state.monsters.openIndex);
  const entry = useSelector((state) => (index ? state.monsters.entities[index] : undefined));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (index) {
      if (!dialog.open) dialog.showModal();
      dispatch(loadMonster(index)); // does nothing if the data is already in the store
    } else if (dialog.open) {
      dialog.close();
    }
  }, [dispatch, index]);

  // A click on the dark backdrop (outside the content) closes the window
  const closeOnBackdrop = (event) => {
    if (event.target === dialogRef.current) dialogRef.current.close();
  };

  return (
    <dialog
      ref={dialogRef}
      className="monster-dialog"
      aria-labelledby="dialog-title"
      onClose={() => dispatch(closeMonster())}
      onClick={closeOnBackdrop}
    >
      <div className="monster-dialog__inner">
        <button className="monster-dialog__close" type="button" aria-label="Close" onClick={() => dialogRef.current.close()}>✕</button>

        {(!entry || entry.status === 'loading') && (
          <div className="monster-dialog__loading" aria-busy="true">
            <h2 className="visually-hidden" id="dialog-title">Loading monster</h2>
            <div className="skeleton skeleton--title" />
            <div className="skeleton skeleton--line" />
            <div className="skeleton skeleton--line" />
            <div className="skeleton skeleton--line skeleton--short" />
          </div>
        )}

        {entry?.status === 'failed' && (
          <>
            <h2 className="visually-hidden" id="dialog-title">Error</h2>
            <ErrorBox error={entry.error} onRetry={() => dispatch(loadMonster(index))} />
          </>
        )}

        {entry?.status === 'loaded' && (
          <>
            <StatBlock monster={entry.data} titleId="dialog-title" />
            <p className="monster-dialog__more">
              <a className="button button--small" href={`/monster.html?index=${encodeURIComponent(index)}`}>
                Full page with dice and comments <span aria-hidden="true">→</span>
              </a>
            </p>
          </>
        )}
      </div>
    </dialog>
  );
}
