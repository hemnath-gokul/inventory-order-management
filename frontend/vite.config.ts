import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: true,
    // A ceiling for slow machines, not a delay. The slowest form tests need up to 4 seconds on 4 CPUs.
    testTimeout: 15_000,
  },
});
