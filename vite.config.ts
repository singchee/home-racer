import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative paths, so the build runs from any folder
  build: { target: 'es2022', chunkSizeWarningLimit: 6000 }, // Rapier ships its engine inside the JS
});
