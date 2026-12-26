/**
 * The keys for the claws are also the keys that press a button. Whoever goes on playing for a
 * moment must not start the next match before anybody has seen the result of this one.
 */
import type { Locator, Page } from '@playwright/test';
import type { MatchResult } from '../../src/modes/types';
import type { Settings } from '../../src/progress/types';
import { ROBOTS } from '../../src/robots';
import { side, trees } from '../../src/ui/logic/testing';
import { makeUp, type MadeUp } from './made-up';
import { expect, test } from './problems';
import { holdClock } from './still-clock';
import { visitWith } from './visit';

const robotId = ROBOTS[0]!.id;
const FRIEND = {
  robotId: ROBOTS[1]!.id,
  level: 'easy',
  pace: null,
  camera: 'driver',
  facing: 'containers',
} as const;
const CLAWS = ['Space', 'Enter', 'NumpadEnter'];

const run: MatchResult = {
  ...{ modeId: 'solo-match', robotId, level: 'easy', pace: 'calm', team: 'blue' },
  ...{ seed: 1, treeValue: 140, seconds: 180, rewinds: 0, ...side('blue', trees(1)) },
};
const friend = { ...FRIEND, team: 'red', pace: 'calm', ...side('red', trees(2)) } as const;
const drill = { value: null, unit: 'seconds', better: 'lower', because: 'You lost a cone.' };
const nothing = { ...run, ...side('blue', {}), seconds: 30 };

interface Way {
  name: string;
  settings: Partial<Settings>;
  isForTwo?: boolean;
  result: MatchResult;
}
const WAYS: Way[] = [
  { name: 'one player', settings: { modeId: 'solo-match' }, result: run },
  {
    name: 'a drill',
    settings: { modeId: 'ramp-run' },
    result: { ...nothing, modeId: 'ramp-run', drill: { ...drill, stars: 0 } } as MatchResult,
  },
  {
    name: 'two friends',
    settings: { friend: FRIEND, keysChecked: ['friends-arrows'] },
    isForTwo: true,
    result: { ...run, modeId: 'friend-match', opponent: friend },
  },
];

const result = (page: Page) => page.getByLabel('Result', { exact: true });
const paused = (page: Page) => page.getByRole('dialog', { name: 'Paused' });

/** A match that runs, on a page whose clock stands still. */
async function play(
  page: Page,
  { settings, isForTwo }: Omit<Way, 'name' | 'result'>,
): Promise<(next: MadeUp) => Promise<void>> {
  if (isForTwo) await page.setViewportSize({ width: 960, height: 400 });
  await page.clock.install();
  const say = await makeUp(page);
  await visitWith(page, { settings: { quality: 'fast', robotId, ...settings } });
  if (isForTwo) await page.getByRole('button', { name: /^Two players/ }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
  await say({ status: { phase: 'running', countdown: 0, elapsed: 60, remaining: 42 } });
  await expect(page.getByRole('timer')).toHaveText('0:42');
  await holdClock(page);
  return say;
}

/** Lets the page draw itself. From here on its buttons count the time. */
const draw = (page: Page): Promise<void> => page.clock.runFor(100);

/** Presses every claw key in turn, one each 150 milliseconds, and `there` has to stay. */
async function hammer(page: Page, times: number, there: Locator): Promise<void> {
  for (let press = 0; press < times; press++) {
    await page.keyboard.press(CLAWS[press % CLAWS.length]!);
    await page.clock.fastForward(150);
    await expect(there, `after press ${press + 1}`).toBeVisible();
  }
}

for (const way of WAYS) {
  test(`${way.name}: no key from the end of the match reaches the result`, async ({ page }) => {
    const say = await play(page, way);
    await page.keyboard.down('Space');
    await say({ status: { phase: 'finished' }, result: way.result });
    // The clock stands still, so no picture of this page is drawn yet.
    await expect(result(page)).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(result(page)).toBeVisible();
    // A slow computer needs two seconds for the first picture of the page.
    await page.clock.fastForward(2000);
    await page.keyboard.press('NumpadEnter');
    await expect(result(page)).toBeVisible();
    await draw(page);
    await page.clock.fastForward(300);
    await page.keyboard.up('Space');
    await hammer(page, 8, result(page));
    // Now it is quiet for almost a second, then for a whole one.
    await page.clock.fastForward(800);
    await page.keyboard.press('Space');
    await expect(result(page)).toBeVisible();
    await page.clock.fastForward(1000);
    await page.keyboard.press('Enter');
    await expect(result(page)).toBeHidden({ timeout: 30_000 });
  });
}

// The break looks the same in a drill as in a match.
for (const way of WAYS.filter(({ name }) => name !== 'a drill')) {
  test(`${way.name}: a break that comes by itself lasts until somebody is back`, async ({
    page,
  }) => {
    await play(page, way);
    await page.evaluate(() => {
      document.hasFocus = () => false;
      window.dispatchEvent(new Event('blur'));
    });
    await expect(paused(page)).toBeVisible();
    await draw(page);
    await hammer(page, 5, paused(page));
    // Another window was in front for a while.
    await page.clock.fastForward(20_000);
    await page.evaluate(() => {
      document.hasFocus = () => true;
      window.dispatchEvent(new Event('focus'));
    });
    await hammer(page, 5, paused(page));
    await page.clock.fastForward(1000);
    await page.keyboard.press('Enter');
    await expect(paused(page)).toBeHidden();
  });
}

test('one of two friends takes a break, and the claw of the other one does not end it', async ({
  page,
}) => {
  await play(page, WAYS[2]!);
  await page.keyboard.press('Escape');
  await expect(paused(page)).toBeVisible();
  await draw(page);
  await hammer(page, 8, paused(page));
  await page.clock.fastForward(1000);
  await page.keyboard.press('Space');
  await expect(paused(page)).toBeHidden();
});
