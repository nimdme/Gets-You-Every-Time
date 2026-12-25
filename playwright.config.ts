import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  workers: 8,
  use: { baseURL: 'http://localhost:5199', viewport: { width: 1280, height: 720 } },
  webServer: { command: 'pnpm vite --port 5199 --strictPort --bypass-lock', env: { VH_E2E: '1' }, url: 'http://localhost:5199', reuseExistingServer: false },
});
