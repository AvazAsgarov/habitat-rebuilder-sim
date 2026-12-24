import type { Locator, Page } from '@playwright/test';
import { ROBOTS } from '../../src/robots';
import { tabTo } from './keyboard';
import { expect, test } from './problems';
import { result, visitWith } from './visit';

const [classBot, treeLifter] = ROBOTS;

const choices = (page: Page, name: string) => page.getByRole('group', { name });
const board = (page: Page, name: string) =>
  page.getByLabel('Match display').getByRole('group', { name, exact: true });
const startRow = (page: Page) =>
  page.getByRole('tabpanel', { name: 'Play' }).locator('.start-row p');

/** Lines below each other are apart, as a player sees them. */
const SEEN = { useInnerText: true };

/** The options that are painted as chosen, whatever the radio buttons behind them say. */
const painted = (group: Locator) =>
  group
    .locator('label')
    .evaluateAll((labels) =>
      labels
        .filter(
          (label) =>
            getComputedStyle(label.querySelector('span')!, '::before').backgroundColor !==
            'rgba(0, 0, 0, 0)',
        )
        .map((label) => (label.querySelector('strong') ?? label).textContent),
    );
const expectPainted = (group: Locator, name: string) =>
  expect.poll(() => painted(group)).toEqual([name]);

/** "\u221250" is -50. */
const points = async (text: Locator): Promise<number> =>
  Number((await text.innerText()).replace('\u2212', '-'));

test('with the keyboard alone: choose an opponent, play, pay, and read who won', async ({
  page,
}) => {
  await page.goto('/');
  await expect(choices(page, 'Opponent')).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expectPainted(choices(page, 'Mode'), 'Full match');
  await expectPainted(choices(page, 'Opponent'), 'Rookie');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  await expectPainted(choices(page, 'Opponent'), 'Regular');
  await expect(choices(page, 'Opponent')).toContainText('Its aim is not perfect yet.');
  await expect(startRow(page)).toHaveText('No match yet against the Regular bot', SEEN);
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expectPainted(choices(page, 'Its robot'), 'Tree Lifter');
  await tabTo(page, 'Start');
  await page.keyboard.press('Enter');

  const own = board(page, 'You').locator('.score-number');
  await expect(own).toHaveText('0', { timeout: 30_000 });
  await expect(board(page, 'Regular bot')).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText(/2:5\d/, { timeout: 30_000 });
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3000);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyT');
  await expect(page.getByRole('log', { name: 'Penalties' })).toHaveText(
    /^\u221250YouRobot rescuedThe team had to touch the robot/,
  );
  await expect(own).toHaveText('\u221250');

  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause).toContainText('Full match against the Regular bot.');
  await expect(pause).toContainText('Your penalties \u221250');
  await pause.getByRole('tab', { name: 'Two robots' }).click();
  await expect(pause.getByText('Stay on your side')).toBeVisible();
  await pause.getByRole('button', { name: /^End and count/ }).click();

  const end = page.getByLabel('Result', { exact: true });
  const title = end.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible({ timeout: 20_000 });
  const [you, bot] = await Promise.all(
    ['blue', 'red'].map((team) => points(end.locator(`.final-${team} strong`))),
  );
  expect(you).toBe(-50);
  await expect(title).toHaveText(`The bot wins by ${bot! - you!}`);
  await expect(end.locator('.final-red')).toContainText('Winner');
  await expect(end).toContainText(
    'Class Bot Plus with Easy help against the Regular bot with Tree Lifter.',
  );
  await expect(end).toContainText('Work on this: robot rescued');

  // The first second after the match belongs to keys that are still held.
  await page.waitForTimeout(1100);
  await page.keyboard.press('Enter');
  await expect(board(page, 'Regular bot')).toBeVisible({ timeout: 30_000 });
  await expect(own).toHaveText('0');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Leave/ }).click();

  await page.reload();
  await expectPainted(choices(page, 'Opponent'), 'Regular');
  await expectPainted(choices(page, 'Its robot'), 'Tree Lifter');
  await expect(startRow(page)).toHaveText('0 of 1 won against the Regular bot', SEEN);
});

test('earlier matches say who won, against which bot, and how often', async ({ page }) => {
  const against = (total: number, bot: number, robotId = classBot!.id) =>
    result(total, { modeId: 'bot-match', opponent: { robotId, skill: 'rookie', total: bot } });
  await visitWith(page, {
    settings: { modeId: 'bot-match' },
    results: [against(330, 190), against(-50, 40, treeLifter!.id), against(140, 140), result(500)],
  });
  await expect(startRow(page)).toHaveText('1 of 3 won against the Rookie bot', SEEN);
  await choices(page, 'Opponent').getByText('Champion').click();
  await expect(startRow(page)).toHaveText('No match yet against the Champion bot', SEEN);

  await page.getByRole('tab', { name: 'My results' }).click();
  const matches = page.getByRole('table').last().locator('tbody tr');
  await expect(matches).toHaveCount(4);
  await expect(matches.nth(0)).toContainText('Beat Rookie, 330 to 190');
  await expect(matches.nth(1)).toContainText('Lost to Rookie (Tree Lifter), \u221250 to 40');
  await expect(matches.nth(2)).toContainText('Draw with Rookie');
  await expect(matches.nth(3)).not.toContainText('Rookie');
});

test('a match without an opponent shows no trace of one', async ({ page }) => {
  await page.goto('/');
  await choices(page, 'Mode').getByText('Solo match').click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('Penalties so far')).toBeVisible({ timeout: 30_000 });
  await expect(board(page, 'You')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Two robots' })).toBeHidden();
});

test('the scoreboard stays in the middle and clear of the other plates in every window', async ({
  page,
}) => {
  await page.goto('/');
  await choices(page, 'Mode').getByText('Full match').click();
  await choices(page, 'Opponent').getByText('Champion').click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(board(page, 'Champion bot')).toBeVisible({ timeout: 30_000 });

  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [1201, 700],
    [1024, 768],
    [1001, 600],
    [640, 360],
  ] as const) {
    await page.setViewportSize({ width, height });
    const [left, middle, right] = await Promise.all(
      ['.counters', '.scoreboard.duel', '.tools'].map((part) => page.locator(part).boundingBox()),
    );
    const size = `${width} x ${height}`;
    expect(middle!.x + middle!.width / 2, size).toBeCloseTo(width / 2, 0);
    expect(left!.x + left!.width, size).toBeLessThan(middle!.x);
    expect(middle!.x + middle!.width, size).toBeLessThan(right!.x);
  }
});
