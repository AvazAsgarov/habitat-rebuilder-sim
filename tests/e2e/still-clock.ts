/**
 * A clock that stands still and moves only when the test says so. A slow machine would otherwise
 * let more time pass between two presses than any player does. `page.clock.install()` comes first,
 * before the page opens.
 */
import { expect, type Locator, type Page } from '@playwright/test';

/** From now on the time of the page stands still. The match in the worker waits for it. */
export async function holdClock(page: Page): Promise<void> {
  // The clock can only stop at a moment that is still to come. How far away that has to be depends
  // on how long the machine needs to ask for it.
  for (let ahead = 1000; ; ahead *= 4) {
    try {
      return await page.clock.pauseAt((await page.evaluate(() => Date.now())) + ahead);
    } catch (error) {
      if (!String(error).includes('to the past') || ahead > 60_000) throw error;
    }
  }
}

/** So long the still clock waits between two pictures. */
const PICTURE_MS = 16;

/**
 * Moves the clock from picture to picture until something is there. Never by more than one picture:
 * the page counts from the first one after its appearance, and that one belongs to the test.
 */
export async function moveUntil(page: Page, wanted: Locator): Promise<void> {
  await expect(async () => {
    if (await wanted.isVisible()) return;
    await page.clock.runFor(PICTURE_MS);
    expect(await wanted.isVisible()).toBe(true);
  }).toPass({ intervals: [20], timeout: 30_000 });
}
