import { expect, test } from './problems';

for (const title of ['Precision placement', 'Ramp run']) {
  test(`${title} starts, runs, and ends with a result`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('group', { name: 'Mode' }).getByText(title).click();
    await page.getByRole('button', { name: 'Start' }).click();
    const clock = page.getByRole('timer');
    await expect(clock).toBeVisible({ timeout: 30_000 });
    const full = await clock.textContent();
    await expect(clock).not.toHaveText(full!, { timeout: 30_000 });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^end/i }).click();
    await expect(page.getByLabel('Result', { exact: true })).toBeVisible({ timeout: 20_000 });
  });
}
