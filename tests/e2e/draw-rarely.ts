/**
 * For tests that read the menus and never play. The home page draws its field without a break, and
 * without a graphics card one big picture takes about a second. Every step of such a test waited for
 * pictures that it does not look at.
 */
import type { Page } from '@playwright/test';

const PAUSE_MS = 5000;

/** After the first picture the next one comes only after a pause. Call it before the page opens. */
export async function drawRarely(page: Page): Promise<void> {
  await page.addInitScript((pause) => {
    const askFor = window.requestAnimationFrame.bind(window);
    let isFirst = true;
    window.requestAnimationFrame = (draw) => {
      if (!isFirst) return window.setTimeout(() => askFor(draw), pause);
      isFirst = false;
      return askFor(draw);
    };
  }, PAUSE_MS);
}
