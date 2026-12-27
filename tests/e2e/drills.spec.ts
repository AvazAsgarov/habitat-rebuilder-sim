import type { Page } from '@playwright/test';
import manifest from '../../package.json' with { type: 'json' };
import type { DrillResult, MatchResult, SessionStatus } from '../../src/modes/types';
import type { BestRun } from '../../src/progress/best-runs';
import { EDITION } from '../../src/replay/edition';
import { ROBOTS } from '../../src/robots';
import { event, side } from '../../src/ui/logic/testing';
import { makeUp, type MadeUp } from './made-up';
import { expect, test } from './problems';
import { visitWith } from './visit';

for (const title of ['Precision', 'Ramp run', 'Nursery rush']) {
  test(`${title} starts, runs, and ends with a result @everywhere`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('group', { name: 'What to do' }).getByText('Train').click();
    await page.getByRole('group', { name: 'Mode' }).getByText(title).click();
    await page.getByRole('button', { name: 'Start' }).click();
    const clock = page.getByRole('timer');
    await expect(clock).toBeVisible({ timeout: 30_000 });
    const full = await clock.textContent();
    await expect(clock).not.toHaveText(full!, { timeout: 30_000 });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^end/i }).click();
    const result = page.getByLabel('Result', { exact: true });
    await expect(result).toBeVisible({ timeout: 20_000 });
    await expect(result.getByRole('img', { name: '0 of 3 stars' })).toBeVisible();
    await expect(result.getByText('Next star')).toBeVisible();
    await expect(result.getByText('points')).toHaveCount(0);
  });
}

const REASON = 'In the claw it costs 50, in the nursery nothing.';

test('Last 30 seconds shows what is at stake, and afterwards what each choice brings', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('group', { name: 'What to do' }).getByText('Train').click();
  await page.getByRole('group', { name: 'Mode' }).getByText('Last 30 seconds').click();
  await page.getByRole('button', { name: 'Start' }).click();
  const clock = page.getByRole('timer');
  await expect(clock).toHaveText('0:30', { timeout: 30_000 });
  await expect(clock).not.toHaveText('0:30', { timeout: 30_000 });
  const result = resultPage(page);
  const end = async (): Promise<void> => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^end/i }).click();
    await expect(result).toBeVisible({ timeout: 20_000 });
  };
  await end();
  // Whoever does nothing leaves the loose block where it is.
  await expect(result.getByRole('heading', { name: 'Beside the container' })).toBeVisible();
  await expect(result.getByRole('img', { name: '0 of 3 stars' }).first()).toBeVisible();
  const choices = result.getByRole('list', { name: 'What each choice brings with this robot' });
  await expect(choices.getByRole('listitem').first()).toContainText('Onto the block');
  await expect(choices.getByRole('listitem').filter({ hasText: 'You' })).toBeVisible();

  await result.getByRole('button', { name: 'Next situation' }).click();
  await expect(clock).not.toHaveText('0:30', { timeout: 30_000 });
  await end();
  await expect(result.getByRole('heading', { name: 'One cone is missing' })).toBeVisible();

  // In a small window the list is far below, and the next result begins at its top again.
  await page.setViewportSize({ width: 640, height: 360 });
  await result.getByRole('button', { name: 'All situations' }).click();
  await page.getByRole('button', { name: 'Everything is full' }).click();
  await expect(clock).not.toHaveText('0:30', { timeout: 30_000 });
  await end();
  const title = result.getByRole('heading', { name: 'Everything is full' });
  await expect(title).toBeInViewport({ ratio: 1 });
  // The robot began with a block in the claw, and keeping it brings nothing.
  await expect(result.getByRole('img', { name: '0 of 3 stars' }).first()).toBeVisible();
  await expect(result.getByText(REASON)).toBeInViewport({ ratio: 1 });
});

const robotId = ROBOTS[0]!.id;
const best: BestRun = {
  modeId: 'ramp-run',
  robotId,
  pace: 'calm',
  level: 'easy',
  value: 12,
  better: 'lower',
  stars: 1,
  mostStars: 1,
  version: manifest.version,
  edition: EDITION,
  date: '2027-01-02T10:00:00.000Z',
  // Over the line at 4, at the turn 6 seconds later, back at 16.
  steps: [4, 10, 16],
};

type Drill = NonNullable<SessionStatus['drill']>;
const running: Drill = {
  task: 'Over the bumper to the turn line!',
  done: 1,
  of: 3,
  value: 3.41,
  marks: [],
};

const display = (page: Page) => page.getByLabel('Match display');
const resultPage = (page: Page) => page.getByLabel('Result', { exact: true });

