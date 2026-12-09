import { test, expect } from '@playwright/test';

// Seed for the Playwright Test Agents (playwright.agents.config.ts): the page every planned or generated test
// starts from. Signed in through the minted storage state in that config.
test('seed: Clubhouse home', async ({ page }) => {
  await page.goto('/golf/dashboard');
  await expect(page.getByRole('main')).toBeVisible();
});
