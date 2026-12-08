import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { fetchMonster, toErrorPayload } from '../api/dndApi.js';
import { getPosition } from '../api/geolocation.js';
import { REALMS, realmFromLatitude, pickRandom } from '../data/realms.js';

const SHOWN = 4;

/**
 * 1. Without an argument: asks the Geolocation API where the user is and picks a realm by latitude.
 *    With a realm id (chosen by hand): skips geolocation.
 * 2. Loads four random monsters of that realm in parallel (Promise.allSettled:
 *    one failed request does not throw away the others).
 */
export const discoverRealm = createAsyncThunk(
  'realm/discover',
  async (chosenRealm, { dispatch, signal, rejectWithValue }) => {
    try {
      let coords = null;
      let realmId = chosenRealm;
      if (!realmId) {
        coords = await getPosition();
        realmId = realmFromLatitude(coords.latitude);
      }
      dispatch(realmSlice.actions.located({ coords, realmId }));

      const picks = pickRandom(REALMS[realmId].monsters, SHOWN);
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