/** A drill in the middle of a run. The referee of the test says how it goes. */
async function play(
  page: Page,
  modeId = 'ramp-run',
  drill: Partial<Drill> = {},
): Promise<(next: MadeUp) => Promise<void>> {
  const say = await makeUp(page);
  await visitWith(page, { settings: { modeId, robotId }, 'best-runs': [best] });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(display(page)).toBeVisible({ timeout: 30_000 });
  await say({ status: { phase: 'running', remaining: 74, drill: { ...running, ...drill } } });
  await expect(page.getByRole('timer')).toHaveText('1:14');
  return say;
}

const finished = (drill: Partial<DrillResult>): MatchResult => ({
  modeId: 'ramp-run',
  robotId,
  level: 'easy',
  pace: 'calm',
  team: 'blue',
  seed: 1,
  treeValue: 140,
  seconds: 30,
  rewinds: 0,
  score: side('blue', {}).score,
  log: [],
  drill: { value: null, stars: 0, because: 'You did not reach the finish line.', ...drill },
});

test('a drill shows its number, the stars in reach and the own best run', async ({ page }) => {
  const say = await play(page);
  const board = display(page);
  await expect(board.getByText('Over the bumper to the turn line!').first()).toBeVisible();
  await expect(board.locator('.drill-board').getByText('1 of 3')).toBeVisible();
  await expect(board.getByText('3.5', { exact: true })).toBeVisible();
  await expect(board.getByRole('img', { name: '3 of 3 stars in reach' })).toBeVisible();
  await expect(board.getByText('Best 12.00 s')).toBeVisible();

  await say({ status: { drill: { ...running, done: 2, value: 6.52 } } });
  await expect(board.getByText('0.5 s behind')).toBeVisible();
  await say({ status: { drill: { ...running, done: 3, value: 11 } } });
  await expect(board.getByText('1.0 s ahead')).toBeVisible();
  await say({ status: { drill: { ...running, value: 80 } } });
  await expect(board.getByRole('img', { name: '0 of 3 stars in reach' })).toBeVisible();

  // Nobody counts points or trees here, but a penalty still tells itself.
  for (const word of [/points/i, /trees/i, 'Carrying', 'Loose on your side']) {
    await expect(board.getByText(word).filter({ visible: true })).toHaveCount(0);
  }
  await say({ events: [event('P-CARRY')] });
  await expect(page.getByRole('log', { name: 'Lost points' })).toContainText('300');
});

test('in a small window the reason stays in view, also when the run finished a step', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const say = await play(page, 'last-seconds', { task: 'Everything is full', of: 0, done: 0 });
  const decided = { value: 50, stars: 3, situation: 'all-full', because: REASON } as const;
  await say({ result: { ...finished(decided), modeId: 'last-seconds', seed: 8 } });
  const result = resultPage(page);
  await expect(result.getByText(/^Step \d+ of \d+ done$/)).toBeAttached();
  await expect(result.getByRole('img', { name: '3 of 3 stars' }).first()).toBeVisible();
  await expect(result.getByText(REASON)).toBeInViewport({ ratio: 1 });
});

test('in a drill against the bot both show their steps', async ({ page }) => {
  await play(page, 'nursery-rush', { done: 2, of: 4, rival: { done: 3, of: 4 } });
  const filled = (name: string) =>
    display(page).locator('.drill-row', { hasText: name }).locator('.is-filled');
  await expect(filled('You')).toHaveCount(2);
  await expect(filled('Rival')).toHaveCount(3);
});

test('a long sentence leaves everything in a small window', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const say = await play(page, 'nursery-rush', { rival: { done: 3, of: 4 }, value: 107.3 });
  const task =
    'First! The rival had 2 of 3 pieces. Your longest step: the second piece, 42.3 seconds.';
  await say({ status: { drill: { ...running, task }, phase: 'settling' } });
  await expect(display(page).getByText(task).first()).toBeVisible();
  for (const part of ['.drill-board', '.tools', '.message']) {
    await expect(display(page).locator(part)).toBeInViewport({ ratio: 1 });
  }
});

test('the task stands right above the keys, and from above beside the field', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const say = await play(page, 'nursery-rush', { rival: { done: 3, of: 4 }, value: 107.3 });
  const task =
    'First! The rival had 2 of 3 pieces. Your longest step: the second piece, 42.3 seconds.';
  await say({ status: { drill: { ...running, task }, phase: 'settling' }, isSlow: true });
  const boxOf = async (part: string) => (await page.locator(part).boundingBox())!;
  const below = await boxOf('.message');
  const gap = (await boxOf('.match-keys')).y - (below.y + below.height);
  expect(gap).toBeGreaterThan(0);
  expect(gap).toBeLessThan(15);
  for (const name of ['Behind', 'Above']) {
    await page.keyboard.press('KeyC');
    await expect(display(page).getByText(/^Camera:/)).toHaveText(`Camera: ${name}`);
  }
  await expect.poll(async () => (await boxOf('.message')).x).toBeLessThan(below.x);
  const [hint, board, keys] = [
    await boxOf('.message'),
    await boxOf('.drill-board'),
    await boxOf('.match-keys'),
  ];
  // Wide enough for a few words in a line, and beside the field in the middle.
  expect(hint.width).toBeGreaterThan(150);
  expect(hint.x + hint.width).toBeLessThan(200);
  expect(hint.y).toBeGreaterThan(board.y + board.height);
  expect(hint.y + hint.height).toBeLessThan(keys.y);
});

