import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { loadCatalog } from './store/catalogSlice.js';
import ProgressBar from './components/ProgressBar.jsx';
import RealmPanel from './components/RealmPanel.jsx';
import Filters from './components/Filters.jsx';
import Results from './components/Results.jsx';
import MonsterDialog from './components/MonsterDialog.jsx';

export default function App() {
  const dispatch = useDispatch();
  const crMin = useSelector((state) => state.catalog.filters.crMin);
  const crMax = useSelector((state) => state.catalog.filters.crMax);

  // First request on page load, and a new one every time the user changes the CR range
  useEffect(() => {
    dispatch(loadCatalog());
  }, [dispatch, crMin, crMax]);

  return (
    <>
      <ProgressBar />

      <div className="page-intro">
        <h1 className="page-title">Bestiary</h1>
        <p>
          Every creature from the System Reference Document, loaded live from the D&amp;D 5e API.
          Scroll down: monsters are summoned as they come into view.
        </p>
      </div>

      <RealmPanel />

      <div className="catalog">
        <Filters />
        <Results />
      </div>

      <MonsterDialog />
    </>
  );
}
