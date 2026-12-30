import { test, expect } from '@playwright/test'
test('landing page, keyboard focus, phone width and offline recovery', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Website health/i })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Start for free' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sample report' })).toHaveCount(0)
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390)
  await context.setOffline(true)
  await expect(page.getByText('You’re offline')).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText('You’re offline')).toBeHidden()
})
test('account, optimistic rollback, billing, permissions and logout', async ({ page, context }) => {
  const email = 'pw-' + Date.now() + '@example.org',
    password = crypto.randomUUID()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/signup')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Create account').click()
  await expect(page.getByText('Enter your name')).toBeVisible()
  await page.getByLabel('Full name').fill('QA Journey')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await button('Create account').click()
  await expect(page.getByRole('heading', { name: 'Add your first website' })).toBeVisible()
  expect(
    (await context.cookies()).filter((c) => c.httpOnly && c.value.split('.').length === 5),
  ).toHaveLength(2)
  await page.route(
    '**/api/sites',
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 900))
      await route.fulfill({ status: 422, json: { message: 'Website unavailable' } })
    },
    { times: 1 },
  )
  await button('Add website').click()
  await page.getByLabel('Website URL').fill('https://github.com/')
  await page.getByRole('dialog').getByRole('button', { name: 'Add website' }).click()
  await expect(page.getByText('Checking URL')).toBeVisible()
  await expect(page.getByText('Website unavailable')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Add your first website' })).toBeVisible()
  await page.getByRole('link', { name: 'Billing' }).click()
  const billingAvailable = await page
    .getByText('Checkout is currently unavailable.')
    .isHidden()
    .catch(() => true)
  if (billingAvailable) {
    await expect(page.getByText('No payments yet')).toBeVisible()
    await button('Switch to Pro').click()
    await button('Back').click()
  } else {
    await expect(button('Switch to Pro')).toBeDisabled()
  }
  await page.getByRole('link', { name: 'Account', exact: true }).click()
  await expect(page.getByText('This device')).toBeVisible()
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to workspace' }).click()
  await page.getByRole('button', { name: 'Open account menu' }).click()
  await page.getByRole('dialog', { name: 'Account details' }).getByRole('button', { name: 'Log out', exact: true }).click()
  await page.getByRole('dialog', { name: 'Log out of FlowPilot?' }).getByRole('button', { name: 'Log out', exact: true }).click()
  await page.getByLabel('Email or username').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await button('Sign in').click()
  await expect(page.getByRole('heading', { name: 'Add your first website' })).toBeVisible()
  await page.getByRole('link', { name: 'Account', exact: true }).click()
  await button('Sign out everywhere').click()
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  expect(errors).toEqual([])
})
test('live creation, scheduled run, report, search, toggle and removal', async ({ page }) => {
  test.skip(!process.env.LIVE_AUDITS, 'Requires public internet and running worker')
  test.setTimeout(210000)
  await page.goto('/signup')
  await page.getByLabel('Full name').fill('QA Live')
  await page.getByLabel('Email address').fill('live-' + Date.now() + '@example.org')
  await page.getByLabel('Password', { exact: true }).fill(crypto.randomUUID())
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('button', { name: 'Add website' }).click()
  await page.getByLabel('Website URL').fill('https://github.com/')
  await page.getByRole('dialog').getByRole('button', { name: 'Add website' }).click()
  await page.getByRole('link', { name: 'github.com/' }).click({ timeout: 40000 })
  await expect(page.getByRole('heading', { name: 'Pages checked' })).toBeVisible({ timeout: 120000 })
  await page.getByRole('link', { name: 'Websites' }).first().click()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390)
  await page.getByLabel('Search websites').fill('absent')
  await expect(page.getByText('No results found')).toBeVisible()
  await page.getByLabel('Clear search').click()
  await page.getByRole('switch').click()
  await expect(page.getByText('Paused', { exact: true })).toBeVisible()
  await page.getByLabel('Edit website').click()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.getByLabel('Delete website').click()
  const deletion = page.waitForResponse(
    (response) => response.request().method() === 'DELETE' && response.url().includes('/api/sites/'),
  )
  await page.getByRole('dialog').getByRole('button', { name: 'Delete website' }).click()
  expect((await deletion).status()).toBe(200)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Add your first website' })).toBeVisible()
})
