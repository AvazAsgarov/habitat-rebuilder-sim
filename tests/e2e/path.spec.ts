import type { Page } from '@playwright/test';
import type { MatchResult, SessionStatus } from '../../src/modes/types';
import { SKILLS } from '../../src/progress/path';
import type { SavedResult } from '../../src/progress/types';
import { EDITION } from '../../src/replay/edition';
import { ROBOTS } from '../../src/robots';
import { side, trees } from '../../src/ui/logic/testing';
import { drawRarely } from './draw-rarely';
import { tabTo } from './keyboard';
import { makeUp } from './made-up';
import { expect, test } from './problems';
import { bestRun, result, visitWith } from './visit';

test.use({ viewport: { width: 900, height: 506 } });

const ALL = SKILLS.length;
const FIRST = 'Get over the bumper';
const SECOND = 'Place a block';
const DRILL = 'Two trees in one container';
const WIDEST = 'Three trees in one match';
const drills = ['precision', 'ramp-run', 'nursery-rush'];
const offer = (page: Page) => page.locator('.next .main-button');
const link = (page: Page) => page.getByRole('button', { name: /^Path/ });
const mode = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const skill = (page: Page, title: string) => page.getByRole('radio', { name: title });

/** Ends the match that was started and waits for the home screen. */
async function leave(page: Page): Promise<void> {
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Leave/ }).click();
  await expect(offer(page)).toBeFocused();
}

const against = (skill: 'rookie' | 'champion', total: number, bot: number) =>
  result(total, { modeId: 'bot-match', opponent: { robotId: ROBOTS[0]!.id, skill, total: bot } });

test('a new player starts the first skill with one key', async ({ page }) => {
  await page.goto('/');
  await expect(offer(page)).toHaveText(`Next step ${FIRST}`);
  await expect(link(page)).toHaveAccessibleName(`Path, 0 of ${ALL} skills`);
  await page.getByRole('group', { name: 'Mode' }).getByText('Solo match', { exact: true }).click();
  await offer(page).focus();
  await page.keyboard.press('Enter');
  await leave(page);
  // It begins without a clock, whatever was chosen before.
  await expect(mode(page, 'Free practice')).toBeChecked();
});

test('a player from before there was a path finds what is already done', async ({ page }) => {
  await drawRarely(page);
  // Saved by the first versions: no speed, no drill, no opponent.
  const { pace: _, ...old } = result(330, { trees: 2 });
  await visitWith(page, {
    results: [old as SavedResult, result(-50, { modeId: 'free-practice', trees: 1 })],
  });
  await expect(link(page)).toHaveAccessibleName(`Path, 4 of ${ALL} skills`);
  await expect(offer(page)).toContainText(DRILL);
  await link(page).click();
  await expect(page.getByRole('radio', { name: /, done$/ })).toHaveCount(4);
  // Nobody builds a tree without a way over the bumper.
  for (const title of [FIRST, SECOND, 'Finish a tree', 'Play without a penalty']) {
    await expect(skill(page, title)).toHaveAccessibleName(`${title}, done`);
  }
  await expect(skill(page, DRILL)).toHaveAccessibleName(`${DRILL}, next`);
});

test('the next step against a bot brings the bot along', async ({ page }) => {
  await visitWith(page, {
    settings: { botSkill: 'champion' },
    results: [result(330, { trees: 1 })],
    'best-runs': drills.map((id) => bestRun(id, 11, { stars: 1, mostStars: 1 })),
  });
  await expect(offer(page)).toContainText('Beat Rookie');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Rookie bot')).toBeVisible({ timeout: 30_000 });
});

test('whoever has done everything gets the oldest record to beat', async ({ page }) => {
  await visitWith(page, {
    results: [against('champion', 620, 570), result(560, { trees: 4 })],
    'best-runs': drills.map((id, i) => bestRun(id, 9.7 + i, { date: `2027-01-0${9 - i}` })),
    steps: ['tournament'],
  });
  await expect(link(page)).toHaveAccessibleName(`Path, ${ALL} of ${ALL} skills`);
  await expect(offer(page)).toHaveText('Nursery rush Beat your 11.70 s');
  await page.keyboard.press('Enter');
  await leave(page);
  await expect(mode(page, 'Nursery rush')).toBeChecked();
});

