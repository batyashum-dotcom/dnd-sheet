/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Лист персонажа 5e',
        short_name: 'Лист 5e',
        lang: 'ru',
        theme_color: '#5b3a1e',
        background_color: '#f4e9d4',
        display: 'standalone',
        icons: [],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
    coverage: { include: ['src/rules/**'], reporter: ['text'] },
  },
});
