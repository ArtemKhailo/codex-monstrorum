import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { store } from './store/store.js';
import MonsterOfTheDay from './components/MonsterOfTheDay.jsx';
import PopularMonsters from './components/PopularMonsters.jsx';
import MonsterDialog from './components/MonsterDialog.jsx';
import './app.css';

// Home page: the hero and "New from the Community" stay plain HTML,
// the two sections with real monsters are rendered by React.
createRoot(document.getElementById('home-root')).render(
  <StrictMode>
    <Provider store={store}>
      <MonsterOfTheDay />
      <PopularMonsters />
      <MonsterDialog />
    </Provider>
  </StrictMode>,
);
