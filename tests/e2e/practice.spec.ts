/** Going back makes a match practice. The player is told before, at the press and on the result. */
import type { Locator, Page } from '@playwright/test';
import type { MatchResult } from '../../src/modes/types';
import { SKILLS } from '../../src/progress/path';
import { ROBOTS } from '../../src/robots';
import { side, trees } from '../../src/ui/logic/testing';
import { makeUp, type MadeUp } from './made-up';
import { expect, test } from './problems';
import { result, visitWith } from './visit';

const display = (page: Page) => page.getByLabel('Match display');
const line = (page: Page) => display(page).locator('.message');
const end = (page: Page) => page.getByLabel('Result', { exact: true });

const finished = (
  count: number,
  rewinds: number,
  change: Partial<MatchResult> = {},
): MatchResult => ({
  ...{ modeId: 'solo-match', robotId: ROBOTS[0]!.id, level: 'easy', pace: 'calm', team: 'blue' },
  ...{ seed: 1, treeValue: 140, seconds: 100, rewinds, ...side('blue', trees(count)), ...change },
});

/** Everything before this step is done, and Enter starts it. */
async function playFor(page: Page, stepId: string): Promise<(next: MadeUp) => Promise<void>> {
  const say = await makeUp(page);
  const ids = SKILLS.map(({ id }) => id);
  await visitWith(page, { steps: ids.slice(0, ids.indexOf(stepId)) });
  await page.keyboard.press('Enter');
  await expect(display(page)).toBeVisible({ timeout: 30_000 });
  await say({ status: { phase: 'running', countdown: 0, elapsed: 20, remaining: 160 } });
  return say;
}

/** All the buttons are in view, and nothing covers these words. */
async function expectAboveButtons(page: Page, words: Locator): Promise<void> {
  await expect(words).toBeInViewport({ ratio: 1 });
  for (const button of await end(page).getByRole('button').all()) {
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  const text = (await words.boundingBox())!;
  const menu = (await end(page).locator('.menu').boundingBox())!;
  expect(text.y + text.height).toBeLessThanOrEqual(menu.y);
}

for (const [width, height] of [
  [1280, 720],
  [640, 360],
] as const) {
  test(`at ${width} x ${height} a step that needs a match without going back is lost, and every screen says so`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const say = await playFor(page, 'three-trees');
    await expect(line(page)).toHaveText('Build 3 trees. You have 0.');
    // Before the press.
    const keys = display(page).locator('.key-help');
    await expect(keys).toContainText('5 s back (practice)');
    await expect(keys).toBeInViewport({ ratio: 1 });

    // Right after it.
    await say({ status: { rewinds: 1 } });
    const plate = display(page).locator('.rewinds');
    await expect(plate).toHaveText('1 rewindPractice: no best score');
    await expect(plate).toBeInViewport({ ratio: 1 });
    await expect(line(page)).toHaveText('You went back. This step needs a new match:Esc');
    await expect(display(page).getByRole('status')).toHaveText(/^You went back\..*new match: Esc$/);

    // Three trees do nothing now, and the line does not count them.
    await say({ status: { scores: { blue: side('blue', trees(3)).score } } });
    await expect(display(page).getByText('420', { exact: true })).toBeVisible();
    await expect(line(page)).toHaveText('You went back. This step needs a new match:Esc');
    await expect(display(page).locator('.banner')).toBeHidden();

    await say({ result: finished(3, 1) });
    // One place says what the step was missing, and the note on practice does not say it again.
    const missing = end(page).locator('.not-yet');
    await expect(missing.getByRole('heading')).toHaveText('Not yet: Three trees in one match');
    await expect(missing.locator('p')).toHaveText('It counts only without going back.');
    const verdict = end(page).getByText('With rewinds it is practice, not a best score.');
    await expect(end(page).locator('.step-done')).toHaveCount(0);
    await expect(end(page).locator('.next-step')).toHaveCount(1);
    await expectAboveButtons(page, missing);
    await expectAboveButtons(page, verdict);

    // The next match is for the same step, and it is open again.
    await say({ status: { rewinds: 0, scores: { blue: side('blue', {}).score } } });
    await expect(async () => {
      await page.keyboard.press('Enter');
      await expect(display(page)).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 30_000 });
    await expect(line(page)).toHaveText('Build 3 trees. You have 0.');
    await expect(plate).toBeHidden();
  });
}

