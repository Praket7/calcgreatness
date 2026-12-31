import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  fullyParallel: true,
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  use: {
    ...devices['Desktop Chrome'],
    headless: true,
    launchOptions: { executablePath: process.env.PW_BIN },
    baseURL: 'http://127.0.0.1:5173',
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI,
  },
})
