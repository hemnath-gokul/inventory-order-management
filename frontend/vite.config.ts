import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Set by docker-compose.dev.yml. Plays the part of Nginx, so /api works on the same address.
  const { DEV_PROXY_TARGET } = loadEnv(mode, '.', 'DEV_PROXY_');

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: DEV_PROXY_TARGET ? { '/api': { target: DEV_PROXY_TARGET } } : undefined,
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
      css: true,
      // A ceiling for slow machines, not a delay. The slowest form tests need up to 4 seconds on 4 CPUs.
      testTimeout: 15_000,
    },
  };
});
