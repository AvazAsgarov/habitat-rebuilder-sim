/** The day of a tournament: its page before, between and after the matches, and the way back to it. */
import type { Page } from '@playwright/test';
import {
  begin,
  nextMatch,
  rivalOf,
  start,
  tableOf,
  type OtherMatch,
  type Tournament,
} from '../../src/modes/tournament';
import { endingOf, OWN, playNext } from '../../src/modes/tournament/testing';
import type { MatchResult } from '../../src/modes/types';
import type { Settings } from '../../src/progress/types';
import { side, trees, type Counts } from '../../src/ui/logic/testing';
import { stakes } from '../../src/ui/logic/tournament-words';
import { tabTo } from './keyboard';
import { makeUp } from './made-up';
import {
  display,
  expectAboveButtons,
  FIRST_PICTURE,
  matchBegins,
  pauseMenu,
  resultPage,
} from './pages';
import { expect, test } from './problems';
import { pressUntil } from './quiet-keys';
import { visitWith } from './visit';

const NEW = begin(2027, OWN);
const MID = [
  { points: 280, rivalPoints: 140 },
  { points: -90, rivalPoints: 280, penalties: { 'P-LOOSE': 3 } },
].reduce(playNext, NEW);
const OVER = [260, 330, 140].reduce((day, points) => playNext(day, { points }), MID);

const settings: Partial<Settings> = { quality: 'fast', robotId: OWN.robotId };
const door = (page: Page) => page.getByRole('button', { name: /^Tournament/ });
const heading = (page: Page) => page.getByRole('heading', { name: 'Tournament', exact: true });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const matches = (page: Page) => page.getByRole('list', { name: 'Matches' }).locator('.round');
const row = (page: Page, team: string) =>
  page.getByRole('table', { name: 'Table' }).getByRole('row', { name: team });

async function open(page: Page, tournament: Tournament, more: Partial<Settings> = {}) {
  await visitWith(page, { settings: { ...settings, ...more }, tournament });
  await door(page).click();
  await expect(heading(page)).toBeVisible();
}

/** The next match of this day, with a bill that adds up. */
function ended(day: Tournament, own: Counts, other: Counts): MatchResult {
  const match = endingOf(day, { points: 0 });
  const opponent = { ...match.opponent!, ...side('red', other) };
  return { ...match, ...side('blue', own), opponent } as MatchResult;
}

test('from the first match to the table with the keyboard alone, and it is there tomorrow', async ({
  page,
}) => {
  const say = await makeUp(page);
  await visitWith(page, { settings, tournament: NEW });
  await expect(door(page)).toHaveText('Tournament');
  await door(page).focus();
  await page.keyboard.press('Enter');
  const { rival } = nextMatch(NEW)!;
  await expect(heading(page), 'the page is read from its top').toBeFocused();
  await expect(page.getByRole('heading', { name: rival.name })).toBeVisible();
  await tabTo(page, /^Start match 1/);
  await page.keyboard.press('Enter');

  await expect(display(page).getByRole('group', { name: rival.name })).toBeVisible(FIRST_PICTURE);
  await say({ status: { phase: 'countdown', countdown: 3 } });
  await expect(display(page).getByText('Match 1 of 5')).toBeVisible();
  await say({
    status: { phase: 'finished', countdown: 0, elapsed: 180, remaining: 0 },
    result: ended(NEW, trees(2), trees(1)),
  });
  // Here nobody is "the bot".
  await expect(resultPage(page)).toContainText(`Finished trees: you 2, ${rival.name} 1.`);
  await expect(resultPage(page)).not.toContainText(/\bbot\b/i);
  await expect(button(page, 'Play again')).toBeHidden();
  await expect(button(page, 'Home')).toBeHidden();
  // The page takes no key for a moment after a match.
  await pressUntil(page, 'Enter', () => expect(heading(page)).toBeVisible({ timeout: 500 }));

  await expect(matches(page).first()).toContainText('280 to 140');
  await expect(matches(page).first()).toContainText('Won');
  await expect(row(page, 'You')).toContainText('280');
  await expect(row(page, rival.name)).toContainText('140');
  await expect(heading(page)).toBeFocused();
  const [[one, other]] = NEW.rounds[0]!.others as [OtherMatch, OtherMatch];
  const line = `${rivalOf(one.team)!.name} ${one.points} to ${other.points}`;
  await expect(page.locator('.day-others')).toContainText(line);
  await expect(button(page, 'Start match 2')).toBeVisible();
  await page.reload();
  await expect(door(page)).toContainText('2 of 5');
});

