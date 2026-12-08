import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Lab 5: Vite works inside our own server (server/index.js), which decides what every address shows.
// "vite build" makes two bundles:
//   dist/client — the React Router app (spa.html) for the browser + a copy of the Lab 1–3 site from ../static;
//   dist/server — src/server/render.jsx, the React code the server runs to render pages.
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react()],
  publicDir: '../static',
  appType: 'custom',
  build: {
    outDir: isSsrBuild ? 'dist/server' : 'dist/client',
    emptyOutDir: true,
    copyPublicDir: !isSsrBuild,
    rollupOptions: isSsrBuild
      ? undefined
      : { input: fileURLToPath(new URL('./spa.html', import.meta.url)) },
  },
}));
