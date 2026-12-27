/**
 * Somebody plays all evening in one tab. Whatever belongs to a match, a replay or a page of the menu
 * has to go with it. This test counts things and measures no time, so a slow machine counts the same.
 * Nobody looks at the pictures, so nothing is drawn: without a graphics card that took three minutes.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './problems';
import { visitWith } from './visit';

declare global {
  interface Window {
    /** What the graphics card holds for the page: one number for each kind of thing. */
    onCard: Record<string, number>;
  }
}

/** Notes down everything that the page makes on the graphics card and gives back, and draws nothing. */
async function watchCard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.onCard = {};
    const card = WebGL2RenderingContext.prototype as unknown as Record<
      string,
      (this: unknown, thing?: object) => object | undefined
    >;
    for (const shape of ['Arrays', 'Elements']) {
      card[`draw${shape}`] = card[`draw${shape}Instanced`] = () => undefined;
    }
    for (const kind of ['Buffer', 'Texture', 'Framebuffer', 'Program', 'VertexArray']) {
      const [make, remove] = [card[`create${kind}`]!, card[`delete${kind}`]!];
      window.onCard[kind] = 0;
      card[`create${kind}`] = function () {
        window.onCard[kind]! += 1;
        return make.call(this);
      };
      card[`delete${kind}`] = function (thing) {
        if (thing) window.onCard[kind]! -= 1;
        return remove.call(this, thing);
      };
    }
  });
}

/** What the page holds after the browser has cleaned up. */
async function count(page: Page) {
  const browser = await page.context().newCDPSession(page);
  await browser.send('Performance.enable');
  await browser.send('HeapProfiler.collectGarbage');
  const { metrics } = await browser.send('Performance.getMetrics');
  await browser.detach();
  const metric = (wanted: string): number => metrics.find(({ name }) => name === wanted)!.value;
  return {
    onCard: await page.evaluate(() => ({ ...window.onCard })),
    elements: metric('Nodes'),
    listeners: metric('JSEventListeners'),
    megabytes: metric('JSHeapUsedSize') / 1e6,
  };
}

const press = (page: Page, name: string | RegExp): Promise<void> =>
  page.getByRole('button', { name, exact: true }).click();
const paused = (page: Page) => page.getByRole('dialog', { name: 'Paused' });

async function start(page: Page, what: 'Play' | 'Train', mode: string): Promise<void> {
  await page.getByRole('group', { name: 'What to do' }).getByText(what).click();
  await page.getByRole('group', { name: 'Mode' }).getByText(mode).click();
  await press(page, 'Start');
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
}

async function pause(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(paused(page)).toBeVisible();
}

/** A match, its replay and its result, a drill twice and another robot: an evening, only shorter. */
async function round(page: Page): Promise<void> {
  await start(page, 'Play', 'Full match');
  // Before the clock runs there is nothing to see again.
  await expect(page.getByRole('timer')).toHaveText(/^2:/, { timeout: 30_000 });
  await pause(page);
  await page.keyboard.press('KeyV');
  await expect(page.getByRole('dialog', { name: 'Replay' })).toBeVisible();
  await page.keyboard.press('Escape');
  await press(page, /^End/);
  await expect(page.getByLabel('Result', { exact: true })).toBeVisible({ timeout: 30_000 });
  await press(page, 'Home');

  await start(page, 'Train', 'Precision');
  await pause(page);
  await press(page, /^Again/);
  await expect(paused(page)).toBeHidden();
  await pause(page);
  await press(page, /^Leave/);
  await press(page, 'Next robot');
  await press(page, 'Previous robot');
}

test('round after round the page holds no more than before', async ({ page }) => {
  await watchCard(page);
  await visitWith(page, { settings: { quality: 'fast', volume: 0 } });
  // Much is made once and kept: robots that were drawn, programs, words of the menus.
  await round(page);
  const early = await count(page);
  for (let i = 0; i < 3; i++) await round(page);
  const late = await count(page);

  expect(late.onCard).toEqual(early.onCard);
  expect(late.listeners).toBeLessThanOrEqual(early.listeners);
  // The list of results grows by a few words.
  expect(late.elements - early.elements).toBeLessThan(60);
  expect(late.megabytes - early.megabytes).toBeLessThan(3);
});