for (const [width, height, textSize] of [
  // The window of a browser on a notebook with 1366 x 768.
  [1366, 641, 'normal'],
  [1366, 641, 'largest'],
  [640, 360, 'normal'],
  [640, 360, 'largest'],
] as const) {
  test(`at ${width} x ${height} with ${textSize} text a great first match with many steps pushes no button away`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const say = await makeUp(page);
    await open(page, NEW, { textSize });
    await button(page, 'Start match 1').click();
    await matchBegins(page);
    await say({
      status: { phase: 'finished', elapsed: 180, remaining: 0 },
      result: ended(NEW, trees(3), trees(1)),
    });
    // The names of so many steps may need a scroll in a small window. Their numbers do not.
    const steps = resultPage(page).getByRole('heading', { name: /^Steps (\d+, ){4,}/ });
    await expectAboveButtons(page, steps);
  });
}

test('a match that is left does not count, and the table says so', async ({ page }) => {
  await makeUp(page);
  await open(page, MID);
  await button(page, 'Start match 3').click();
  await matchBegins(page);
  const pause = pauseMenu(page);
  await pressUntil(page, 'Escape', () => expect(pause).toBeVisible({ timeout: 500 }));
  const { name } = nextMatch(MID)!.rival;
  await expect(pause).toContainText(`against ${name}`);
  await expect(pause).toContainText(new RegExp(`You\\s*0\\s*${name}\\s*0`));
  await expect(button(page, /End and count/)).toBeHidden();
  await expect(button(page, 'Start again')).toBeHidden();
  await expect(pause).toContainText('begins again, with other pieces');
  await button(page, 'Leave').click();
  await expect(heading(page)).toBeVisible();
  await expect(page.getByText('You left a match once.')).toBeVisible();
  await expect(button(page, 'Start match 3')).toBeVisible();
});

test('with another robot it asks: go on with the first one, or begin again', async ({ page }) => {
  await open(page, MID, { robotId: 'roller-tube' });
  await expect(page.getByText('You began with Tree Lifter')).toBeVisible();
  await expect(button(page, 'Go on with Tree Lifter')).toBeVisible();
  await button(page, 'New tournament with Roller Tube').click();
  await expect(button(page, 'Start match 1')).toBeFocused();
  await expect(page.getByRole('table', { name: 'Table' })).toBeHidden();
  await expect(page.getByRole('group', { name: 'Your robot' })).toContainText('Roller Tube');
});

test('two on one robot check the keys of a crew, and only once', async ({ page }) => {
  // Two friends hold other keys, so their check says nothing about these two.
  await visitWith(page, { settings: { ...settings, keysChecked: ['friends-arrows'] } });
  await door(page).click();
  await page.getByText('Two, one robot').click();
  await button(page, 'Start match 1').click();
  await expect(page.getByRole('heading', { name: 'Keyboard check' })).toBeVisible();
  await button(page, 'Skip').click();
  await matchBegins(page);
  await page.keyboard.press('Escape');
  await expect(pauseMenu(page)).toBeVisible();
  await page.reload();
  await door(page).click();
  await button(page, 'Start match 1').click();
  await matchBegins(page);
});

