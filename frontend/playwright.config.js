// End-to-end tests: the real FastAPI backend serving the built frontend, on a
// throwaway SQLite file with demo data. Run `npm run build` first, and have
// the backend virtual environment at ../backend/.venv.
import { defineConfig } from '@playwright/test'

const PORT = 8765

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  use: { baseURL: `http://127.0.0.1:${PORT}`, timezoneId: 'Asia/Kolkata', trace: 'off' },
  webServer: {
    command: `sh -c "rm -f e2e.db && .venv/bin/python -m scripts.seed_demo && .venv/bin/uvicorn app.main:app --port ${PORT}"`,
    cwd: '../backend',
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: 'sqlite:///./e2e.db',
      JWT_SECRET_KEY: 'e2e-secret-key-that-is-at-least-32-bytes-long',
      FRONTEND_DIST: '../frontend/dist',
      ADMIN_EMAIL: 'admin@e2e.test.in',
      ADMIN_PASSWORD: 'admin-pass-123',
    },
  },
})
