import type { Page } from '@playwright/test';

/**
 * One press of the Tab key. On a Mac, Safari stops only at fields to write in, unless Option is
 * held as well.
 */
export function pressTab(page: Page): Promise<void> {
  const isSafari = page.context().browser()!.browserType().name() === 'webkit';
  return page.keyboard.press(isSafari && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
}

/** Walks on with the Tab key, as someone without a mouse does. */
export async function tabTo(page: Page, name: string | RegExp): Promise<void> {
  const button = page.getByRole('button', { name, exact: true });
  for (let i = 0; i < 14; i++) {
    if (await button.evaluate((element) => element === document.activeElement)) return;
    await pressTab(page);
  }
  throw new Error(`The Tab key does not reach "${name}"`);
}
