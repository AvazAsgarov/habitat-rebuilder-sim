import type { Locator, Page } from '@playwright/test';
import type { MatchResult, SessionStatus } from '../../src/modes/types';
import type { Settings } from '../../src/progress/types';
import { ROBOTS } from '../../src/robots';
import { event, side, trees, type Counts } from '../../src/ui/logic/testing';
import { makeUp, type MadeUp } from './made-up';
import { expect, test } from './problems';
import { holdClock, moveUntil } from './still-clock';
import { result as saved, visitWith } from './visit';

const [classBot, treeLifter] = ROBOTS;
const FRIEND = { robotId: treeLifter!.id, level: 'easy', pace: null, camera: 'driver' } as const;
/** Two halves need this much. The machines of GitHub draw fewer pixels in a low window. */
const WIDE = { width: 960, height: 400 };

const openTwo = (page: Page) => page.getByRole('button', { name: /^Two players/ }).click();
const half = (page: Page, name: 'Blue' | 'Red') =>
  page.getByLabel('Match display').getByRole('region', { name, exact: true });
const robotStatus = (team: 'blue' | 'red', more: object = {}): SessionStatus['robot'] => ({
  ...{ team, speed: 0, current: 0, toolPoint: [0, 0.4, 1.5], gripClosed: false },
  ...{ carrying: 0, cones: 0, rescueIn: null, isStuckOnBumper: false, wayOffCone: null },
  ...{ wayFree: null, loose: 0, ...more },
});

