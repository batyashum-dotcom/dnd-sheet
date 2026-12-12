import { defineConfig, devices } from '@playwright/test';

/**
 * Сквозные тесты (e2e/): собранное приложение в Chromium, русский интерфейс.
 * Запуск: npm run e2e (сам собирает и поднимает vite preview на 4173).
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'ru-RU',
    // Сервис-воркер PWA не нужен в тестах: каждый тест — чистый профиль.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
