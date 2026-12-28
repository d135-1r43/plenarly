import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In dev, open Quarkus on :8090. Quinoa starts this server and proxies to it.
export default defineConfig({
  plugins: [react()],
  server: { port: 5174, strictPort: true },
});
