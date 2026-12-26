import type { Locator, Page } from '@playwright/test';
import { tabTo } from './keyboard';
import { expect, test } from './problems';
import { waitForButtons } from './quiet-keys';
import { visitWith } from './visit';

const display = (page: Page): Locator => page.getByLabel('Match display');
const replay = (page: Page): Locator => page.getByRole('dialog', { name: 'Replay' });
const pause = (page: Page): Locator => page.getByRole('dialog', { name: 'Paused' });
const result = (page: Page): Locator => page.getByLabel('Result', { exact: true });
const time = (page: Page): Locator => page.getByRole('slider', { name: 'Time' });

/**
 * Some seconds of play. The clock of the match tells when: on a computer without a graphics card
 * they take much longer than on the wall.
 */
const someSeconds = (page: Page): Promise<void> =>
  expect(page.getByRole('timer')).toHaveText(/2:(5[0-6]|[0-4]\d)/, { timeout: 90_000 });

async function start(page: Page, modeId: string): Promise<void> {
  await visitWith(page, { settings: { modeId, quality: 'fast' } });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(display(page)).toBeVisible({ timeout: 30_000 });
}

/** Drives a little and calls for a rescue: a mistake that costs 50 points. */
async function playWithMistake(page: Page, modeId = 'solo-match'): Promise<void> {
  await start(page, modeId);
  await page.keyboard.down('KeyW');
  await someSeconds(page);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyT');
  await expect(page.getByRole('log', { name: 'Lost points' })).toContainText('Robot rescued');
}

test('one key shows the last mistake again and stops where it counted @everywhere', async ({
  page,
}) => {
  await playWithMistake(page);
  await page.keyboard.press('KeyV');
  const room = replay(page);
  await expect(room).toBeVisible();
  await expect(room.getByRole('status')).toContainText(/50.*Robot rescued/s);
  await expect(room.getByText('Play', { exact: true })).toBeVisible({ timeout: 10_000 });
  const stopped = Number(await time(page).inputValue());
  // The score on top is the one of the picture.
  const board = room.locator('.replay-board');
  await expect(board).toContainText('Score\u221250');

  // Single pictures, by key and by button.
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => Number(await time(page).inputValue())).toBeLessThan(stopped);
  await expect(board).toContainText('Score0');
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

  // It begins close to the spot, with the keys to look around it. The next camera has none.
  const camera = room.getByRole('button', { name: /^Camera: / });
  await expect(camera).toContainText('Close-up');
  await expect(room.locator('.spot-keys')).toBeVisible();
  await page.keyboard.press('KeyC');
  await expect(camera).toContainText('Driver');
  await expect(room.locator('.spot-keys')).toBeHidden();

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
  await playWithMistake(page);
  await page.keyboard.press('Escape');
  await pause(page).getByRole('button', { name: /^End/ }).click();
  await expect(result(page)).toBeVisible({ timeout: 20_000 });
  const button = result(page).getByRole('button', { name: /Replay/ });
  await tabTo(page, 'Replay V');
  // Right after the result a held key may still be down, so Enter waits.
  await waitForButtons(page);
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

test('Tab goes round in the replay, in both directions', async ({ page }) => {
  await playWithMistake(page);
  await page.keyboard.press('KeyV');
  const room = replay(page);
  await expect(room).toBeVisible();
  // Every press waits for a picture, and a slow machine draws few of them. So only the two ends.
  const ends = await room.evaluateHandle((element) => {
    const stops = [
      ...element.querySelectorAll<HTMLElement>('a, button, input, select, [tabindex]'),
    ].filter((stop) => stop.tabIndex >= 0 && !stop.matches(':disabled') && stop.checkVisibility());
    return { first: stops[0]!, last: stops.at(-1)!, count: stops.length };
  });
  expect(await ends.evaluate(({ count }) => count)).toBeGreaterThan(5);
  await ends.evaluate(({ last }) => last.focus());
  await page.keyboard.press('Tab');
  expect(await ends.evaluate(({ first }) => first === document.activeElement)).toBe(true);
  await page.keyboard.press('Shift+Tab');
  expect(await ends.evaluate(({ last }) => last === document.activeElement)).toBe(true);
});

test('five seconds back undoes a mistake, and the result says so @everywhere', async ({ page }) => {
  await playWithMistake(page);
  await page.keyboard.press('Backspace');
  await expect(display(page).getByText('1 rewind', { exact: true })).toBeVisible();
  await expect(display(page).getByText(/Get ready/)).toBeVisible();
  await expect(page.getByRole('log', { name: 'Lost points' })).not.toContainText('Robot rescued');

  await someSeconds(page);
  await page.keyboard.press('Escape');
  const timeLeft = pause(page).getByText(/\d:\d\d left/);
  const before = await timeLeft.innerText();
  await pause(page)
    .getByRole('button', { name: /^5 seconds back/ })
    .click();
  await expect(pause(page)).toBeVisible();
  // The old time stands for a moment longer, and it would pass for the time after going on.
  await expect(timeLeft).not.toHaveText(before);
  // A match that ends at its very start gives no result, so it goes on for a moment.
  await page.keyboard.press('Escape');
  await someSeconds(page);
  await page.keyboard.press('Escape');
  await pause(page).getByRole('button', { name: /^End/ }).click();
  await expect(result(page)).toBeVisible({ timeout: 20_000 });
  await expect(result(page).getByText(/2 rewinds/)).toBeVisible();
  await expect(result(page).getByText('New best')).toBeHidden();
  await result(page).getByRole('button', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Results' }).click();
  await expect(page.getByRole('row', { name: /with 2 rewinds/ })).toBeVisible();
});

test('against the bot there is a replay, but no way back', async ({ page }) => {
  await playWithMistake(page, 'bot-match');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  await expect(pause(page).getByRole('button', { name: /Replay/ })).toBeEnabled();
  await expect(pause(page).getByRole('button', { name: /seconds back/ })).toBeHidden();
  await pause(page)
    .getByRole('button', { name: /Replay/ })
    .click();
  await expect(replay(page)).toBeVisible();
  // Without the title a colour would be all that says whose scene it is.
  await page.setViewportSize({ width: 640, height: 360 });
  const scene = replay(page).getByRole('region', { name: 'What counted' }).getByRole('listitem');
  await expect(scene.first().getByText('You', { exact: true })).toBeVisible();
  await expect(replay(page).getByRole('button', { name: 'Camera: Close-up, next' })).toBeVisible();
});

test('in a small or narrow window every control of the replay is there', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await playWithMistake(page);
  await page.keyboard.press('KeyV');
  await expect(replay(page)).toBeVisible();
  for (const [width, height] of [
    [640, 360],
    [500, 800],
    [360, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const button of await replay(page).getByRole('button').all()) {
      await expect(button).toBeInViewport({ ratio: 1 });
    }
    const card = (await replay(page).locator('.ruling').boundingBox())!;
    const keys = (await replay(page).locator('.spot-keys').boundingBox())!;
    const isBeside = keys.x >= card.x + card.width || keys.y + keys.height <= card.y;
    expect(isBeside, `the keys lie on the card at ${width} x ${height}`).toBe(true);
  }
});