test('a robot on a cone reads that a drill can start again, and no price', async ({ page }) => {
  const say = await play(page);
  const robot: SessionStatus['robot'] = {
    ...{
      team: 'blue',
      speed: 0,
      current: 0,
      toolPoint: [-1, 0.2, 0.1],
      gripClosed: false,
      isHandOpening: false,
    },
    ...{
      carrying: 0,
      cones: 0,
      loose: 0,
      rescueIn: null,
      isStuckOnBumper: false,
      isHandAtBumper: false,
      isHandInContainer: false,
      wayOffCone: 'back',
      wayFree: null,
      isRescueAsked: false,
      isRescueFree: false,
      isKeepingFree: false,
    },
  };
  const line = display(page).locator('.message');
  await say({ status: { robot } });
  await expect(line).toHaveText('On a cone? Drive back. Still stuck? Start again with Backspace.');
  await say({ status: { robot: { ...robot, wayOffCone: null } } });
  await expect(line).toHaveText(running.task);
});

test('the next move of a drill comes with its key, to read and to hear', async ({ page }) => {
  const say = await play(page, 'precision');
  const line = display(page).locator('.message');
  await say({ status: { drill: { ...running, task: 'Let go:', keys: ['grip'] } } });
  await expect(line).toHaveText('Let go:Space');
  await expect(line.locator('kbd')).toHaveText('Space');
  await expect(display(page).locator('.only-spoken')).toHaveText('Let go: Space');
  // A hard hit without harm has time until the result.
  const damage = { blue: { hardHits: 1, broken: [], worn: [], hitAgo: 0.1 } };
  await say({
    status: { damage, drill: { ...running, task: 'Go down:', keys: ['pose:place-1'] } },
  });
  await expect(line).toHaveText('Go down:4');
  await say({ status: { drill: running } });
  await expect(line).toHaveText(running.task);
});

test('one key starts a drill again, but never loses a finished run', async ({ page }) => {
  const say = await play(page);
  const clock = page.getByRole('timer');
  const getReady = display(page).getByText('Get ready');
  await expect(getReady).toBeHidden();
  await expect(display(page).getByText('Again').filter({ visible: true })).toBeVisible();

  // The run is over and the pieces come to rest: its result is still on the way.
  await say({ status: { phase: 'settling', remaining: 60 } });
  await expect(clock).toHaveText('1:00');
  await page.keyboard.press('Backspace');
  await say({ status: { remaining: 59 } });
  await expect(clock).toHaveText('0:59');
  await expect(getReady).toBeHidden();

  // The stars are still being counted.
  await say({ result: finished({ value: 9.4, stars: 3, because: 'You stood still.' }) });
  await expect(resultPage(page)).toBeVisible();
  await page.keyboard.press('Backspace');
  await expect(resultPage(page).getByText('New best! 2.60 s faster than 12.00 s.')).toBeVisible();
  await expect(resultPage(page)).toBeVisible();

  // Now the player has seen it. The key works on the page, and in the middle of the next run.
  await say({ status: { phase: 'countdown', countdown: 2.5 } });
  await expect(async () => {
    await page.keyboard.press('Backspace');
    await expect(getReady).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 30_000 });
  await say({ status: { phase: 'running', countdown: 0 } });
  await expect(getReady).toBeHidden();
  await say({ status: { phase: 'countdown', countdown: 2.5 } });
  await page.keyboard.press('Backspace');
  await expect(page.getByText('Get ready')).toBeVisible({ timeout: 30_000 });
});

/** Presses the key for a new run, and says whether the drill starts again within a moment. */
async function startsAgain(page: Page): Promise<boolean> {
  await page.evaluate(() => {
    const ui = document.querySelector<HTMLElement>('#ui')!;
    delete ui.dataset.loaded;
    new MutationObserver((_, watch) => {
      if (ui.dataset.screen !== 'loading') return;
      ui.dataset.loaded = 'yes';
      watch.disconnect();
    }).observe(ui, { attributeFilter: ['data-screen'] });
  });
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(400);
  return page.evaluate(() => document.querySelector<HTMLElement>('#ui')!.dataset.loaded === 'yes');
}

