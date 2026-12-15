import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test-browser',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:3101',
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.BROWSER_EXECUTABLE || undefined }
  },
  webServer: {
    command: 'node scripts/browser-server.mjs',
    url: 'http://127.0.0.1:3101/api/health',
    timeout: 30000
  }
});

