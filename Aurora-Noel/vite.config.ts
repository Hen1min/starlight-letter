import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: {
    target: ['es2020', 'safari15', 'chrome96', 'firefox102', 'edge96'],
    rollupOptions: {
      input: ['index.html', 'licenses/credits.html'],
      output: {
        manualChunks(id) {
          if (id.includes('/three/build/three.core.js')) return 'three-core';
          if (id.includes('/three/build/three.module.js')) return 'three-renderer';
        },
      },
    },
  },
});
