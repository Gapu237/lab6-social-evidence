import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  ...(process.env.CI ? { webServer: {
    command: 'node ../node_modules/vite/bin/vite.js preview --configLoader runner --host 0.0.0.0 --port 5173',
    url: 'http://localhost:5173',
    reuseExistingServer: false,
    timeout: 30_000,
  } } : {}),
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure', launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}, ...devices['Desktop Chrome'] },
});
