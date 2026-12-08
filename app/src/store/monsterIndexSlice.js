import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { api } from '../api/siteApi.js';
import { toErrorPayload } from '../api/dndApi.js';

// Type and size of every SRD monster, from OUR server (GET /api/monster-index):
// the D&D API list has only names, so the server prepares this table once a week.
export const loadMonsterIndex = createAsyncThunk(
  'monsterIndex/load',
  async (_, { signal, rejectWithValue }) => {
    try {
      const data = await api('GET', '/api/monster-index', { signal, timeout: 60000 }); // the first build can take a while
      return Object.fromEntries(data.items.map((m) => [m.index, { type: m.type, size: m.size }]));
    } catch (error) {
      return rejectWithValue(toErrorPayload(error));
    }
  },
  { condition: (_, { getState }) => !['loading', 'succeeded'].includes(getState().monsterIndex.status) },
);

const monsterIndexSlice = createSlice({
  name: 'monsterIndex',
  initialState: { status: 'idle', byIndex: {}, error: null },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadMonsterIndex.pending, (state) => { state.status = 'loading'; state.error = null; })
      .addCase(loadMonsterIndex.fulfilled, (state, action) => { state.status = 'succeeded'; state.byIndex = action.payload; })
      .addCase(loadMonsterIndex.rejected, (state, action) => { state.status = 'failed'; state.error = action.payload ?? { kind: 'unknown', message: action.error.message }; });
  },
});

export default monsterIndexSlice.reducer;
