/** A match for a step of the path that ends without it says what was missing, and what to do before. */
import type { Page } from '@playwright/test';
import type { MatchResult } from '../../src/modes/types';
import { ROBOTS } from '../../src/robots';
import { matchResult, robotStatus, side, trees, type Counts } from '../../src/ui/logic/testing';
import { display, expectAboveButtons, hintLine, resultPage } from './pages';
import { playFor } from './play-for';
import { expect, test } from './problems';
import { pressUntil } from './quiet-keys';

const missing = (page: Page) => resultPage(page).locator('.not-yet');

const ended = (counts: Counts, change: Partial<MatchResult> = {}): MatchResult =>
  matchResult({ ...side('blue', counts), ...change });

/** Reads what was missing without scrolling, and the buttons cover nothing of it. */
async function expectMissing(page: Page, title: string, text: string | RegExp): Promise<void> {
  await expect(missing(page).getByRole('heading')).toHaveText(`Not yet: ${title}`);
  await expect(missing(page).locator('p')).toHaveText(text);
  await expect(resultPage(page).locator('.next-step')).toHaveCount(1);
  await expectAboveButtons(page, missing(page));
}

for (const [width, height] of [
  [1280, 720],
  [640, 360],
] as const) {
  test.describe(`at ${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });

    test('a match without a penalty goes on after the tree, to the end', async ({ page }) => {
      const say = await playFor(page, 'clean-match');
      await expect(hintLine(page)).toHaveText('Build a tree. Get no penalty until 0:00.');
      await say({ status: { scores: { blue: side('blue', trees(1)).score } } });
      await expect(hintLine(page)).toHaveText('Now no penalty, nothing loose or held at 0:00.');
      const loose = trees(1, { 'P-LOOSE': 1 });
      await say({ status: { scores: { blue: side('blue', loose).score } } });
      await expect(hintLine(page)).toHaveText('A piece lies loose on your side. Put it away.');

      await say({ result: ended(loose, { seconds: 39 }) });
      const title = 'Play without a penalty';
      await expectMissing(page, title, 'It ended 2:21 too early. Penalty: Loose piece.');
      await pressUntil(page, 'Enter', () => expect(display(page)).toBeVisible({ timeout: 500 }));
    });

    test('a drill says which stars the step needs', async ({ page }) => {
      const say = await playFor(page, 'two-stars');
      const drill = { value: 12.5, stars: 1, because: 'You stood still for 1.4 s.' } as const;
      await say({ result: ended({}, { modeId: 'ramp-run', seconds: 30, drill }) });
      await expectMissing(page, 'Two stars in every drill', /^2 stars: \d+\.\d s or less\.$/);
    });

    test('a match against a bot that nobody won', async ({ page }) => {
      const say = await playFor(page, 'beat-rookie');
      await expect(hintLine(page)).toHaveText('Get more points than Rookie.');
      const { score, log } = side('red', trees(1));
      const opponent = {
        robotId: ROBOTS[0]!.id,
        skill: 'rookie',
        team: 'red',
        score,
        log,
      } as const;
      await say({ result: ended(trees(1), { modeId: 'bot-match', opponent }) });
      await expectMissing(page, 'Beat Rookie', /^A draw is not enough\. Try for 2 trees\.$/);
    });

    test('a match against a bot that it won by far', async ({ page }) => {
      const say = await playFor(page, 'beat-champion');
      const { score, log } = side('red', trees(8));
      const opponent = {
        robotId: ROBOTS[0]!.id,
        skill: 'champion',
        team: 'red',
        score,
        log,
      } as const;
      const own = side('blue', { 'P-FIELD': 1, 'P-LOOSE': 4, 'P-HIT': 2 });
      await say({ result: ended({}, { modeId: 'bot-match', opponent, ...own }) });
      const text = /^Champion had 1820 more\. .+\.$/;
      await expectMissing(page, 'Beat Champion', text);
    });

    test('a match against a bot that was stopped', async ({ page }) => {
      const say = await playFor(page, 'beat-rookie');
      const { score, log } = side('red', trees(1));
      const opponent = {
        robotId: ROBOTS[0]!.id,
        skill: 'rookie',
        team: 'red',
        score,
        log,
      } as const;
      await say({ result: ended({}, { modeId: 'bot-match', opponent, seconds: 60 }) });
      await expectMissing(page, 'Beat Rookie', 'It ended 2:00 too early.');
      await expect(resultPage(page).getByText('No winner')).toHaveCount(0);
    });
  });
}

test('a cone in the hand is not a first block', async ({ page }) => {
  const say = await playFor(page, 'first-block');
  const robot = robotStatus({ gripClosed: true, carrying: 1, cones: 1 });
  await say({ status: { robot } });
  await expect(hintLine(page)).toHaveText('A block comes first. Put the cone back:2Space');
  await say({ status: { robot: { ...robot, toolPoint: [-1, 0.2, -1] } } });
  await expect(hintLine(page)).toHaveText('A block comes first. Take the cone back.');
  await say({ status: { robot: { ...robot, cones: 0, toolPoint: [-1, 0.2, -1] } } });
  await expect(hintLine(page)).toHaveText('Drive to a blue container and set it in:4Space3');

  await say({ result: ended({}, { seconds: 50 }) });
  await expectMissing(page, 'Place a block', 'No block stands flat in a container.');
});
