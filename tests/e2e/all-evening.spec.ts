/**
 * Somebody plays all evening in one tab. Whatever belongs to a match, a replay or a page of the menu
 * has to go with it. This test counts things and measures no time, so a slow machine counts the same.
 * Nobody looks at the pictures, so nothing is drawn: without a graphics card that took three minutes.
 */
import type { Page } from '@playwright/test';
import { robotBuilder } from '../../src/render/robots';
import { ROBOTS } from '../../src/robots';
import type { RobotDefinition } from '../../src/robots/types';
import { makeUpMatches, openLab } from './made-up-lab';
import { clock, FIRST_PICTURE, pauseMenu, playMode, replayPage, resultPage } from './pages';
import { expect, test } from './problems';
import { visitWith } from './visit';

declare global {
  interface Window {
    /** What the graphics card holds for the page: one number for each kind of thing. */
    onCard: Record<string, number>;
    /** The shapes that it was asked to draw, each told by the number of its corners. */
    drawn: Set<number>;
  }
}

/** The corners of a robot's frame. No other shape has as many. */
const frameOf = (robot: RobotDefinition): number =>
  robotBuilder(robot.id)(robot, 'blue').parts.frame!().getIndex()!.count;
const [OWN, OTHER] = [frameOf(ROBOTS[0]!), frameOf(ROBOTS[1]!)];

/** Notes down everything that the page makes on the graphics card and gives back, and draws nothing. */
async function watchCard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.onCard = {};
    window.drawn = new Set();
    const card = WebGL2RenderingContext.prototype as unknown as Record<
      string,
      (this: unknown, thing?: object) => object | undefined
    >;
    for (const shape of ['Arrays', 'Elements']) {
      card[`draw${shape}`] = card[`draw${shape}Instanced`] = () => undefined;
    }
    WebGL2RenderingContext.prototype.drawElements = (_, corners) => void window.drawn.add(corners);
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

async function start(page: Page, what: 'Play' | 'Train', mode: string): Promise<void> {
  await page.getByRole('group', { name: 'What to do' }).getByText(what).click();
  await playMode(page, mode);
}

async function pause(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(pauseMenu(page)).toBeVisible();
}

/** Every worker of the lab has a physics engine of its own, and three of them stay for watching. */
async function visitLab(page: Page): Promise<void> {
  const workers = (): number =>
    page.workers().filter((worker) => worker.url().includes('/lab-worker')).length;
  await openLab(page);
  await press(page, /^(Compare|More matches)$/);
  await expect(page.getByRole('button', { name: /^Watch tree by tree/ })).toBeVisible();
  expect(workers()).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect.poll(workers).toBe(0);
}

/**
 * The menu builds a robot only when nobody asks for the next one at once. Whoever is too quick here
 * sees this robot for the first time in a later round, and the page holds more than before.
 */
async function turnTo(page: Page, button: string, frame: number): Promise<void> {
  await page.evaluate(() => window.drawn.clear());
  await press(page, button);
  const isDrawn = () => page.evaluate((corners) => window.drawn.has(corners), frame);
  await expect.poll(isDrawn, FIRST_PICTURE).toBe(true);
}

/** A match, its replay and its result, a drill twice, the lab and another robot: an evening, only shorter. */
async function round(page: Page): Promise<void> {
  await start(page, 'Play', 'Full match');
  // Before the clock runs there is nothing to see again.
  await expect(clock(page)).toHaveText(/^2:/, FIRST_PICTURE);
  await pause(page);
  await page.keyboard.press('KeyV');
  await expect(replayPage(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await press(page, /^End/);
  await expect(resultPage(page)).toBeVisible(FIRST_PICTURE);
  await press(page, 'Home');

  await start(page, 'Train', 'Precision');
  await pause(page);
  await press(page, /^Again/);
  await expect(pauseMenu(page)).toBeHidden();
  await pause(page);
  await press(page, /^Leave/);
  await visitLab(page);
  await turnTo(page, 'Next robot', OTHER);
  await turnTo(page, 'Previous robot', OWN);
}

test('round after round the page holds no more than before', async ({ page }) => {
  // It takes almost three minutes on GitHub, and some machines there are half as fast.
  test.slow();
  await watchCard(page);
  await makeUpMatches(page);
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