/** A match of two friends at 2:00. */
async function playTwo(
  page: Page,
  settings: Partial<Settings> = {},
): Promise<(next: MadeUp) => Promise<void>> {
  await page.setViewportSize(WIDE);
  const say = await makeUp(page);
  await visitWith(page, {
    settings: { quality: 'fast', keysChecked: true, friend: FRIEND, ...settings },
  });
  await openTwo(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
  await say({ status: { phase: 'running', countdown: 0, elapsed: 60, remaining: 120 } });
  await expect(page.getByRole('timer')).toHaveText('2:00');
  return say;
}

const resultOf = (blue: Counts, red: Counts): MatchResult => ({
  ...{ team: 'blue', seed: 1, modeId: 'friend-match', robotId: classBot!.id },
  ...{ level: 'easy', pace: 'calm', treeValue: 140, seconds: 180, rewinds: 0 },
  ...side('blue', blue),
  opponent: {
    ...side('red', red),
    team: 'red',
    robotId: FRIEND.robotId,
    level: 'easy',
    pace: 'calm',
  },
});

for (const [width, height] of [
  [1366, 768],
  [1024, 768],
  [1920, 1080],
] as const) {
  test(`at ${width} x ${height} the page for two needs no scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await visitWith(page, { settings: { quality: 'fast' } });
    await openTwo(page);
    for (const kind of ['Against each other', 'One robot together']) {
      await page.getByText(kind, { exact: true }).click();
      const last = kind === 'One robot together' ? page.getByText('back away') : null;
      for (const thing of [
        page.getByRole('img', { name: /keyboard/ }),
        page.getByRole('button', { name: /^Swap/ }),
        page.getByRole('button', { name: 'Start', exact: true }),
        ...(last ? [last] : []),
      ]) {
        await expect(thing).toBeInViewport({ ratio: 1 });
      }
    }
  });
}

test('each of the two chooses with the own keys, and both ready keys start the match @everywhere', async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await visitWith(page, { settings: { quality: 'fast', keysChecked: true, friend: FRIEND } });
  await openTwo(page);
  const robots = page.locator('.two-person .stepper strong');
  await expect(robots.nth(0)).toHaveText(classBot!.name);
  await page.keyboard.press('KeyD');
  await expect(robots.nth(0)).toHaveText(treeLifter!.name);
  await page.keyboard.press('ArrowLeft');
  await expect(robots.nth(1)).toHaveText(classBot!.name);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await expect(
    page.locator('[data-owner="red"]').getByRole('radio', { name: 'Medium' }),
  ).toBeChecked();
  await page.keyboard.press('Space');
  await expect(page.getByLabel('Match display')).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(half(page, 'Red')).toBeVisible({ timeout: 30_000 });
});

test('before the first match the two try their keys, and a lost key leads to other keys @everywhere', async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await visitWith(page, { settings: { quality: 'fast' } });
  await openTwo(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hold all lit keys' })).toBeVisible();
  const lit = page.locator('.keyboard .is-asked');
  const codes = (): Promise<string[]> =>
    lit.evaluateAll((keys) => keys.map((key) => (key as SVGElement).dataset.code!));

  // One key never arrives.
  const asked = await codes();
  for (const code of asked.slice(1)) await page.keyboard.down(code);
  for (const code of asked.slice(1)) await page.keyboard.up(code);
  await page.getByRole('button', { name: 'Some stay dark' }).click();
  await expect(page.getByRole('heading', { name: 'This keyboard loses' })).toBeVisible();
  await expect(page.locator('.keyboard .is-lost')).toHaveCount(1);
  await page.getByRole('button', { name: 'Try letters' }).click();

  // With the other keys all of them arrive.
  for (let step = 0; step < 3; step++) {
    const now = await codes();
    for (const code of now) await page.keyboard.down(code);
    for (const code of now) await page.keyboard.up(code);
  }
  await expect(page.getByRole('heading', { name: 'Every key arrives' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeFocused();
  // The keys have to be quiet first: somebody may still hold one.
  await page.waitForTimeout(1100);
  await page.keyboard.press('Enter');
  await expect(half(page, 'Red')).toContainText('I', { timeout: 30_000 });
  await page.reload();
  await openTwo(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(half(page, 'Blue'), 'one check is enough').toBeVisible({ timeout: 30_000 });
});

test('each half shows only what is about its own robot', async ({ page }) => {
  const say = await playTwo(page);
  await say({
    status: {
      robot: robotStatus('blue', { isStuckOnBumper: true }),
      friend: robotStatus('red', { carrying: 3 }),
    },
    events: [event('P-CROSS', { team: 'red' })],
  });
  await expect(half(page, 'Blue')).toContainText('Turn to face across the bumper');
  await expect(half(page, 'Red')).not.toContainText('Turn to face');
  await expect(half(page, 'Red').locator('.card')).toContainText('Crossing');
  await expect(half(page, 'Blue').locator('.card')).toHaveCount(0);
  await expect(half(page, 'Red').locator('.counter').first()).toContainText('Full');
  await expect(half(page, 'Blue').locator('.counter').first()).not.toContainText('Full');
});

test('in the pause both find their keys and their speed, and one window is wide enough', async ({
  page,
}) => {
  await playTwo(page);
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause.getByRole('img', { name: /keyboard/ })).toBeVisible();
  await expect(pause.getByRole('group', { name: 'Blue speed' })).toBeVisible();
  await expect(pause.getByRole('group', { name: 'Red speed' })).toBeVisible();
  await expect(pause.getByRole('button', { name: /5 seconds back/ })).toBeHidden();

  await page.setViewportSize({ width: 800, height: 600 });
  await expect(pause.getByText('Two halves need a wider window')).toBeVisible();
  await expect(pause.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await page.setViewportSize(WIDE);
  await pause.getByRole('button', { name: 'Continue' }).click();
  await expect(half(page, 'Blue')).toBeVisible();
  await page.setViewportSize({ width: 800, height: 600 });
  await expect(pause, 'the match waits for room').toBeVisible();
  // Nobody has to drive for this, so it needs no room.
  await pause.getByRole('button', { name: /^End and count/ }).click();
  await expect(pause).toBeHidden();
});

test('the result names the winner and waits until both hands are quiet', async ({ page }) => {
  await page.clock.install();
  const say = await playTwo(page);
  await holdClock(page);
  await say({
    status: { phase: 'finished' },
    result: resultOf(trees(1), trees(2, { 'P-HIT': 1 })),
  });
  const shown = page.getByRole('region', { name: 'Result' });
  await moveUntil(page, shown);
  await expect(shown.getByRole('heading', { level: 1 })).toHaveText(/^Red wins by/);
  await expect(shown.getByRole('region', { name: 'Blue' })).toContainText('No penalty');
  await expect(shown.getByRole('region', { name: 'Red' })).toContainText('Hitting the opponent');
  for (let press = 0; press < 12; press++) {
    await page.keyboard.press(press % 2 ? 'Enter' : 'Space');
    await page.clock.fastForward(150);
  }
  await expect(shown, 'both went on playing for a moment').toBeVisible();
  await page.clock.fastForward(1100);
  await shown.getByRole('button', { name: 'Swap sides' }).focus();
  await page.keyboard.press('Enter');
  await page.clock.resume();
  await expect(half(page, 'Blue')).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toContainText(
    `Blue: ${treeLifter!.name}`,
  );
});

test('the results name both teams of a match of two friends', async ({ page }) => {
  await visitWith(page, {
    results: [
      saved(300, {
        modeId: 'friend-match',
        opponent: { robotId: FRIEND.robotId, total: 480 },
      }),
      saved(200, { crew: true }),
    ],
  });
  await page.getByRole('button', { name: 'Results' }).click();
  const rows = page.getByRole('table').last().locator('tbody tr');
  await expect(rows.nth(0)).toContainText('Red beat Blue');
  // Both scores stand below "Score", or one of them reads like the penalties.
  const right = async (part: Locator) => {
    const { x, width } = (await part.boundingBox())!;
    return Math.round(x + width);
  };
  const heading = await right(page.getByRole('columnheader', { name: 'Score' }));
  const penalties = await right(page.getByRole('columnheader', { name: 'Penalties' }));
  for (const points of ['300', '480']) {
    const score = rows.nth(0).getByText(points, { exact: true });
    expect(await right(score)).toBeLessThanOrEqual(heading);
    expect((await score.boundingBox())!.x).toBeGreaterThanOrEqual(penalties);
  }
  await expect(page.getByText('Only matches that you play alone count here.')).toBeVisible();
  await expect(rows.nth(1)).toContainText('Two players, Solo match');
});

test('the settings lead to the keyboard check and back', async ({ page }) => {
  await visitWith(page, { settings: { quality: 'fast' } });
  await page.getByRole('button', { name: 'Settings' }).click();
  const link = page.getByRole('button', { name: 'Check the keyboard for two players' });
  await link.click();
  await expect(page.getByRole('heading', { name: 'Keyboard check' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(link).toBeFocused();
});
