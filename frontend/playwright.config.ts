import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 120000,
  expect: { timeout: 20000 },
  use: { baseURL: 'http://localhost:3000', trace: 'off' },
})
