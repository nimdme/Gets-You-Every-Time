import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // separate cache for the browser tests, so they can run next to pnpm dev
  cacheDir: process.env.VH_E2E ? 'node_modules/.vite-e2e' : 'node_modules/.vite',
  build: { chunkSizeWarningLimit: 1600, rollupOptions: { input: ['index.html', 'about/index.html'] } },
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 60_000 },
});
