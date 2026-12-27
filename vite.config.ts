import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base keeps assets and snapshot.json working on both localhost and GitHub Pages subpaths.
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
  },
});
