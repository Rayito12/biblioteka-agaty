import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSyncPlugin } from './vite-sync-plugin';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), viteSyncPlugin()],
  server: {
    host: true,
    port: 5173,
  },
});
