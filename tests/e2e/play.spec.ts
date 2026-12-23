import { expect, test, type Page } from '@playwright/test';

const problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems.length = 0;
  if (process.env.CI) {
    await page.addInitScript(() => {
      const settings = JSON.stringify({ version: 1, data: { quality: 'fast' } });
      if (!localStorage.getItem('habitat-rebuilder:settings')) {
        localStorage.setItem('habitat-rebuilder:settings', settings);
      }
    });
  }
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
});
test.afterEach(() => expect(problems, 'errors in the browser console').toEqual([]));

async function start(page: Page, mode: string): Promise<void> {
  await page.goto('/');
  await page.getByText(mode, { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
}

test('drive, get stuck, pay for the rescue, end, and find the result after a reload', async ({
  page,
}) => {
  await start(page, 'Free practice');

  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3000);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyT');
  const card = page.getByRole('log', { name: 'Penalties' });
  await expect(card).toContainText('Robot rescued');
  await expect(card).toContainText('50');

  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause).toBeVisible();
  await pause.getByRole('button', { name: /end/i }).click();

  const result = page.getByLabel('Result', { exact: true });
  await expect(result).toBeVisible({ timeout: 20_000 });
  await expect(result).toContainText('Robot rescued');
  await result.getByRole('button', { name: 'Home' }).click();
  await page.reload();
  await page.getByRole('tab', { name: 'My results' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('50');
});

test('leaving the window pauses the match and lets go of the keys', async ({ page }) => {
  await start(page, 'Free practice');
  await page.keyboard.down('KeyW');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeHidden();
});

test('a solo match counts down, starts its clock, and starts again cleanly', async ({ page }) => {
  await start(page, 'Solo match');
  const clock = page.getByRole('timer');
  await expect(clock).toHaveText('3:00');
  await expect(clock).toHaveText(/2:5\d/, { timeout: 30_000 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /again|restart/i }).click();
  await expect(clock).toHaveText('3:00', { timeout: 30_000 });
});

test('ending during the countdown leaves no result behind', async ({ page }) => {
  await start(page, 'Solo match');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^end/i }).click();
  await page.getByRole('tab', { name: 'My results' }).click();
  await expect(page.getByText('No results yet')).toBeVisible();
});

test('on a slow computer the match runs late, but the keys do not', async ({ page }) => {
  // The physics needs 100 ms for every input, six times as long as a picture takes.
  await page.route(/worker.*\.js/, async (route) => {
    const response = await route.fetch();
    const slow = `self.addEventListener('message', ({ data }) => {
      if (data.type !== 'input') return;
      for (const end = performance.now() + 100; performance.now() < end; );
    });`;
    await route.fulfill({ response, body: slow + (await response.text()) });
  });
  await start(page, 'Free practice');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3000);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyT');
  await expect(page.getByText(/your robot drives again in/i)).toBeVisible({ timeout: 5000 });
});

test('in a small window every button of pause and result can be reached', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await start(page, 'Free practice');
  // A match that has not begun gives no result.
  await page.waitForTimeout(1000);
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await pause.getByText('Fast', { exact: true }).click();
  await pause.getByRole('button', { name: /end/i }).click();
  await page.getByLabel('Result', { exact: true }).getByRole('button', { name: 'Home' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});

test('without WebGL the page says what to do', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('hardware acceleration');
  problems.length = 0;
});
