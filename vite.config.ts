import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // The browser tests use their own cache, so they can run beside `pnpm dev`.
  cacheDir: process.env.VH_E2E ? 'node_modules/.vite-e2e' : 'node_modules/.vite',
  build: { chunkSizeWarningLimit: 1600, rollupOptions: { input: ['index.html', 'about/index.html'] } },
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 60_000 },
});
