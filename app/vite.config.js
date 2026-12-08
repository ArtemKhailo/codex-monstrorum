import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const page = (name) => fileURLToPath(new URL(name, import.meta.url));

// The Lab 2–3 pages keep their names (index.html, bestiary.html) and still work
// when opened as plain files. When the site runs through Vite, these addresses
// are answered by the React versions instead, so every link on the site leads
// to the live pages without changing the old HTML.
const LIVE_PAGES = {
  '/': '/home.html',
  '/index.html': '/home.html',
  '/bestiary.html': '/bestiary-live.html',
};

function livePages() {
  const rewrite = (req, _res, next) => {
    const [path, query] = req.url.split('?');
    if (LIVE_PAGES[path]) req.url = LIVE_PAGES[path] + (query ? `?${query}` : '');
    next();
  };
  return {
    name: 'codex-live-pages',
    configureServer(server) { server.middlewares.use(rewrite); },
    configurePreviewServer(server) { server.middlewares.use(rewrite); },
  };
}

export default defineConfig({
  plugins: [react(), livePages()],
  // The whole Lab 1–3 site (css, images, fonts, js, other pages) is served as-is
  publicDir: '../static',
  appType: 'mpa',
  server: { open: '/' },
  preview: { open: '/' },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        home: page('./home.html'),
        bestiary: page('./bestiary-live.html'),
      },
    },
  },
});
