import { defineConfig } from '@playwright/test';
import { createServer } from 'node:net';
import { once } from 'node:events';

async function availablePort() {
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise((resolve, reject) => probe.close((error) => (error ? reject(error) : resolve())));
  return String(port);
}

const port = (process.env.REHUB_BROWSER_TEST_PORT ??= await availablePort());
const baseURL = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: 'test-browser',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.BROWSER_EXECUTABLE || undefined }
  },
  webServer: {
    command: 'node scripts/browser-server.mjs',
    url: baseURL + '/api/health',
    env: { BROWSER_PORT: port },
    timeout: 30000
  }
});

