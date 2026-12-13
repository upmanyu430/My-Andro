import { test, expect } from '@playwright/test'

test('app shell loads', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.goto('/')
  await expect(page).toHaveTitle(/My Andro/i)
  await expect(page.getByRole('navigation')).toBeVisible()

  for (const label of ['Connect', 'Files', 'Mirror', 'Power', 'Drivers']) {
    await expect(page.locator('.nav-item', { hasText: new RegExp(label, 'i') })).toBeVisible()
  }

  await page.locator('.nav-item', { hasText: /Drivers/i }).click()
  await expect(page.getByText(/Driver help/i)).toBeVisible()

  await page.locator('.nav-item', { hasText: /Connect/i }).click()
  await expect(page.getByText(/Connect a phone/i)).toBeVisible()

  expect(errors).toEqual([])
})