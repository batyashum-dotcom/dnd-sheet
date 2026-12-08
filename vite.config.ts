/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Лист персонажа 5e',
        short_name: 'Лист 5e',
        description: 'Интерактивный лист персонажа D&D 5e (2014 и 2024). Работает без сети, данные хранятся на устройстве.',
        lang: 'ru',
        start_url: '.',
        scope: '.',
        theme_color: '#3a2716',
        background_color: '#3a2716',
        display: 'standalone',
        orientation: 'any',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
    coverage: { include: ['src/rules/**'], reporter: ['text'] },
  },
});
