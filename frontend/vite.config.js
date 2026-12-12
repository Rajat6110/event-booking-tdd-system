import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The browser calls /api on the Vite server, which forwards to FastAPI.
    // Same origin for the browser, so no CORS setup is needed in development.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    css: false,
    include: ['src/**/*.test.{js,jsx}'], // e2e/ is run by Playwright instead
    coverage: {
      include: ['src/**'],
      exclude: ['src/**/*.test.*', 'src/test/**'],
    },
  },
})