test('the last step opens the page of the tournament', async ({ page }) => {
  await visitWith(page, {
    settings: { modeId: 'solo-match' },
    results: [against('champion', 620, 570), result(560, { trees: 4 })],
    'best-runs': drills.map((id) => bestRun(id, 9.7)),
  });
  await expect(offer(page)).toHaveText('Next step Play a tournament');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Start match 1' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tournament', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(mode(page, 'Solo match')).toBeChecked();
});

test('the second step leads to a block in a container, and says so at once', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const say = await makeUp(page);
  await visitWith(page, { steps: ['bumper'] });
  await expect(offer(page)).toContainText(SECOND);
  await page.keyboard.press('Enter');
  const match = page.getByLabel('Match display');
  await expect(match).toBeVisible({ timeout: 30_000 });
  const line = match.locator('.message');
  const robot: SessionStatus['robot'] = {
    team: 'blue',
    ...{ speed: 0, current: 0, toolPoint: [-1, 0.2, 0.9], gripClosed: false, isHandOpening: false },
    ...{
      carrying: 0,
      cones: 0,
      rescueIn: null,
      isStuckOnBumper: false,
      isHandAtBumper: false,
      wayOffCone: null,
      wayFree: null,
      isRescueAsked: false,
      isRescueFree: false,
      isKeepingFree: false,
      loose: 0,
    },
  };
  const block = side('blue', { 'S-BLOCK1': 1, 'P-LOOSE': 1 });
  const nothing = side('blue', { 'P-LOOSE': 1 });

  await say({ status: { phase: 'countdown', countdown: 2.5, robot } });
  await expect(line).toHaveText('Bring one block into a blue container.');
  await say({ status: { phase: 'running', countdown: 0, elapsed: 5 } });
  await expect(line).toHaveText('Drive to a flat block and take it:1Space3');
  await say({ status: { robot: { ...robot, carrying: 1 } } });
  await expect(line).toHaveText('Drive straight over the yellow bumper.');
  await say({ status: { robot: { ...robot, carrying: 1, toolPoint: [-1, 0.2, -1] } } });
  await expect(line).toHaveText('Drive to a blue container and set it in:4Space3');
  await expect(match.getByRole('status')).toHaveText(/set it in: 4, Space, 3$/);

  await say({ status: { robot, scores: { blue: block.score } } });
  await expect(match.locator('.banner')).toHaveText('Step 2 done');
  // The same match goes on to the next one.
  await expect(line).toHaveText('Build a tree: two blocks and a cone on top.');

  // The block falls out again. The step stays done, and it is the news above a score below zero.
  await say({
    result: {
      ...{ modeId: 'free-practice', robotId: ROBOTS[0]!.id, level: 'easy', pace: 'calm' },
      ...{ team: 'blue', seed: 1, treeValue: 140, seconds: 44, rewinds: 0, ...nothing },
    },
  });
  const end = page.getByLabel('Result', { exact: true });
  await expect(end.locator('.step-done')).toHaveText(`Step 2 of ${ALL} done${SECOND}`);
  await expect(end.locator('.step-done ~ .total')).toHaveText(/50\s+points/);
  await expect(end.getByText('Loose piece: \u221250')).toBeVisible();
  await expect(end.locator('.next-step')).toHaveText('Next time: Now finish a tree');
  await expect(end.locator('.main-button')).toHaveText('Next step Finish a tree');
  for (const part of await end.locator('.step-done, .total, button').all()) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
});

