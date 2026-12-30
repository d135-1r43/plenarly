import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// In dev, open Quarkus on :8090. Quinoa starts this server and proxies to it.
export default defineConfig({
  plugins: [react()],
  server: { port: 5174, strictPort: true },
  // Quinoa builds with NODE_ENV=production, and that React has no tools for tests
  test: { environment: 'happy-dom', env: { NODE_ENV: 'test' } },
});
