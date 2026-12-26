import type { Page } from '@playwright/test';
import { expect, test } from './problems';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

const need = (page: Page) => page.getByText('You need a laptop with a keyboard.');
const copy = (page: Page) => page.getByRole('button', { name: 'Copy the link' });

test('a phone says what the game needs, and gives the link away', async ({ page, baseURL }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await page.addInitScript(() => {
    const writeText = async (text: string): Promise<void> => {
      document.documentElement.dataset.copied = text;
    };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText } });
  });
  await page.goto('/?from=a-chat');
  await expect(need(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0);
  await copy(page).tap();
  await expect(page.getByRole('status')).toHaveText('Copied. Send it to your laptop.');
  await expect(page.locator('html')).toHaveAttribute('data-copied', `${baseURL}/`);
  // Somebody pays for these bytes on the way.
  expect(asked.filter((url) => /\.(mp4|wasm)|worker/.test(url))).toEqual([]);
});

test('without the right to copy, the address is marked', async ({ page }) => {
  await page.addInitScript(() => {
    const writeText = (): Promise<void> => Promise.reject(new Error('not allowed'));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText } });
  });
  await page.goto('/');
  await copy(page).tap();
  await expect(page.getByRole('status')).toHaveText('Hold the address to copy it.');
  expect(await page.evaluate(() => String(getSelection()))).toContain(new URL(page.url()).host);
});

for (const [width, height] of [
  [390, 844],
  [360, 560],
  [844, 390],
  [820, 1180],
] as const) {
  test(`at ${width} x ${height} film, sentence and button are in view`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    for (const part of [page.getByLabel('Trailer'), need(page), copy(page)]) {
      await expect(part).toBeInViewport({ ratio: 1 });
    }
  });
}

test('whoever has a keyboard all the same plays', async ({ page }) => {
  await page.goto('/');
  await expect(need(page)).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await expect(need(page)).toHaveCount(0);
});
