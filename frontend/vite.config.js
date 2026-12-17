import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const certPath = path.resolve(__dirname, '../backend/certs/server.crt');
const keyPath = path.resolve(__dirname, '../backend/certs/server.key');
const hasCerts = fs.existsSync(certPath) && fs.existsSync(keyPath);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    https: hasCerts
      ? {
          cert: fs.readFileSync(certPath),
          key: fs.readFileSync(keyPath),
        }
      : false,
    proxy: {
      '/api': {
        target: hasCerts ? 'https://localhost:3443' : 'http://localhost:3000',
        changeOrigin: true,
        secure: false,
      },
      '/ws': {
        target: hasCerts ? 'wss://localhost:3443' : 'ws://localhost:3000',
        ws: true,
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
