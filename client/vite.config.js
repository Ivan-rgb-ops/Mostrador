import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const target = `http://localhost:${process.env.API_PORT || 4000}`;
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': target, '/widget.js': target } },
});