/** Pairs of plates that lie on each other. */
const overlaps = (page: Page) =>
  page.evaluate(() => {
    const plates = [...document.querySelectorAll('.match .plate, .match .message, .speed-line')]
      .map((plate) => ({ name: plate.className, box: plate.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0);
    return plates.flatMap(({ name, box }, i) =>
      plates
        .slice(i + 1)
        .filter(
          (other) =>
            Math.min(box.right, other.box.right) - Math.max(box.left, other.box.left) > 1 &&
            Math.min(box.bottom, other.box.bottom) - Math.max(box.top, other.box.top) > 1,
        )
        .map((other) => `${name} and ${other.name}`),
    );
  });

for (const [width, height] of [
  [1280, 720],
  [800, 600],
  [640, 360],
] as const) {
  test(`at ${width} x ${height} the plate about practice covers nothing, in any camera`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const say = await playFor(page, 'three-trees');
    await say({ status: { rewinds: 1 }, isSlow: true });
    await expect(page.locator('.speed-line')).toBeVisible({ timeout: 20_000 });
    for (const camera of ['Driver', 'Behind', 'Above', 'Claw']) {
      await expect(display(page).locator('.tools')).toContainText(`Camera: ${camera}`);
      await expect.poll(() => overlaps(page), camera).toEqual([]);
      await page.keyboard.press('KeyC');
    }
  });
}

for (const [width, height] of [
  [1366, 768],
  [640, 360],
] as const) {
  test(`at ${width} x ${height} the note on practice names the other step that was lost`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const say = await playFor(page, 'clean-match');
    const loose = side('blue', trees(3, { 'P-LOOSE': 1, 'P-WALL': 1 }));
    await say({ status: { rewinds: 1, scores: { blue: loose.score } } });
    // Going back wins over everything else that is wrong for the step.
    await expect(line(page)).toHaveText('You went back. This step needs a new match:Esc');
    await say({ result: finished(3, 1, { seconds: 180, ...loose }) });
    const missing = end(page).locator('.not-yet');
    await expect(missing.getByRole('heading')).toHaveText('Not yet: Play without a penalty');
    await expect(missing.locator('p')).toHaveText(
      'It counts only without going back. Penalties: Loose piece, Touching the wall.',
    );
    const verdict = end(page).getByText(
      'With rewinds it is practice, and "Three trees in one match" is not done.',
    );
    await expectAboveButtons(page, missing);
    await expectAboveButtons(page, verdict);
  });
}

test('a first tree counts, however often the player went back', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const say = await playFor(page, 'first-tree');
  const goal = 'Build a tree: two blocks and a cone on top.';
  await expect(line(page)).toHaveText(goal);
  await say({ status: { rewinds: 2 } });
  await expect(display(page).locator('.rewinds')).toHaveText('2 rewindsPractice: no best score');
  await expect(display(page).getByRole('status')).toHaveText('2 rewinds. Practice: no best score');
  await expect(line(page)).toHaveText(goal);
  await say({ status: { scores: { blue: side('blue', trees(1)).score } } });
  await expect(display(page).locator('.banner')).toHaveText('Step 4 done');

  // The longest thing to say: one step is done, and two others are not.
  await say({ result: finished(3, 2, { seconds: 180 }) });
  await expect(end(page).locator('.step-done')).toHaveText('Step 4 of 12 doneFinish a tree');
  await expectAboveButtons(
    page,
    end(page).getByText(
      'With rewinds it is practice, and "Play without a penalty" and "Three trees in one match" are not done.',
    ),
  );
});

for (const { name, results, verdict } of [
  {
    name: 'an older best',
    results: [result(190)],
    verdict: 'With rewinds it is practice. Your best stays 190.',
  },
  {
    name: 'no older best',
    results: [],
    verdict: 'With rewinds it is practice, not a best score.',
  },
]) {
  test(`a match without a step says the price as well, with ${name}`, async ({ page }) => {
    const say = await makeUp(page);
    await visitWith(page, {
      settings: { modeId: 'solo-match' },
      steps: SKILLS.map(({ id }) => id),
      results,
    });
    await page.getByRole('button', { name: /^Start/ }).click();
    await expect(display(page)).toBeVisible({ timeout: 30_000 });
    await say({ status: { rewinds: 1 } });
    await expect(display(page).locator('.rewinds')).toBeVisible();
    await expect(line(page)).toBeHidden();
    await say({ result: finished(7, 1) });
    await expect(end(page).getByText(verdict)).toBeVisible();
    // What to try next is still there: no step was lost.
    await expect(end(page).locator('.next-step')).toBeVisible();
  });
}

test('the pause names the price before the button is pressed', async ({ page }) => {
  await visitWith(page, { settings: { modeId: 'solo-match' } });
  await page.getByRole('button', { name: /^Start/ }).click();
  await expect(display(page)).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause.getByRole('button', { name: /^5 seconds back/ })).toContainText('Practice');
  await expect(pause.getByText('5 seconds back (practice: no best score)')).toBeVisible();
});
