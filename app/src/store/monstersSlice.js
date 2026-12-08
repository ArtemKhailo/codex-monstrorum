import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { fetchMonster, toErrorPayload } from '../api/dndApi.js';

/**
 * Full data of one monster. A card calls it when it scrolls close to the screen.
 * `condition`: no second request for a monster that is already loading or loaded.
 */
export const loadMonster = createAsyncThunk(
  'monsters/load',
  async (index, { signal, rejectWithValue }) => {
    try {
      return await fetchMonster(index, { signal });
    } catch (error) {
      return rejectWithValue(toErrorPayload(error));
    }
  },
  {
    condition: (index, { getState }) => {
      const entry = getState().monsters.entities[index];
      return !entry || entry.status === 'failed';
    },
  },
);

const monstersSlice = createSlice({
  name: 'monsters',
  initialState: {
    entities: {},   // index → { status: 'loading' | 'loaded' | 'failed', data, error }
    openIndex: null, // monster shown in the dialog (never unloaded while open)
    loadedTotal: 0,  // statistics for the "streaming" counter
    unloadedTotal: 0,
  },
  reducers: {
    // A card went far away from the screen: forget its data to keep memory small
    unloadMonster(state, action) {
      const index = action.payload;
      const entry = state.entities[index];
      if (entry?.status === 'loaded' && index !== state.openIndex) {
        delete state.entities[index];
        state.unloadedTotal += 1;
      }
    },
    openMonster(state, action) {
      state.openIndex = action.payload;
    },
    closeMonster(state) {
      state.openIndex = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadMonster.pending, (state, action) => {
        state.entities[action.meta.arg] = { status: 'loading' };
      })
      .addCase(loadMonster.fulfilled, (state, action) => {
        state.entities[action.meta.arg] = { status: 'loaded', data: action.payload };
        state.loadedTotal += 1;
      })
      .addCase(loadMonster.rejected, (state, action) => {
        state.entities[action.meta.arg] = {
          status: 'failed',
          error: action.payload ?? { kind: 'unknown', message: action.error.message },
        };
      });
  },
});

export const { unloadMonster, openMonster, closeMonster } = monstersSlice.actions;
export default monstersSlice.reducer;
