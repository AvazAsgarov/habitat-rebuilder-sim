/** What a mistake costs is one number, wherever the page says it. The referee of the test makes it up. */
import type { Page } from '@playwright/test';
import { matchResult, side, trees } from '../../src/ui/logic/testing';
import { makeUp } from './made-up';
import { display, pauseMenu, resultPage, startMatch } from './pages';
import { expect, test } from './problems';
import { visitWith } from './visit';

const SIZES = [
  { width: 1366, height: 641 },
  { width: 640, height: 360 },
] as const;

/** Two loose pieces cost points only as long as they lie there. The crossing has been paid. */
const OWN = side('blue', { 'S-BLOCK1': 2, 'P-LOOSE': 2, 'P-CROSS': 1 });

const numbersIn = (page: Page, board: string): Promise<string[]> =>
  display(page)
    .locator(board)
    .locator('.score-number, .team-penalties')
    .evaluateAll((parts) => parts.map((part) => part.textContent!.replace(' penalties', '')));

for (const [modeId, board, penalties] of [
  ['solo-match', '.scoreboard:visible', 'Penalties'],
  ['free-practice', '.scoreboard:visible', 'Penalties'],
  ['bot-match', '.team-blue:visible', 'Your penalties'],
] as const) {
  test(`in ${modeId} board and pause count a loose piece as well`, async ({ page }) => {
    const say = await makeUp(page);
    await visitWith(page, { settings: { modeId } });
    await startMatch(page);
    const red = modeId === 'bot-match' ? { red: side('red', {}).score } : {};
    const scores = { blue: OWN.score, ...red };
    await say({ status: { phase: 'running', countdown: 0, elapsed: 60, scores } });
    // 20 points earned, minus all that is lost. The order on the board differs.
    await expect
      .poll(async () => (await numbersIn(page, board)).sort())
      .toEqual(['\u2212130', '\u2212150']);
    await page.keyboard.press('Escape');
    const facts = pauseMenu(page).locator('.facts');
    await expect(facts).toContainText(`${penalties} \u2212150`);
    await expect(facts).toContainText('\u2212130');
  });
}

for (const size of SIZES) {
  test(`at ${size.width} x ${size.height} the result says what was earned and what was lost`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const say = await makeUp(page);
    await visitWith(page, { settings: { modeId: 'solo-match' }, steps: ['bumper', 'first-block'] });
    await startMatch(page);
    await say({ status: { phase: 'finished' }, result: matchResult(twoMistakes) });
    const result = resultPage(page);
    await expect(result.getByText('150 earned, 100 lost')).toBeInViewport({ ratio: 1 });
    for (const name of [/^Next step/, 'Play again', 'All points', 'Home']) {
      await expect(result.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    }
    // Another tree still brings more than both mistakes cost.
    await expect(result.getByText('Try for 2 trees')).toBeAttached();
  });
}

const twoMistakes = side('blue', { ...trees(1), 'S-BLOCK1': 2, 'P-LOOSE': 1, 'P-HELD': 1 });

test('many small mistakes are the lesson, and without one nothing was lost', async ({ page }) => {
  const say = await makeUp(page);
  await visitWith(page, {
    settings: { modeId: 'solo-match' },
    steps: ['bumper', 'first-block', 'first-tree'],
  });
  await startMatch(page);
  const many = side('blue', { ...trees(1), 'P-LOOSE': 1, 'P-HELD': 1, 'P-CROSS': 2 });
  await say({ status: { phase: 'finished' }, result: matchResult(many) });
  const result = resultPage(page);
  await expect(result.getByText('140 earned, 200 lost')).toBeVisible();
  await expect(result.getByRole('heading', { name: 'Stay on your side' })).toBeVisible();
  await expect(result.getByText('This cost you 100 of the 200 that you lost.')).toBeVisible();

  await result.getByRole('button', { name: 'Play again' }).click();
  await say({ status: { phase: 'finished' }, result: matchResult(side('blue', trees(1))) });
  await expect(result.locator('.total')).toHaveText(/^140\s+points\s*$/);
});
