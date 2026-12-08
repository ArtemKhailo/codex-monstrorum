import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { ApiError, fetchMonster, fetchMonsterList, toErrorPayload } from '../api/dndApi.js';
import { getPosition } from '../api/geolocation.js';
import { REALMS, realmFromLatitude, pickRandom } from '../data/realms.js';

const SHOWN = 4;

/**
 * Index names in the realm table are written by hand, and some monsters exist in the API
 * only in several forms (e.g. "werewolf-human-form"). So each name is checked against
 * the real list: an exact match, or the first form that starts with the name.
 */
function existingIndexes(wanted, list) {
  const known = list.map((monster) => monster.index);
  return wanted
    .map((name) => known.find((index) => index === name) ?? known.find((index) => index.startsWith(`${name}-`)))
    .filter(Boolean);
}

/**
 * 1. Without an argument: asks the Geolocation API where the user is and picks a realm by latitude.
 *    With a realm id (chosen by hand): skips geolocation.
 * 2. Loads four random monsters of that realm in parallel (Promise.allSettled:
 *    one failed request does not throw away the others).
 */
export const discoverRealm = createAsyncThunk(
  'realm/discover',
  async (chosenRealm, { dispatch, getState, signal, rejectWithValue }) => {
    try {
      let coords = null;
      let realmId = chosenRealm;
      if (!realmId) {
        coords = await getPosition();
        realmId = realmFromLatitude(coords.latitude);
      }
      dispatch(realmSlice.actions.located({ coords, realmId }));

      // The full list: reuse the bestiary's one if it is already loaded for every CR, otherwise ask the server
      const { catalog } = getState();
      const fullListLoaded = catalog.status === 'succeeded' && catalog.filters.crMin === 0 && catalog.filters.crMax === 30;
      const list = fullListLoaded ? catalog.items : await fetchMonsterList({ crMin: 0, crMax: 30 }, { signal });

      const picks = pickRandom(existingIndexes(REALMS[realmId].monsters, list), SHOWN);
      if (picks.length === 0) throw new ApiError('data', 'The server has none of this realm\'s monsters.');
      const results = await Promise.allSettled(picks.map((index) => fetchMonster(index, { signal })));

      const monsters = results
        .filter((result) => result.status === 'fulfilled')
        .map(({ value }) => ({
          index: value.index,
          name: value.name,
          size: value.size,
          type: value.type,
          cr: value.challenge_rating,
        }));
      const failures = results.filter((result) => result.status === 'rejected');

      if (monsters.length === 0) throw failures[0].reason;
      return { monsters, missing: failures.length };
    } catch (error) {
      return rejectWithValue(toErrorPayload(error));
    }
  },
  { condition: (_, { getState }) => !['locating', 'loading'].includes(getState().realm.status) },
);

const realmSlice = createSlice({
  name: 'realm',
  initialState: {
    status: 'idle',   // idle | locating | loading | succeeded | failed
    coords: null,     // { latitude, longitude } or null when chosen by hand
    realmId: null,
    monsters: [],
    missing: 0,
    error: null,
  },
  reducers: {
    located(state, action) {
      const { coords, realmId } = action.payload;
      state.status = 'loading';
      // "Summon others" in the same realm keeps the coordinates found earlier
      if (coords || realmId !== state.realmId) state.coords = coords;
      state.realmId = realmId;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(discoverRealm.pending, (state, action) => {
        state.status = action.meta.arg ? 'loading' : 'locating';
        state.error = null;
      })
      .addCase(discoverRealm.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.monsters = action.payload.monsters;
        state.missing = action.payload.missing;
      })
      .addCase(discoverRealm.rejected, (state, action) => {
        state.status = 'failed';
        state.monsters = [];
        state.error = action.payload ?? { kind: 'unknown', message: action.error.message };
      });
  },
});

export default realmSlice.reducer;
