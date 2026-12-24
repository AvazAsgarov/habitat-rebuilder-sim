import type { Locator, Page } from '@playwright/test';
import { tabTo } from './keyboard';
import { expect, test } from './problems';
import { visitWith } from './visit';

const display = (page: Page): Locator => page.getByLabel('Match display');
const replay = (page: Page): Locator => page.getByRole('dialog', { name: 'Replay' });
const pause = (page: Page): Locator => page.getByRole('dialog', { name: 'Paused' });
const result = (page: Page): Locator => page.getByLabel('Result', { exact: true });
const time = (page: Page): Locator => page.getByRole('slider', { name: 'Time' });

/** Drives a little and calls for a rescue: a mistake that costs 50 points. */
async function playWithMistake(page: Page, modeId: string): Promise<void> {
  await visitWith(page, { settings: { modeId, quality: 'fast' } });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(display(page)).toBeVisible({ timeout: 30_000 });
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(modeId === 'free-practice' ? 2500 : 5500);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyT');
  await expect(page.getByRole('log', { name: 'Lost points' })).toContainText('Robot rescued');
}

test('one key shows the last mistake again and stops where it counted', async ({ page }) => {
  await playWithMistake(page, 'solo-match');
  await page.keyboard.press('KeyV');
  const room = replay(page);
  await expect(room).toBeVisible();
  await expect(room.getByRole('status')).toContainText(/50.*Robot rescued/s);
  await expect(room.getByText('Play', { exact: true })).toBeVisible({ timeout: 10_000 });
  const stopped = Number(await time(page).inputValue());

  // Single pictures, by key and by button.
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => Number(await time(page).inputValue())).toBeLessThan(stopped);
  await room.getByRole('button', { name: 'One picture on' }).click();
  await expect.poll(async () => Number(await time(page).inputValue())).toBeCloseTo(stopped, 2);

  // An eighth of the speed: two seconds of waiting are a quarter of a second in the match.
  await page.keyboard.press('Digit8');
  await expect(room.getByRole('button', { name: /eighth/i })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await room.getByRole('button', { name: 'Watch it again' }).click();
  await expect(room.getByText('Stop', { exact: true })).toBeVisible();
  await expect(room.getByText('Play', { exact: true })).toBeVisible({ timeout: 10_000 });
  expect(Number(await time(page).inputValue())).toBeCloseTo(stopped, 2);

  // It closes to the pause, and the match goes on where it was.
  await page.keyboard.press('Escape');
  await expect(room).toBeHidden();
  await expect(pause(page)).toBeVisible();
  await expect(pause(page).getByText(/^Penalties/)).toContainText('50');
  await page.keyboard.press('Escape');
  await expect(pause(page)).toBeHidden();
  await expect(display(page)).toBeVisible();
});

test('the result opens the replay as well, also with the keyboard alone', async ({ page }) => {
  await playWithMistake(page, 'free-practice');
  await page.keyboard.press('Escape');
  await pause(page).getByRole('button', { name: /^End/ }).click();
  await expect(result(page)).toBeVisible({ timeout: 20_000 });
  const button = result(page).getByRole('button', { name: /Replay/ });
  await tabTo(page, 'Replay V');
  // Right after the result a held key may still be down, so Enter waits.
  await page.waitForTimeout(1500);
  await page.keyboard.press('Enter');
  await expect(replay(page)).toBeVisible();
  await expect(replay(page).getByRole('button', { name: /Robot rescued/ })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await tabTo(page, 'Close the replay');
  await page.keyboard.press('Enter');
  await expect(result(page)).toBeVisible();
  await expect(button).toBeFocused();
});

test('five seconds back undoes a mistake, and the result says so', async ({ page }) => {
  await playWithMistake(page, 'free-practice');
  await page.keyboard.press('Backspace');
  await expect(display(page).getByText('1 rewind')).toBeVisible();
  await expect(display(page).getByText(/Get ready/)).toBeVisible();
  await expect(page.getByRole('log', { name: 'Lost points' })).not.toContainText('Robot rescued');

  // Long enough not to land at the start again, where there is nothing to count.
  await page.waitForTimeout(8000);
  await page.keyboard.press('Escape');
  await pause(page)
    .getByRole('button', { name: /^5 seconds back/ })
    .click();
  await expect(pause(page)).toBeVisible();
  await pause(page).getByRole('button', { name: /^End/ }).click();
  await expect(result(page)).toBeVisible({ timeout: 20_000 });
  await expect(result(page).getByText(/2 rewinds/)).toBeVisible();
  await expect(result(page).getByText('New best')).toBeHidden();
  await result(page).getByRole('button', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Results' }).click();
  await expect(page.getByRole('row', { name: /with 2 rewinds/ })).toBeVisible();
});

test('against the bot there is a replay, but no way back', async ({ page }) => {
  await visitWith(page, { settings: { modeId: 'bot-match', quality: 'fast' } });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(display(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(6000);
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  await expect(pause(page).getByRole('button', { name: /Replay/ })).toBeEnabled();
  await expect(pause(page).getByRole('button', { name: /seconds back/ })).toBeHidden();
  await pause(page)
    .getByRole('button', { name: /Replay/ })
    .click();
  await expect(replay(page)).toBeVisible();
});

test('in the smallest window every control of the replay is there', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await playWithMistake(page, 'free-practice');
  await page.keyboard.press('KeyV');
  await expect(replay(page)).toBeVisible();
  for (const button of await replay(page).getByRole('button').all()) {
    await expect(button).toBeInViewport({ ratio: 1 });
  }
});
