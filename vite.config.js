import 'dotenv/config';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiPort = process.env.PORT || 4000;

export default defineConfig({
  root: 'client',
  envDir: '..',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: true,
    proxy: {
      '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false },
      '/.netlify/functions/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false },
      '/products.json': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false }
    }
  }
});