test('a new tournament in the middle of one asks before it deletes the table', async ({ page }) => {
  await open(page, MID);
  await button(page, 'New tournament').click();
  await expect(button(page, 'No, go on')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(row(page, 'You')).toBeVisible();
  await button(page, 'New tournament').click();
  await button(page, 'Yes, new teams').click();
  await expect(button(page, 'Start match 1')).toBeFocused();
});

test('in the end it says the place, how steady it was, and what to practise', async ({ page }) => {
  // A tiny window has no room for every sentence.
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page, OVER);
  await expect(page.getByRole('heading', { name: /^(Shared )?\d.. of 6$/ })).toBeVisible();
  await expect(page.getByText('You won 4 of 5, but points decide, not wins.')).toBeVisible();
  await expect(page.getByText('Your matches brought \u221290 to 330.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Leave no loose piece behind' })).toBeVisible();
  await button(page, /^Practise/).click();
  await matchBegins(page);
  await expect(page.locator('.duel')).toBeHidden();
});

test('before the last match it says what to do better and who is within reach', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const last = [280, 280].reduce((day, points) => playNext(day, { points }), MID);
  await open(page, last);
  await expect(page.getByText('Last match')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Leave no loose piece behind' })).toBeVisible();
  await expect(page.getByText(stakes(tableOf(last)))).toBeVisible();
});

test('the average can be read, also when it lies near the top', async ({ page }) => {
  const steady = [280, 270, 280, 270, 280].reduce((day, points) => playNext(day, { points }), NEW);
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page, steady);
  const label = (await page.getByText('Average 276').boundingBox())!;
  // Whatever is higher than this box is cut off.
  expect(label.y).toBeGreaterThanOrEqual((await page.locator('.day-main').boundingBox())!.y);
});

test('a match that another tab has played appears in the table', async ({ page, context }) => {
  await open(page, MID);
  const other = await context.newPage();
  await other.goto('/');
  await other.evaluate(
    (data) =>
      localStorage.setItem('habitat-rebuilder:tournament', JSON.stringify({ version: 1, data })),
    playNext(start(MID), { points: 410 }),
  );
  await expect(matches(page).nth(2)).toContainText('410');
  await expect(button(page, 'Start match 4')).toBeVisible();
  await other.close();
});

for (const [width, height] of [
  [640, 360],
  [1366, 768],
  [1920, 1080],
] as const) {
  test.describe(`at ${width} x ${height}`, () => {
    test.use({ viewport: { width, height } });

    for (const [name, day] of [
      ['before', NEW],
      ['between', start(MID)],
      ['after', OVER],
    ] as const) {
      test(`${name} the matches everything fits on the page`, async ({ page }) => {
        // The home screen is fullest before a match against a bot.
        await visitWith(page, { settings: { ...settings, modeId: 'bot-match' }, tournament: day });
        await expect(door(page)).toBeInViewport({ ratio: 1 });
        await expect(button(page, /^Start/)).toBeInViewport({ ratio: 1 });
        // Its small word takes room from its neighbours. When one of them breaks, this line slips out.
        await expect(page.getByText('Not affiliated')).toBeInViewport({ ratio: 1 });
        await door(page).click();
        const others = page.getByText('Also played');
        await expect(others).toBeVisible({ visible: name !== 'before' });
        const own =
          name === 'before' ? page.locator('.day-before').getByText('Just me') : row(page, 'You');
        for (const thing of [
          ...(await matches(page).all()),
          ...(await page.locator(':is(.day-note, .day-others)').filter({ visible: true }).all()),
          own,
          page.locator('.day-plate .main-button'),
          page.locator('.day-words'),
        ]) {
          await expect(thing).toBeInViewport({ ratio: 1 });
        }
        // A third of the picture stays free, for the robot.
        const plate = (await page.locator('.day-plate').boundingBox())!;
        expect(plate.y).toBeGreaterThan(height / 3);
      });
    }
  });
}
