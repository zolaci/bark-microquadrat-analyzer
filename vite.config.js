import { defineConfig } from 'vite';

// Base path for GitHub Pages deployment.
// Set to '/<repository-name>/' when deploying to GitHub Pages.
// Set to '/' for local development or a custom domain.
const BASE_PATH = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  base: BASE_PATH,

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
