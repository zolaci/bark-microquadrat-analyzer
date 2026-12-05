import { defineConfig } from 'vite';

// Base path for GitHub Pages deployment.
// Defaults to './' (relative paths) so the built dist/ works on any subpath
// such as https://<user>.github.io/<repo>/ as well as root '/'.
// Override with VITE_BASE_PATH=/<repo>/ if an absolute base path is needed.
const BASE_PATH = process.env.VITE_BASE_PATH || './';

export default defineConfig({
  base: BASE_PATH,

  worker: {
    format: 'es',
  },

  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      input: {
        main: 'index.html',
      },
    },
  },

  server: {
    port: 5173,
    open: false,
  },

  // Ensure large images are not inlined as base64
  assetsInclude: ['**/*.png', '**/*.jpg', '**/*.jpeg', '**/*.tif', '**/*.tiff'],
});
