/** The menus without the field: it comes when the test says so, or never. */
import type { Page } from '@playwright/test';

/** The file with the 3D view. Its name comes from the folder. */
export const VIEW = '**/assets/render-*.js';

/** Keeps it away from the page until the answer is called. */
export async function holdView(page: Page): Promise<() => void> {
  let bring = (): void => {};
  const wanted = new Promise<void>((go) => (bring = go));
  await page.route(VIEW, async (route) => {
    await wanted;
    await route.continue();
  });
  return bring;
}
