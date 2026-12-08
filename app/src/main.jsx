import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter, Routes, Route } from 'react-router';
import { store } from './store/store.js';
import SiteLayout from './components/SiteLayout.jsx';
import BestiaryPage from './pages/BestiaryPage.jsx';
import WorkshopPage from './pages/WorkshopPage.jsx';
import HomebrewPage from './pages/HomebrewPage.jsx';
import HomebrewEditPage from './pages/HomebrewEditPage.jsx';
import { CharactersPage, CharacterNewPage, CharacterSheetPage, CharacterEditPage, SharedCharacterPage } from './pages/CharacterPages.jsx';
import GuidePage from './pages/GuidePage.jsx';
import AboutPage from './pages/AboutPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import AdminLayout, { AdminOverview, AdminModeration, AdminUsers, AdminComments } from './pages/AdminPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import './app.css';

// Lab 6: routing with React Router. The browser address decides which page component is shown;
// moving between these pages does not reload the page (History API), Back/Forward work.
// The server sends the same HTML shell for all these addresses (server/routes.js → SPA_PREFIXES).
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <Routes>
          <Route element={<SiteLayout />}>
            <Route path="/bestiary" element={<BestiaryPage />} />

            <Route path="/workshop" element={<WorkshopPage />} />
            <Route path="/workshop/:id" element={<HomebrewPage />} />
            <Route path="/workshop/:id/edit" element={<HomebrewEditPage />} />

            <Route path="/characters" element={<CharactersPage />} />
            <Route path="/characters/new" element={<CharacterNewPage />} />
            <Route path="/characters/shared/:token" element={<SharedCharacterPage />} />
            <Route path="/characters/:id" element={<CharacterSheetPage />} />
            <Route path="/characters/:id/edit" element={<CharacterEditPage />} />

            <Route path="/guide" element={<GuidePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/profile" element={<ProfilePage />} />

            {/* nested routes: the admin panel keeps its tabs, the tab content goes into <Outlet /> */}
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminOverview />} />
              <Route path="moderation" element={<AdminModeration />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="comments" element={<AdminComments />} />
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </Provider>
  </StrictMode>,
);
