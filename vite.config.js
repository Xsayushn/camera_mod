import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true,
    port: 3000,
    open: true
  },
  build: {
    target: 'esnext'
  }
});
