import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Build de la landing en un solo archivo (fuentes embebidas). Ver scripts/inline-demo.mjs.
export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist-demo', emptyOutDir: true, assetsInlineLimit: 100000000, cssCodeSplit: false, rollupOptions: { input: 'demo.html' } },
});
