/**
 * A clock that stands still and moves only when the test says so. A slow machine would otherwise
 * let more time pass between two presses than any player does. `page.clock.install()` comes first,
 * before the page opens.
 */
import { expect, type Locator, type Page } from '@playwright/test';

/** From now on the time of the page stands still. The match in the worker waits for it. */
export async function holdClock(page: Page): Promise<void> {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
}

/** Moves the clock from picture to picture until something is there. */
export async function moveUntil(page: Page, wanted: Locator): Promise<void> {
  await expect(async () => {
    if (await wanted.isVisible()) return;
    await page.clock.runFor(20);
    expect(await wanted.isVisible()).toBe(true);
  }).toPass({ intervals: [20], timeout: 30_000 });
}
