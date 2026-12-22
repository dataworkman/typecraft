import { expect, test } from '@playwright/test';

async function completeFlightCheck(page) {
  await expect(page.locator('#test')).toBeVisible();
  for (let i = 0; i < 7; i++) {
    const letter = (await page.locator('#test-letter').textContent()).trim();
    await page.keyboard.press(letter);
    await page.waitForTimeout(500);
  }
}

test('home, flight check, typing, pause, resume, and restart', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'START FLIGHT' })).toBeVisible();
  await page.getByRole('button', { name: 'START FLIGHT' }).click();
  await completeFlightCheck(page);
  await expect(page.locator('#game')).toBeVisible();
  await expect(page.locator('#next-key-cap')).toHaveText(/^[UDFBLRS]$/);

  const cue = (await page.locator('#next-key-cap').textContent()).trim();
  await page.keyboard.press(cue);
  await expect(page.locator('#score-readout')).not.toHaveText('0000');

  await page.keyboard.press('p');
  await expect(page.getByRole('dialog', { name: 'Paused over the clouds.' })).toBeVisible();
  await page.getByRole('button', { name: 'RESUME' }).click();
  await expect(page.locator('#pause-overlay')).toBeHidden();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'RESTART FLIGHT' }).click();
  await expect(page.locator('#stage-progress')).toHaveText('01 / 38');
  await expect(page.locator('#score-readout')).toHaveText('0000');

  expect(errors).toEqual([]);
});

test('mobile layout keeps the start flow usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'START FLIGHT' })).toBeVisible();
  await page.getByRole('button', { name: 'START FLIGHT' }).click();
  await expect(page.locator('#test-letter')).toBeVisible();
});
