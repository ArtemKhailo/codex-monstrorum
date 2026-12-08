import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { fetchMonsterList, BROKEN_REQUESTS, toErrorPayload } from '../api/dndApi.js';

const initialFilters = { query: '', crMin: 0, crMax: 30, sort: 'asc', type: '', size: '' };

/**
 * Loads the list of monsters for the current challenge-rating range.
 * `condition` cancels the dispatch while another list request is running,
 * so two list requests can never run at the same time.
 * Pass { broken: 'timeout' | 'not-found' | 'network' } to send a request that fails on purpose.
 */
export const loadCatalog = createAsyncThunk(
  'catalog/load',
  async ({ broken } = {}, { getState, signal, rejectWithValue }) => {
    try {
      if (broken) return await BROKEN_REQUESTS[broken]({ signal });
      const { crMin, crMax } = getState().catalog.filters;
      return await fetchMonsterList({ crMin, crMax }, { signal });
    } catch (error) {
      return rejectWithValue(toErrorPayload(error));
    }
  },
  { condition: (_, { getState }) => getState().catalog.status !== 'loading' },
);

const catalogSlice = createSlice({
  name: 'catalog',
  initialState: {
    filters: initialFilters,
    items: [],          // [{ index, name }] — the whole list for the current CR range
    status: 'idle',     // idle | loading | succeeded | failed
    error: null,        // { kind, message, status }
  },
  reducers: {
    setQuery(state, action) {
      state.filters.query = action.payload;
    },
    setCrRange(state, action) {
      const { crMin, crMax } = action.payload;
      state.filters.crMin = Math.min(crMin, crMax);
      state.filters.crMax = Math.max(crMin, crMax);
    },
    setSort(state, action) {
      state.filters.sort = action.payload;
    },
    // type / size: filtered in the browser with the index from our server ('' = any)
    setTypeFilter(state, action) {
      state.filters.type = action.payload;
    },
    setSizeFilter(state, action) {
      state.filters.size = action.payload;
    },
    resetFilters(state) {
      state.filters = initialFilters;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadCatalog.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(loadCatalog.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.items = action.payload;
      })
      .addCase(loadCatalog.rejected, (state, action) => {
        state.status = 'failed';
        state.items = [];
        state.error = action.payload ?? { kind: 'unknown', message: action.error.message };
      });
  },
});

export const { setQuery, setCrRange, setSort, setTypeFilter, setSizeFilter, resetFilters } = catalogSlice.actions;
export default catalogSlice.reducer;
