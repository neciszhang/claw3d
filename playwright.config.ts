import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  use: {
    channel: process.env.PW_CHANNEL,
    baseURL: 'http://localhost:4517',
    launchOptions: {
      // Software WebGL so the suite runs on headless CI machines too
      args: process.env.PW_NATIVE_GPU ? [] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    },
  },
  webServer: {
    command: 'npm run dev -- --port 4517',
    url: 'http://localhost:4517',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
