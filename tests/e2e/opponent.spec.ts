import type { Locator, Page } from '@playwright/test';
import { ROBOTS } from '../../src/robots';
import { drawRarely } from './draw-rarely';
import { pressTab, tabTo } from './keyboard';
import { expect, test } from './problems';
import { waitForButtons } from './quiet-keys';
import { result, visitWith } from './visit';

const [classBot, treeLifter] = ROBOTS;

const choices = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const board = (page: Page, name: string) =>
  page.getByLabel('Match display').getByRole('group', { name, exact: true });
const record = (page: Page) => page.getByRole('region', { name: 'Play' }).locator('.best');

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
const expectPainted = (group: Locator, name: string, options?: { timeout: number }) =>
  expect.poll(() => painted(group), options).toEqual([name]);

test('with the keyboard alone: choose an opponent, play, pay, and stop @everywhere', async ({
  page,
}) => {
  await page.goto('/');
  await expect(choices(page, 'Bot')).toBeHidden();
  // On from the next step: the path, the group, then the mode.
  await pressTab(page);
  await pressTab(page);
  await pressTab(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expectPainted(choices(page, 'Mode'), 'Full match');
  await expectPainted(choices(page, 'Bot'), 'Rookie');
  // The tournament stands between the modes and the bot.
  await pressTab(page);
  await expect(page.getByRole('button', { name: 'Tournament' })).toBeFocused();
  await pressTab(page);
  await page.keyboard.press('ArrowRight');
  await expectPainted(choices(page, 'Bot'), 'Regular');
  await expect(record(page)).toHaveText('');
  const robotOfBot = page.getByRole('group', { name: 'Robot of the bot' });
  await expect(robotOfBot).toContainText('Same as mine');
  await pressTab(page);
  await pressTab(page);
  await expect(robotOfBot.getByRole('button', { name: 'Next robot of the bot' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(robotOfBot).toContainText(treeLifter!.name);
  await tabTo(page, 'Start');
  await page.keyboard.press('Enter');

  const own = board(page, 'You').locator('.score-number');
  await expect(own).toHaveText('0', { timeout: 30_000 });
  await expect(board(page, 'Regular bot')).toBeVisible();
  const timer = page.getByRole('timer');
  await expect(timer).toHaveText(/2:5\d/, { timeout: 30_000 });
  const secondsLeft = async (): Promise<number> => {
    const [minutes, seconds] = (await timer.innerText()).split(':').map(Number);
    return minutes! * 60 + seconds!;
  };
  // By the clock of the match: on a slow machine the robot would still stand in its Starting Plot.
  const until = (await secondsLeft()) - 4;
  await page.keyboard.down('KeyW');
  await expect.poll(secondsLeft, { timeout: 60_000 }).toBeLessThanOrEqual(until);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyT');
  await expect(page.getByRole('log', { name: 'Lost points' })).toHaveText(
    /^\u221250YouRobot rescuedThe team had to touch the robot/,
  );
  await expect(own).toHaveText('\u221250');

  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause).toContainText('Full match against the Regular bot.');
  await expect(pause).toContainText('Your penalties \u221250');
  await pause.getByRole('tab', { name: 'Two robots' }).click();
  await expect(pause.getByText('Stay on your side')).toBeVisible();
  const stop = pause.getByRole('button', { name: /^End and count/ });
  await expect(stop).toContainText('Then nobody wins');
  await stop.click();

  const end = page.getByLabel('Result', { exact: true });
  const title = end.getByRole('heading', { level: 1 });
  await expect(title).toBeVisible({ timeout: 20_000 });
  await expect(title).toHaveText(/^Stopped after 0:\d\d$/);
  await expect(end.locator('.final-blue strong')).toHaveText('\u221250');
  await expect(end).toContainText(
    'Class Bot Plus, Easy, calm speed, against Tree Lifter, normal speed',
  );
  await expect(end).toContainText('Only a whole match counts.');

  // The first second after the match belongs to keys that are still held.
  await waitForButtons(page);
  await page.keyboard.press('Enter');
  await expect(board(page, 'Regular bot')).toBeVisible({ timeout: 30_000 });
  await expect(own).toHaveText('0');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Leave/ }).click();

  await page.reload();
  // Without a graphics card the first picture of a page takes many seconds.
  await expectPainted(choices(page, 'Bot'), 'Regular', { timeout: 30_000 });
  await expect(robotOfBot).toContainText(treeLifter!.name);
  // Only a whole match counts.
  await expect(record(page)).toHaveText('');
});

test('earlier matches say who won, against which bot, and how often', async ({ page }) => {
  await drawRarely(page);
  const against = (total: number, bot: number, robotId = classBot!.id) =>
    result(total, { modeId: 'bot-match', opponent: { robotId, skill: 'rookie', total: bot } });
  await visitWith(page, {
    settings: { modeId: 'bot-match' },
    results: [against(330, 190), against(-50, 40, treeLifter!.id), against(140, 140), result(500)],
  });
  await expect(record(page)).toHaveText('Won 1 of 3');
  await choices(page, 'Bot').getByText('Champion').click();
  await expect(record(page)).toHaveText('');

  await page.getByRole('button', { name: 'Results' }).click();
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
  await expect(page.getByLabel('Match display').getByText('Score', { exact: true })).toBeVisible({
    timeout: 30_000,
  });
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
  await choices(page, 'Bot').getByText('Champion').click();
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