test('a run that does not count can start again at once', async ({ page }) => {
  const say = await play(page);
  const lost = { ...running, value: null, task: 'You lost a cone.' };
  await say({ status: { phase: 'settling', drill: lost } });
  await expect(display(page).getByText(lost.task).first()).toBeVisible();
  expect(await startsAgain(page)).toBe(true);

  await expect(display(page)).toBeVisible({ timeout: 30_000 });
  await say({ result: finished({ because: lost.task }) });
  await expect(resultPage(page)).toBeVisible();
  expect(await startsAgain(page)).toBe(true);
});

test('the key does not throw a run away in the pause menu', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause.getByRole('button', { name: 'Again' })).not.toContainText('Backspace');
  expect(await startsAgain(page)).toBe(false);
  await expect(pause).toBeVisible();
  await pause.getByRole('button', { name: 'Again' }).click();
  await expect(pause).toBeHidden();
});

test('the key does nothing in a whole match', async ({ page }) => {
  const say = await makeUp(page);
  await visitWith(page, { settings: { modeId: 'solo-match', robotId } });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(display(page)).toBeVisible({ timeout: 30_000 });
  await say({ status: { phase: 'running', remaining: 100 } });
  await expect(page.getByRole('timer')).toHaveText('1:40');
  await expect(display(page).getByText('Again')).toBeHidden();
  await page.keyboard.press('Backspace');
  await say({ status: { remaining: 99 } });
  await expect(page.getByRole('timer')).toHaveText('1:39');
  await say({ result: { ...finished({}), modeId: 'solo-match', drill: undefined } });
  await expect(resultPage(page)).toBeVisible();
  // Longer than the page needs to count.
  await page.waitForTimeout(1500);
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(300);
  await expect(resultPage(page)).toBeVisible();
});

test('the result says what to try next, with every button in view', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const say = await play(page);
  const run = finished({
    value: 13.5,
    stars: 0,
    because: 'You stood still for 2.0 s. Keep rolling.',
  });
  await say({ result: { ...run, damage: { hardHits: 2, worn: ['hand', 'left-rear-chain'] } } });
  const result = resultPage(page);
  await expect(result.getByText('13.50')).toBeVisible();
  await expect(result.getByText('1.50 s slower than your best, 12.00 s.')).toBeVisible();
  await expect(result.getByText('Keep rolling.')).toBeVisible();
  await expect(result.getByText('2 hard hits.')).toBeVisible();
  await expect(result.getByText(/^[\d.]+ s or less$/)).toBeVisible();
  // The robot stands beside the title, and takes no line of its own.
  const title = await result.getByRole('heading', { level: 1 }).boundingBox();
  const robot = await result.locator('.played-with').boundingBox();
  expect(robot!.height).toBeLessThan(title!.height);
  const again = result.getByRole('button', { name: 'Again' });
  await expect(again).toBeFocused();
  for (const button of await result.getByRole('button').filter({ visible: true }).all()) {
    await expect(button).toBeInViewport({ ratio: 1 });
  }
});

test('a long time leaves room for its unit', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 633 });
  const say = await play(page, 'nursery-rush');
  await say({ result: finished({ value: 107.34, stars: 0, because: 'First!' }) });
  await expect(resultPage(page).getByText('107.34')).toBeVisible();
  await expect(resultPage(page).getByText('seconds', { exact: true })).toBeInViewport({ ratio: 1 });
});

test('a run that does not count says why, and keeps the best one', async ({ page }) => {
  const say = await play(page);
  await say({ status: { drill: { ...running, value: null, task: 'You lost a cone.' } } });
  await say({ status: { phase: 'settling' } });
  await expect(display(page).getByText('You lost a cone.').first()).toBeVisible();
  await expect(display(page).getByRole('img', { name: '0 of 3 stars in reach' })).toBeVisible();
  await say({ result: finished({ because: 'You lost a cone.' }) });
  const result = resultPage(page);
  await expect(result.getByText('You lost a cone.')).toBeVisible();
  await expect(result.getByRole('img', { name: '0 of 3 stars' })).toBeVisible();
  await expect(result.getByText('Your best is still 12.00 s.')).toBeVisible();
});

test('the pause menu of a drill speaks of the run and not of points', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause.getByText('Steps 1 of 3')).toBeVisible();
  await expect(pause.getByText('Time 3.5 s')).toBeVisible();
  await expect(pause.getByRole('button', { name: 'Again' })).toBeVisible();
  await expect(pause.getByText('Start the drill again')).toBeVisible();
  await expect(pause.getByText(/score|penalt/i).filter({ visible: true })).toHaveCount(0);
  // Every drill needs pieces, so it helps with the keys to take and to set them down.
  await pause.getByRole('tab', { name: 'How to build a tree' }).click();
  await expect(pause.locator('.recipe li strong')).toHaveText(
    ROBOTS[0]!.recipe.map(({ text }) => text),
  );
});
