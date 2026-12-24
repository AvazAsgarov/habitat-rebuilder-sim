import { expect, test } from './problems';

for (const title of ['Precision', 'Ramp run', 'Nursery rush']) {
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
    const result = page.getByLabel('Result', { exact: true });
    await expect(result).toBeVisible({ timeout: 20_000 });
    await expect(result.getByRole('img', { name: '0 of 3 stars' })).toBeVisible();
    await expect(result.getByText('Next star')).toBeVisible();
    await expect(result.getByText('points')).toHaveCount(0);
  });
}
