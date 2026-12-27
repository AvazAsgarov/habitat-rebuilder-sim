/** Two people at one keyboard: their page, the check of the keys, the two halves and the result. */
import type { Page } from '@playwright/test';
import type { MatchResult } from '../../src/modes/types';
import type { Settings } from '../../src/progress/types';
import { ROBOTS } from '../../src/robots';
import {
  event,
  matchResult,
  robotStatus,
  side,
  trees,
  type Counts,
} from '../../src/ui/logic/testing';
import { drawRarely } from './draw-rarely';
import { pressTab, tabTo } from './keyboard';
import { makeUp, type Say } from './made-up';
import { clock, display, FIRST_PICTURE, pauseMenu, startMatch } from './pages';
import { expect, test } from './problems';
import { holdClock } from './still-clock';
import { FRIEND, result as saved, visitWith } from './visit';

const [classBot, treeLifter] = ROBOTS;
const CHECKED = ['friends-arrows'] as const;
/** Two halves need this much. The machines of GitHub draw fewer pixels in a low window. */
const WIDE = { width: 960, height: 400 };

/** Two halves need room, and in a narrower window "Start" waits for it. GitHub's window is narrow. */
async function openTwo(page: Page): Promise<void> {
  if (page.viewportSize()!.width < WIDE.width) await page.setViewportSize(WIDE);
  await page.getByRole('button', { name: /^Two players/ }).click();
}
const half = (page: Page, name: 'Blue' | 'Red') =>
  display(page).getByRole('region', { name, exact: true });

/** Both hold the keys that light up, all but the first few. */
async function holdLit(page: Page, lost = 0): Promise<void> {
  const lit = page.locator('.keyboard .is-asked:visible');
  const codes = await lit.evaluateAll((keys) =>
    keys.map((key) => (key as SVGElement).dataset.code!),
  );
  for (const code of codes.slice(lost)) await page.keyboard.down(code);
  for (const code of codes.slice(lost)) await page.keyboard.up(code);
}

/** One press at least: the check asks for it. */
async function walkTo(page: Page, name: string): Promise<void> {
  await pressTab(page);
  await tabTo(page, name);
}

/** A match of two friends at 2:00. */
async function playTwo(page: Page, settings: Partial<Settings> = {}): Promise<Say> {
  const say = await makeUp(page);
  await visitWith(page, {
    settings: { quality: 'fast', keysChecked: CHECKED, friend: FRIEND, ...settings },
  });
  await openTwo(page);
  await startMatch(page, page.getByRole('button', { name: 'Start', exact: true }));
  await say({ status: { phase: 'running', countdown: 0, elapsed: 60, remaining: 120 } });
  await expect(clock(page)).toHaveText('2:00');
  return say;
}

const resultOf = (blue: Counts, red: Counts): MatchResult =>
  matchResult({
    modeId: 'friend-match',
    ...side('blue', blue),
    opponent: { ...FRIEND, team: 'red', pace: 'calm', ...side('red', red) },
  });