test('a step that is done stays done when the match is left', async ({ page }) => {
  const say = await makeUp(page);
  await visitWith(page, { steps: ['bumper'] });
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
  await say({ status: { scores: { blue: side('blue', { 'S-BLOCK1': 1 }).score } } });
  await expect(page.locator('.banner')).toHaveText('Step 2 done');
  await leave(page);
  await expect(offer(page)).toContainText('Finish a tree');
  await page.reload();
  await expect(link(page)).toHaveAccessibleName(`Path, 2 of ${ALL} skills`);
});

test('a finished step leads on to the next one, once', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const say = await makeUp(page);
  await visitWith(page, { steps: ['bumper', 'first-block'] });
  const end = page.getByLabel('Result', { exact: true });
  const main = end.locator('.main-button');
  const step = end.locator('.step-done');
  const played = (change: Partial<MatchResult>): MatchResult => ({
    ...{ modeId: 'solo-match', robotId: ROBOTS[0]!.id, level: 'easy', pace: 'calm', team: 'blue' },
    ...{ seed: 1, treeValue: 140, seconds: 180, rewinds: 0, ...side('blue', trees(1)) },
    ...change,
  });
  const begin = async (): Promise<void> => {
    // The keys sleep until the player could see how it ended.
    await expect(async () => {
      await page.keyboard.press('Enter');
      await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 30_000 });
  };

  await begin();
  await say({ result: played(side('blue', trees(1, { 'P-WALL': 1 }))) });
  await expect(step).toHaveText(`Step 3 of ${ALL} doneFinish a tree`);
  await expect(main).toHaveText(`Next step ${DRILL}`);
  await expect(main).toBeFocused();

  await begin();
  // After a whole match the keys hide by themselves. The one that starts a drill again stays.
  const keys = page.getByLabel('Match display').locator('.match-keys .plate');
  await expect(keys.filter({ visible: true })).toHaveText('AgainBackspaceKeysH');
  const drill = { value: 9, stars: 1, because: 'The second tree stood too close.' } as const;
  const run = played({ modeId: 'precision', seconds: 30, ...side('blue', {}), drill });
  await say({ result: run });
  await expect(step).toHaveText(`Step 4 of ${ALL} done${DRILL}`);
  await expect(end.locator('.next-step')).toHaveText(/^Next star: \d+ mm or more$/);
  await expect(main).toHaveText('Next step Play without a penalty');
  await expect(step).toBeInViewport({ ratio: 1 });
  for (const button of await end.getByRole('button').all()) {
    await expect(button).toBeInViewport({ ratio: 1 });
  }

  // The same once more is nothing new.
  await expect(async () => {
    await page.keyboard.press('Backspace');
    await expect(end).toBeHidden({ timeout: 500 });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
  await say({ result: run });
  await expect(end).toBeVisible();
  await expect(step).toHaveCount(0);
  await expect(main).toHaveText(/^Again/);
  await end.getByRole('button', { name: 'Home' }).click();
  await expect(link(page)).toHaveAccessibleName(`Path, 4 of ${ALL} skills`);
});

test('with the keyboard alone: look along the path and start any skill', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(link(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(skill(page, FIRST)).toBeFocused();
  await expect(skill(page, FIRST)).toBeChecked();
  await page.keyboard.press('ArrowRight');
  await expect(skill(page, SECOND)).toBeChecked();
  const card = page.locator('.path-card');
  await expect(card).toContainText('Every tree begins with one.');
  await expect(card).toContainText('Free practice');

  // Another tab finishes a match: the choice and the focus stay.
  const other = await page.context().newPage();
  await visitWith(other, { steps: ['bumper'] });
  await other.getByRole('radio', { name: 'Free practice' }).waitFor();
  await expect(page.locator('.path-count')).toHaveText(`1 of ${ALL}`);
  await expect(skill(page, SECOND)).toBeFocused();
  await other.close();

  // Opened again, it begins at the next step.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(link(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(skill(page, SECOND)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(card).toContainText(DRILL);
  await page.keyboard.press('Enter');
  await leave(page);
  await expect(mode(page, 'Precision')).toBeChecked();
});

for (const [width, height] of [
  [640, 360],
  [800, 450],
  [1366, 641],
  [1920, 1080],
] as const) {
  test(`at ${width} x ${height} the whole path is in view`, async ({ page }) => {
    await drawRarely(page);
    await page.setViewportSize({ width, height });
    // The step with the widest title.
    await visitWith(page, {
      results: [against('champion', 620, 570), result(280, { trees: 2 })],
      'best-runs': drills.map((id) => bestRun(id, 11, { stars: 2, mostStars: 2 })),
    });
    const title = offer(page).locator('strong');
    await expect(title).toHaveText(WIDEST);
    const lines = await title.evaluate(
      (element) => element.clientHeight / parseFloat(getComputedStyle(element).lineHeight),
    );
    expect(lines).toBeLessThan(1.5);
    await link(page).click();
    const trees = page.locator('.stop .skill-tree');
    await expect(trees).toHaveCount(ALL);
    for (const tree of await trees.all()) await expect(tree).toBeInViewport({ ratio: 0.99 });
    await expect(page.locator('.path-card')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.stop :checked ~ .stop-name')).toBeInViewport({ ratio: 1 });
    const over = await page
      .locator('.path-page')
      .evaluate((path) => path.scrollHeight - path.clientHeight);
    expect(over).toBeLessThanOrEqual(0);
    // The name of the nearest steps stands right above the card. A drill has stars below its name.
    await trees.nth(1).click();
    await expect(skill(page, SECOND)).toBeChecked();
    const name = await page.locator('.stop :checked ~ .stop-name').boundingBox();
    const card = await page.locator('.path-card').boundingBox();
    expect(name!.y + name!.height).toBeLessThanOrEqual(card!.y);
  });
}

test('a drill shows its number and its stars, and never points', async ({ page }) => {
  await drawRarely(page);
  await visitWith(page, {
    settings: { modeId: 'ramp-run' },
    results: [
      result(0, { modeId: 'ramp-run', drill: { value: 10.92, stars: 2 } }),
      result(0, { modeId: 'precision', drill: { value: null, stars: 0 } }),
      result(140, { trees: 1 }),
    ],
    'best-runs': [
      bestRun('ramp-run', 10.92, { stars: 2, mostStars: 2 }),
      bestRun('ramp-run', 9.2, { robotId: ROBOTS[1]!.id, version: '0.0.1', edition: EDITION - 1 }),
    ],
  });
  await expect(page.locator('.front .best')).toHaveText('Best 10.92 s Easy, calm speed');
  await page.getByRole('button', { name: 'Results' }).click();
  const best = page.getByRole('row', { name: 'Ramp run' }).first();
  await expect(best.getByRole('cell')).toHaveText([
    '10.92 sEasy, calm speed',
    '9.20 sEasy, calm speedversion 0.0.1',
    'Not yet',
  ]);
  await expect(best.getByRole('img', { name: '2 of 3 stars' })).toBeVisible();
  const last = page.getByRole('table').last().locator('tbody tr');
  await expect(last.nth(0).getByRole('cell').last()).toHaveText('10.92 s');
  await expect(last.nth(1).getByRole('cell').last()).toHaveText('Did not count');
  await expect(last.nth(2).getByRole('cell').last()).toHaveText('140');
});

test('deleting all results takes the stars and the path along', async ({ page }) => {
  await drawRarely(page);
  await visitWith(page, { 'best-runs': [bestRun('ramp-run', 9.7)] });
  await expect(link(page)).not.toHaveAccessibleName(/0 of/);
  await page.getByRole('button', { name: 'Results' }).click();
  await page.getByRole('button', { name: 'Delete all results' }).click();
  await tabTo(page, 'Yes, delete');
  await page.keyboard.press('Enter');
  await expect(page.getByText('No results yet.')).toBeFocused();
  await page.reload();
  await expect(link(page)).toHaveAccessibleName(/0 of/);
});
