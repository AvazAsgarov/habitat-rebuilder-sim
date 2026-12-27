/** The places of the game, named as a player finds them, and the ways that many tests take. */
import { expect, type Locator, type Page } from '@playwright/test';

/** Without a graphics card the first picture of a page or of a match takes this long. */
export const FIRST_PICTURE = { timeout: 30_000 } as const;

export const startButton = (page: Page): Locator => page.getByRole('button', { name: 'Start' });
export const display = (page: Page): Locator => page.getByLabel('Match display');
/** What to do now, in the match. */
export const hintLine = (page: Page): Locator => display(page).locator('.message');
export const clock = (page: Page): Locator => page.getByRole('timer');
export const lostPoints = (page: Page): Locator => page.getByRole('log', { name: 'Lost points' });
export const pauseMenu = (page: Page): Locator => page.getByRole('dialog', { name: 'Paused' });
export const replayPage = (page: Page): Locator => page.getByRole('dialog', { name: 'Replay' });
export const resultPage = (page: Page): Locator => page.getByLabel('Result', { exact: true });

export const matchBegins = (page: Page): Promise<void> =>
  expect(display(page)).toBeVisible(FIRST_PICTURE);

/** `start`: the button that leads into the match, if it is not the one on the title screen. */
export async function startMatch(page: Page, start = startButton(page)): Promise<void> {
  await start.click();
  await matchBegins(page);
}

/**
 * On the title screen. The group of this mode has to be open. It clicks on the words, as people do,
 * and only when the menu has slid in.
 */
export const chooseMode = (page: Page, title: string): Promise<void> =>
  page.getByRole('group', { name: 'Mode' }).getByText(title, { exact: true }).click();

export async function playMode(page: Page, title: string): Promise<void> {
  await chooseMode(page, title);
  await startMatch(page);
}

/** Back to the title screen, without a result. */
export async function leaveMatch(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Leave/ }).click();
}

/** On the page with the result all buttons are in view, and none covers these words. */
export async function expectAboveButtons(page: Page, words: Locator): Promise<void> {
  await expect(words).toBeInViewport({ ratio: 1 });
  for (const button of await resultPage(page).getByRole('button').all()) {
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  const text = (await words.boundingBox())!;
  const menu = (await resultPage(page).locator('.menu').boundingBox())!;
  expect(text.y + text.height).toBeLessThanOrEqual(menu.y);
}
