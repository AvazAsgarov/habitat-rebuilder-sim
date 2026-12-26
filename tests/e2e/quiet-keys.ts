/** A page that comes by surprise does not listen to the keys of the match at once. */
import type { Page } from '@playwright/test';

/**
 * Waits until the buttons of such a page answer a key. Their second begins with the picture that
 * brings the page to the screen, and a slow machine may need seconds for it.
 */
export async function waitForButtons(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let picture = 0; picture < 4; picture++) await new Promise(requestAnimationFrame);
    await new Promise((done) => setTimeout(done, 1100));
  });
}
