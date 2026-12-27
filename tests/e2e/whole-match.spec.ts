/**
 * One match from the countdown to its last second, at the speed of the clock on the wall. That takes
 * too long for every push, so only the workflow "Play in all browsers" plays it.
 */
import type { Page } from '@playwright/test';
import { clock, leaveMatch, lostPoints, replayPage, resultPage, startButton } from './pages';
import { expect, test } from './problems';
import { visitWith } from './visit';

const MINUTES = 60_000;
/**
 * Without a graphics card the match runs in slow motion, and the machines of GitHub are not equally
 * fast: one match took 16 minutes, and the next one was not over after 20.
 */
const TO_THE_END = 30 * MINUTES;

// A second try would take longer than the whole workflow may.
test.describe.configure({ retries: 0 });

/** Short ways around the Starting Plot, so that the robot moves all the time and meets nobody. */
const ROUND = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Digit1', 'Space', 'Digit3', 'Space'];

const scoreOf = (page: Page, team: 'blue' | 'red') =>
  resultPage(page).locator(`.final-${team} strong`);

/** How often the browser draws, measured for ten seconds. */
const picturesPerSecond = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const start = performance.now();
        let pictures = 0;
        const count = (): void => {
          const seconds = (performance.now() - start) / 1000;
          if (seconds >= 10) return resolve(pictures / seconds);
          pictures += 1;
          requestAnimationFrame(count);
        };
        requestAnimationFrame(count);
      }),
  );

test('a match against the bot runs to its last second, and the next one follows @everywhere', async ({
  page,
}) => {
  test.setTimeout(TO_THE_END + 5 * MINUTES);
  await visitWith(page, { settings: { modeId: 'bot-match', quality: 'fast' } });
  await startButton(page).click();
  await expect(clock(page)).toHaveText(/2:5\d/, { timeout: MINUTES });
  const start = Date.now();

  // A mistake, for the replay after the match.
  await page.keyboard.down('KeyW');
  await expect(clock(page)).toHaveText(/2:(5[0-4]|4\d)/, { timeout: MINUTES });
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyT');
  await expect(lostPoints(page)).toContainText('Robot rescued');
  const rate = await picturesPerSecond(page);

  for (let i = 0; !/^0:0\d/.test(await clock(page).innerText()); i++) {
    expect(Date.now() - start, 'the match takes too long').toBeLessThan(TO_THE_END);
    await page.keyboard.press(ROUND[i % ROUND.length]!, { delay: 400 });
  }

  // Whoever plays to the last second still holds keys when the result comes.
  const held = ['KeyW', 'Space', 'Enter'];
  for (const key of held) await page.keyboard.down(key);
  const result = resultPage(page);
  await expect(result).toBeVisible({ timeout: 2 * MINUTES });
  const seconds = Math.round((Date.now() - start) / 1000);
  const played = `${rate.toFixed(1)} pictures a second, ${seconds} seconds for the three minutes`;
  test.info().annotations.push({ type: 'speed', description: played });
  console.log(`The whole match: ${played}`);

  await page.waitForTimeout(1500);
  await expect(result).toBeVisible();
  for (const key of held) await page.keyboard.up(key);
  await expect(result.getByRole('heading', { level: 1 })).not.toContainText('Stopped');
  await expect(scoreOf(page, 'blue')).toHaveText(/\d/);
  // The numbers count up at first.
  await page.waitForTimeout(3000);
  const own = await scoreOf(page, 'blue').innerText();
  const bot = await scoreOf(page, 'red').innerText();

  await page.keyboard.press('KeyV');
  const replay = replayPage(page);
  await expect(replay).toBeVisible();
  await expect(replay.getByRole('button', { name: /Robot rescued/ })).toBeVisible();
  await expect(replay.getByText('Play', { exact: true })).toBeVisible({ timeout: MINUTES });
  await page.keyboard.press('Escape');
  await expect(result).toBeVisible();

  await result.getByRole('button', { name: 'Play again' }).click();
  await expect(clock(page)).toHaveText(/2:5\d/, { timeout: MINUTES });
  await leaveMatch(page);

  await page.reload();
  await expect(page.getByRole('region', { name: 'Play' }).locator('.best')).toContainText(
    /Won [01] of 1/,
    { timeout: MINUTES },
  );
  await page.getByRole('button', { name: 'Results' }).click();
  await expect(page.getByRole('table').last().locator('tbody tr')).toContainText(
    `${own} to ${bot}`,
  );
});
