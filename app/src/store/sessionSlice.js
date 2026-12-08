import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { api } from '../api/siteApi.js';

// The server puts the current user into the page (<script type="application/json" id="session-data">),
// so the header knows who is logged in right away, without waiting for GET /api/session.
function userFromPage() {
  try {
    return JSON.parse(document.getElementById('session-data')?.textContent ?? 'null')?.user ?? null;
  } catch {
    return null;
  }
}

export const logOut = createAsyncThunk('session/logOut', async () => {
  await api('DELETE', '/api/session');
});

const sessionSlice = createSlice({
  name: 'session',
  initialState: { user: userFromPage() },
  reducers: {
    setUser(state, action) {
      state.user = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(logOut.fulfilled, (state) => {
      state.user = null;
    });
  },
});

export const { setUser } = sessionSlice.actions;
export default sessionSlice.reducer;
