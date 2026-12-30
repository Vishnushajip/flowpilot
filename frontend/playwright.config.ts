import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 120000,
  expect: { timeout: 20000 },
  use: { baseURL: 'http://localhost:' + (Number(process.env.QA_PORT) || 3000), trace: 'off' },
})
