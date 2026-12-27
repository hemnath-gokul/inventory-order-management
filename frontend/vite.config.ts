import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Plays the part of Vercel or Nginx, so /api works on the same address. docker-compose.dev.yml sets another one.
  const { DEV_PROXY_TARGET = 'http://localhost:8080' } = loadEnv(mode, '.', 'DEV_PROXY_');

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': { target: DEV_PROXY_TARGET } },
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
