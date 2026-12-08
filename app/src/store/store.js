import { configureStore } from '@reduxjs/toolkit';
import catalogReducer from './catalogSlice.js';
import monstersReducer from './monstersSlice.js';
import realmReducer from './realmSlice.js';
import sessionReducer from './sessionSlice.js';
import monsterIndexReducer from './monsterIndexSlice.js';

// One store for the whole page. Components read it with useSelector
// and change it only by dispatching actions.
export const store = configureStore({
  reducer: {
    catalog: catalogReducer,   // filters + list of monsters
    monsters: monstersReducer, // full data of monsters near the screen (streaming cache)
    realm: realmReducer,       // "Monsters of your realm" (geolocation)
    session: sessionReducer,   // who is logged in (Lab 6)
    monsterIndex: monsterIndexReducer, // type & size of every monster (filters)
  },
});

// Small selectors shared by several components
export const selectIsBusy = (state) =>
  state.catalog.status === 'loading'
  || ['locating', 'loading'].includes(state.realm.status)
  || state.monsterIndex.status === 'loading'
  || Object.values(state.monsters.entities).some((entry) => entry.status === 'loading');