for (const [width, height] of [
  [1366, 768],
  [1366, 641],
  [1024, 768],
  [1920, 1080],
] as const) {
  test(`at ${width} x ${height} the page for two needs no scrolling`, async ({ page }) => {
    await drawRarely(page);
    await page.setViewportSize({ width, height });
    await visitWith(page, { settings: { quality: 'fast' } });
    await openTwo(page);
    for (const kind of ['Against each other', 'One robot together']) {
      await page.getByText(kind, { exact: true }).click();
      const last = kind === 'One robot together' ? page.getByText('back away') : null;
      for (const thing of [
        page.getByRole('img', { name: /keyboard/ }),
        page.getByRole('button', { name: /^Swap/ }),
        page.locator('.row-keys').filter({ visible: true }).first(),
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
  await visitWith(page, { settings: { quality: 'fast', keysChecked: CHECKED, friend: FRIEND } });
  await openTwo(page);
  const robots = page.locator('.two-person .stepper strong');
  await expect(robots.nth(0)).toHaveText(classBot!.name);
  await page.keyboard.press('KeyD');
  await expect(robots.nth(0)).toHaveText(treeLifter!.name);
  await page.keyboard.press('ArrowLeft');
  await expect(robots.nth(1)).toHaveText(classBot!.name);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  const red = page.locator('[data-owner="red"]');
  await expect(red.getByRole('radio', { name: 'Medium' })).toBeChecked();
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(key);
  await expect(red.getByRole('radio', { name: 'Nursery' })).toBeChecked();
  const blue = page.locator('[data-owner="blue"]');
  await expect(blue.getByRole('radio', { name: 'Containers' })).toBeChecked();
  await page.keyboard.press('Space');
  await expect(display(page)).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(half(page, 'Red')).toBeVisible(FIRST_PICTURE);
});

test('a radio button that somebody reached with Tab keeps the arrow keys, after a click it does not', async ({
  page,
}) => {
  await visitWith(page, { settings: { quality: 'fast', keysChecked: CHECKED, friend: FRIEND } });
  await openTwo(page);
  const apart = page.getByRole('radio', { name: 'Against each other' });
  const together = page.getByRole('radio', { name: 'One robot together' });
  const right = page.locator('.two-person .stepper strong').nth(1);
  await expect(right).toHaveText(treeLifter!.name);
  await page.keyboard.press('Tab');
  await expect(apart).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(together).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await expect(apart).toBeChecked();
  await expect(right).toHaveText(treeLifter!.name);

  await page.getByText('Against each other').click();
  await page.keyboard.press('ArrowLeft');
  await expect(apart).toBeChecked();
  await expect(right).toHaveText(classBot!.name);
});

test('before the first match the two try their keys, and a lost key leads to other keys @everywhere', async ({
  page,
}) => {
  await visitWith(page, { settings: { quality: 'fast' } });
  await openTwo(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hold all lit keys' })).toBeVisible();
  // One key never arrives.
  await holdLit(page, 1);
  await page.getByRole('button', { name: 'Some stay dark' }).click();
  await expect(page.getByRole('heading', { name: 'This keyboard loses' })).toBeVisible();
  await expect(page.locator('.keyboard .is-lost')).toHaveCount(1);
  await page.getByRole('button', { name: 'Try letters' }).click();

  // With the other keys all of them arrive.
  for (let step = 0; step < 3; step++) await holdLit(page);
  await expect(page.getByRole('heading', { name: 'Every key arrives' })).toBeVisible();
  // Their claws are still on these keys, so nothing starts before somebody chooses the button.
  for (const code of ['Enter', 'Space', 'KeyP']) await page.keyboard.press(code);
  await page.waitForTimeout(1100);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Every key arrives' })).toBeVisible();
  await walkTo(page, 'Start');
  await page.keyboard.press('Enter');
  await expect(half(page, 'Red')).toContainText('I', FIRST_PICTURE);
  await page.reload();
  await openTwo(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(half(page, 'Blue'), 'one check is enough').toBeVisible(FIRST_PICTURE);
});

test('after a click with the mouse no key of the check presses that button', async ({ page }) => {
  await visitWith(page, { settings: { quality: 'fast' } });
  await openTwo(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const grips = async (): Promise<void> => {
    for (const code of ['Enter', 'Space', 'ArrowRight']) await page.keyboard.press(code);
  };
  await holdLit(page, 1);
  await page.getByRole('button', { name: 'Some stay dark' }).click();
  // The other one of the two is still pressing keys.
  const lost = page.getByRole('heading', { name: 'This keyboard loses' });
  await grips();
  await page.waitForTimeout(1100);
  await grips();
  await expect(lost).toBeVisible();
  await page.getByRole('button', { name: 'Once more' }).click();
  await expect(lost).toBeHidden();
  for (let step = 0; step < 3; step++) {
    await expect(page.locator('.check-steps .is-done')).toHaveCount(step);
    await holdLit(page);
  }
  await expect(page.getByRole('heading', { name: 'Every key arrives' })).toBeVisible();
});

test('a button of the check that somebody reached with Tab answers the keyboard', async ({
  page,
}) => {
  await visitWith(page, { settings: { quality: 'fast' } });
  await openTwo(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hold all lit keys' })).toBeVisible();
  await holdLit(page, 1);
  await walkTo(page, 'Some stay dark');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'This keyboard loses' })).toBeVisible();
  // These are other buttons, and nobody has come to one of them yet.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(page.getByRole('heading', { name: 'This keyboard loses' })).toBeVisible();
  await walkTo(page, 'Once more');
  await page.keyboard.press('Space');
  await walkTo(page, 'Skip');
  // The button takes only the keys that press it. The check still hears all others.
  await page.keyboard.down('KeyW');
  await expect(page.locator('.is-asked[data-code="KeyW"]')).toHaveClass(/is-down/);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('Space');
  await expect(half(page, 'Blue')).toBeVisible(FIRST_PICTURE);
});

test('whoever has walked with Tab and then tries the keys presses no button with them', async ({
  page,
}) => {
  await visitWith(page, { settings: { quality: 'fast' } });
  await openTwo(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const task = page.getByRole('heading', { name: 'Hold all lit keys' });
  await expect(task).toBeVisible();
  const done = page.locator('.key-check:visible .is-done');
  const lit = page.locator('.keyboard .is-asked:visible');
  const codes = (): Promise<string[]> =>
    lit.evaluateAll((keys) => keys.map((key) => (key as SVGElement).dataset.code!));
  // `Space` comes first: at that moment it could still mean the button.
  const holdAll = async (): Promise<void> => {
    const all = (await codes()).sort((one, other) => +(other === 'Space') - +(one === 'Space'));
    for (const code of all) await page.keyboard.down(code);
    for (const code of all.reverse()) await page.keyboard.up(code);
  };
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Some stay dark' })).toBeFocused();
  await holdAll();
  await expect(done).toHaveCount(1);
  await walkTo(page, 'Skip');
  await holdAll();
  await expect(done).toHaveCount(2);
  await expect(task).toBeVisible();

  // Chosen with an arrow key: after that `Space` belongs to the check again.
  for (let step = 0; step < 6; step++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => document.activeElement?.matches('.key-check input'))) break;
  }
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.is-asked[data-code="KeyI"]:visible')).toHaveCount(1);
  await page.keyboard.down('Space');
  await expect(page.locator('.is-asked[data-code="Space"]:visible')).toHaveClass(/is-down/);
  await page.keyboard.up('Space');
});

test('a key that somebody lets go while the page speaks of lost keys is up in the next try', async ({
  page,
}) => {
  await visitWith(page, { settings: { quality: 'fast' } });
  await openTwo(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyA');
  await page.getByRole('button', { name: 'Some stay dark' }).click();
  await expect(page.getByRole('heading', { name: 'This keyboard loses' })).toBeVisible();
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyA');
  await page.getByRole('button', { name: 'Once more' }).click();
  await expect(page.locator('.is-asked[data-code="KeyW"]:visible')).toHaveCount(1);
  await expect(page.locator('.keyboard .is-down:visible')).toHaveCount(0);
});

test('when both sets lose a key the page says what helps, and a crew has a check of its own', async ({
  page,
}) => {
  await visitWith(page, { settings: { quality: 'fast' } });
  await openTwo(page);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await holdLit(page, 1);
  await page.getByRole('button', { name: 'Some stay dark' }).click();
  await expect(page.getByText('What helps:')).toBeHidden();
  await page.getByRole('button', { name: 'Try letters' }).click();
  await holdLit(page, 1);
  await page.getByRole('button', { name: 'Some stay dark' }).click();
  await expect(page.getByText('What helps: a second keyboard on USB. Or share one')).toBeVisible();
  // The match must not start under the hands of somebody who still grips.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(page.getByText('What helps:')).toBeVisible();
  await page.getByRole('button', { name: 'Play with letters' }).click();
  await expect(half(page, 'Blue')).toBeVisible(FIRST_PICTURE);
  await page.reload();
  await openTwo(page);
  await page.getByText('One robot together', { exact: true }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Hold all lit keys' })).toBeVisible();
});

test('the check in the pause ends, and leaves the other keys to the browser', async ({ page }) => {
  await page.clock.install();
  await playTwo(page);
  // A slow machine needs longer from one step to the next than the keys have to be quiet.
  await holdClock(page);
  await page.keyboard.press('Escape');
  const pause = pauseMenu(page);
  await expect(pause).toBeVisible();
  // The keys have to be quiet first: the pause may have come by surprise.
  await page.clock.runFor(100);
  await page.clock.fastForward(1000);
  const tab = pause.getByRole('tab', { name: 'Keyboard check' });
  await tab.click();
  await expect(pause.getByRole('heading', { name: 'Hold all lit keys' })).toBeVisible();
  // Of the page and of the browser: only keys of the two are taken away from them.
  const taken = await page.evaluate(() => {
    const isTaken = (code: string, more: object = {}): boolean =>
      !document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...more }),
      );
    const free = [isTaken('F5'), isTaken('F11'), isTaken('KeyR', { ctrlKey: true })];
    return { free, own: [isTaken('Space'), isTaken('KeyW', { ctrlKey: true })] };
  });
  expect(taken).toEqual({ free: [false, false, false], own: [true, true] });
  await tab.click();
  for (let step = 0; step < 3; step++) await holdLit(page);
  await expect(pause.getByRole('heading', { name: 'Every key arrives' })).toBeVisible();
  await page.keyboard.press('Enter');
  await pause.getByRole('button', { name: 'Done' }).click();
  // Now this button answers the keys, but only when those of the check are quiet.
  await expect(pause.getByRole('button', { name: 'Continue' })).toBeFocused();
  // However long a slow computer needs for its next picture: nobody has seen the page before.
  await page.clock.fastForward(5000);
  await page.keyboard.press('Enter');
  await expect(pause).toBeVisible();
  await page.clock.runFor(100);
  await page.clock.fastForward(900);
  await page.keyboard.press('Enter');
  await expect(pause).toBeVisible();
  await page.clock.fastForward(1000);
  await page.keyboard.press('Enter');
  await expect(pause).toBeHidden();
});

test('in a low window the check of a crew in the pause begins with all its keys in view', async ({
  page,
}) => {
  await visitWith(page, {
    settings: { quality: 'fast', keysChecked: ['crew-arrows'], crew: true, driver: 'right' },
  });
  await openTwo(page);
  // One picture for both of them needs less room.
  await page.setViewportSize({ width: 640, height: 360 });
  await startMatch(page, page.getByRole('button', { name: 'Start', exact: true }));
  await page.keyboard.press('Escape');
  const pause = pauseMenu(page);
  await expect(pause.getByText('Only in the pause: 5 seconds back')).toBeVisible();
  await pause.getByRole('tab', { name: 'Keyboard check' }).click();
  await expect(pause.getByRole('heading', { name: 'Hold all lit keys' })).toBeInViewport({
    ratio: 1,
  });
  for (const key of await pause.locator('.keyboard .is-asked').all()) {
    await expect(key).toBeInViewport({ ratio: 1 });
  }
  await expect(pause.getByRole('button', { name: 'Some stay dark' })).toBeInViewport();
});

test('each half shows only what is about its own robot', async ({ page }) => {
  const say = await playTwo(page);
  const toolPoint = [0, 0.4, 1.5] as const;
  await say({
    status: {
      robot: robotStatus({ toolPoint, isStuckOnBumper: true }),
      friend: robotStatus({ team: 'red', toolPoint, carrying: 3 }),
    },
    events: [event('P-CROSS', { team: 'red' })],
  });
  await expect(half(page, 'Blue')).toContainText('Turn to face across the bumper');
  await expect(half(page, 'Red')).not.toContainText('Turn to face');
  await expect(half(page, 'Red').locator('.card')).toContainText('Crossing');
  await expect(half(page, 'Blue').locator('.card')).toHaveCount(0);
  await expect(half(page, 'Red').locator('.counter').first()).toContainText('Full');
  await expect(half(page, 'Blue').locator('.counter').first()).not.toContainText('Full');
  // Each reads the key of its own rescue.
  await say({
    status: {
      robot: robotStatus({ toolPoint }),
      friend: robotStatus({ team: 'red', toolPoint, hasFallen: true }),
    },
  });
  await expect(half(page, 'Blue')).not.toContainText('fallen over');
  await expect(half(page, 'Red')).toContainText(
    /Your robot has fallen over\. Hold .+ to lift it up \(\u221250\)\./,
  );
  // Blue holds Ctrl by mistake, and Red still finds the penalties.
  const list = half(page, 'Red').getByRole('heading', { name: 'Penalty list' });
  await expect(list).toBeHidden();
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyL');
  await page.keyboard.up('Control');
  await expect(list).toBeVisible();
});

test('in the pause both find their keys and their speed, and one window is wide enough', async ({
  page,
}) => {
  await playTwo(page);
  await page.keyboard.press('Escape');
  const pause = pauseMenu(page);
  await expect(pause.getByRole('img', { name: /keyboard/ })).toBeVisible();
  await expect(pause.getByRole('group', { name: 'Blue speed' })).toBeVisible();
  await expect(pause.getByRole('group', { name: 'Red speed' })).toBeVisible();
  await expect(pause.getByRole('button', { name: /5 seconds back/ })).toBeHidden();

  await page.setViewportSize({ width: 800, height: 600 });
  await expect(pause.getByText('Make the window wider, or zoom out')).toBeVisible();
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

test('both begin with the speed that one of them knows, and a difference is in view', async ({
  page,
}) => {
  await visitWith(page, { settings: { quality: 'fast', keysChecked: CHECKED, pace: 'full' } });
  await openTwo(page);
  const speedOf = (owner: 'blue' | 'red', name: string) =>
    page.locator(`[data-owner="${owner}"]`).getByRole('radio', { name, exact: true });
  await expect(speedOf('blue', 'Full')).toBeChecked();
  await expect(speedOf('red', 'Full')).toBeChecked();
  const heads = page.locator('.two-head');
  await expect(heads.nth(1)).not.toContainText('speed');

  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowLeft']) {
    await page.keyboard.press(key);
  }
  await expect(speedOf('red', 'Calm')).toBeChecked();
  await expect(speedOf('blue', 'Full')).toBeChecked();
  await expect(heads.nth(0)).toHaveText('Bluehas Full speed');
  await expect(heads.nth(1)).toHaveText('Redhas Calm speed');
  // It is in view also where the page has no room for more than a name.
  await expect(heads.nth(1).getByText('has Calm speed')).toBeInViewport({ ratio: 1 });
});

test('the result names the winner and waits until both hands are quiet', async ({ page }) => {
  await page.clock.install();
  const say = await playTwo(page);
  await holdClock(page);
  await say({
    status: { phase: 'finished' },
    result: { ...resultOf(trees(1), trees(2, { 'P-HIT': 1 })), pace: 'full' },
  });
  const shown = page.getByRole('region', { name: 'Result' });
  await expect(shown).toBeVisible();
  // The first picture of the page: from here on its buttons count the time.
  await page.clock.runFor(100);
  await expect(shown.getByRole('heading', { level: 1 })).toHaveText(/^Red wins by/);
  await expect(shown.getByRole('region', { name: 'Blue' })).toContainText('No penalty');
  await expect(shown.getByRole('region', { name: 'Red' })).toContainText('Hitting the opponent');
  // Whoever compares the scores has to know that the two did not drive equally fast.
  await expect(shown.getByRole('region', { name: 'Blue' })).toContainText('Easy, full speed');
  await expect(shown.getByRole('region', { name: 'Red' })).toContainText('Easy, calm speed');
  for (let press = 0; press < 12; press++) {
    await page.keyboard.press(press % 2 ? 'Enter' : 'Space');
    await page.clock.fastForward(150);
  }
  await expect(shown, 'both went on playing for a moment').toBeVisible();
  await page.clock.fastForward(1100);
  await shown.getByRole('button', { name: 'Swap sides' }).focus();
  await page.keyboard.press('Enter');
  await page.clock.resume();
  await expect(half(page, 'Blue')).toBeVisible(FIRST_PICTURE);
  await page.keyboard.press('Escape');
  await expect(pauseMenu(page)).toContainText(`Blue: ${treeLifter!.name}`);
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
  // Both scores stand below "Score", or one of them reads like the penalties. The page is still
  // sliding in, so all places have to be of the same moment.
  const { heading, penalties, scores } = await page
    .getByRole('table')
    .last()
    .evaluate((table) => {
      const place = (text: string) => {
        const parts = [...table.querySelectorAll('th, td, td *')];
        const { left, right } = parts
          .filter((part) => part.textContent === text)
          .at(-1)!
          .getBoundingClientRect();
        return { left: Math.round(left), right: Math.round(right) };
      };
      return {
        ...{ heading: place('Score'), penalties: place('Penalties') },
        scores: ['300', '480'].map(place),
      };
    });
  for (const score of scores) {
    expect(score.right).toBeLessThanOrEqual(heading.right);
    expect(score.left).toBeGreaterThanOrEqual(penalties.right);
    expect(score.right).toBeGreaterThan(score.left);
  }
  await expect(page.getByText('Only matches that you play alone count here.')).toBeVisible();
  await expect(rows.nth(1)).toContainText('Two players, Solo match');
});

for (const way of ['Back', 'Skip'])
  test(`after a click on "${way}" in the keyboard check the first ready key means ready`, async ({
    page,
  }) => {
    await visitWith(page, { settings: { quality: 'fast', keysChecked: CHECKED, friend: FRIEND } });
    await openTwo(page);
    const ready = page.locator('.ready').first();
    await page.getByRole('button', { name: 'Check the keyboard' }).click();
    await page.getByRole('button', { name: way, exact: true }).click();
    await expect(ready).toBeVisible();
    await page.keyboard.press('Space');
    await expect(ready).toHaveAttribute('aria-pressed', 'true');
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
