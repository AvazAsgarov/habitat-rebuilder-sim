/** What a mistake costs is one number, wherever the page says it. The referee of the test makes it up. */
import type { Page } from '@playwright/test';
import { side } from '../../src/ui/logic/testing';
import { makeUp } from './made-up';
import { display, pauseMenu, startMatch } from './pages';
import { expect, test } from './problems';
import { visitWith } from './visit';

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
