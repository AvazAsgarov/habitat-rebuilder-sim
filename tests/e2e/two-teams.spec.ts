/** What a match of two robots says on the display and in its result. The tests decide what happens. */
import type { Locator, Page } from '@playwright/test';
import type { MatchResult, Moment } from '../../src/modes/types';
import type { Work } from '../../src/modes/work';
import { SKILLS } from '../../src/progress/path';
import type { SavedResult, Settings } from '../../src/progress/types';
import { ROBOTS } from '../../src/robots';
import measured from '../../src/robots/measured.json' with { type: 'json' };
import type { RuleEvent } from '../../src/rules/types';
import type { Team } from '../../src/spec/field';
import {
  event,
  matchResult,
  robotStatus,
  side,
  trees,
  type Counts,
} from '../../src/ui/logic/testing';
import { makeUp, type Say } from './made-up';
import { overlaps } from './overlaps';
import {
  clock,
  display,
  FIRST_PICTURE,
  hintLine,
  leaveMatch,
  lostPoints,
  pauseMenu,
  resultPage,
  startButton,
  startMatch,
} from './pages';
import { expect, test } from './problems';
import { result as saved, visitWith } from './visit';

const robotId = ROBOTS[0]!.id;
const rival = { robotId, skill: 'regular' } as const;
const RED = 'rgb(214, 59, 47)';
const stuck = robotStatus({ toolPoint: [-1, 0.2, 0.1], isStuckOnBumper: true });

const moment = (kind: Moment['kind'], team: Team, more: Partial<Moment> = {}): Moment => ({
  ...{ kind, team, points: 0, rule: null, at: null, pieces: [], time: 60, since: 60, ...more },
});
const scores = (blue: Counts, red: Counts) => ({
  blue: side('blue', blue).score,
  red: side('red', red).score,
});

/** The match display at 2:00, with nothing on it. */
async function play(
  page: Page,
  more: Partial<Settings> = {},
  results: SavedResult[] = [],
): Promise<Say> {
  const say = await makeUp(page);
  const settings = { modeId: 'bot-match', botSkill: 'regular', ...more } as const;
  await visitWith(page, { settings, results });
  await startMatch(page);
  await say({
    status: { phase: 'running', elapsed: 60, remaining: 120, scores: scores({}, {}) },
  });
  await expect(clock(page)).toHaveText('2:00');
  return say;
}

/**
 * How many pictures the page draws until something appears: from now on, or from the moment when
 * `from` is there. A slow machine needs no more than a fast one.
 */
const picturesUntil = (page: Page, selector: string, from = 'body'): Promise<number> =>
  page.evaluate(
    ([wanted, first]) =>
      new Promise<number>((resolve) => {
        let pictures = 0;
        let hasBegun = false;
        const look = (): void => {
          hasBegun ||= document.querySelector(first) !== null;
          if (hasBegun && document.querySelector(wanted)) return resolve(pictures);
          if (hasBegun) pictures += 1;
          requestAnimationFrame(look);
        };
        look();
      }),
    [selector, from] as const,
  );

const banner = (page: Page) => page.locator('.banner');
const team = (page: Page, name: string) => display(page).getByRole('group', { name, exact: true });
/** The yellow bar below a score, as it is painted. */
const hasYellowBar = (side: Locator) =>
  side
    .locator('.score')
    .evaluate((score) => getComputedStyle(score, '::after').transform === 'none');

for (const [width, height] of [
  [1366, 768],
  [640, 360],
] as const) {
  test(`at ${width} x ${height} the countdown hides the clock, and neither the names nor the field`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const say = await play(page);
    await say({ status: { phase: 'countdown', countdown: 2.5 } });
    const countdown = page.locator('.countdown');
    await expect(countdown).toHaveText('Get ready3');
    const [over, time, you, bot] = [
      (await countdown.boundingBox())!,
      (await clock(page).boundingBox())!,
      (await team(page, 'You').locator('.score').boundingBox())!,
      (await team(page, 'Regular bot').locator('.score').boundingBox())!,
    ];
    expect(over.y + over.height).toBeGreaterThan(time.y + time.height);
    expect(over.y + over.height).toBeLessThan(height / 4);
    expect(over.x).toBeGreaterThanOrEqual(you.x + you.width - 1);
    expect(over.x + over.width).toBeLessThanOrEqual(bot.x + 1);
  });
}

test('the board and the banner say who leads, only while it is true', async ({ page }) => {
  const say = await play(page);
  const [you, bot] = [team(page, 'You'), team(page, 'Regular bot')];
  await say({ status: { scores: scores(trees(1), {}) }, moments: [moment('lead', 'blue')] });
  await expect(you.locator('.score-number')).toHaveText('140');
  await expect(banner(page)).toHaveText('You take the lead');
  await expect.poll(() => hasYellowBar(you)).toBe(true);
  expect(await hasYellowBar(bot)).toBe(false);

  await say({ status: { scores: scores(trees(1), trees(2)) }, moments: [moment('lead', 'red')] });
  await expect(banner(page)).toHaveText('The bot takes the lead');
  await expect.poll(() => hasYellowBar(bot)).toBe(true);
  await expect.poll(() => hasYellowBar(you)).toBe(false);

  const level = { status: { scores: scores(trees(1), trees(1)) } };
  await say(level);
  await expect(banner(page)).toBeHidden();
  // The wrong words go at once. By themselves they would stay for three seconds.
  const stands = '.banner[data-place="red"]:not([hidden], .is-leaving)';
  const pictures = picturesUntil(page, '.banner:is([hidden], .is-leaving)', stands);
  const levelAgain = say(level, stands);
  await say({ status: { scores: scores(trees(1), trees(2)) }, moments: [moment('lead', 'red')] });
  await levelAgain;
  // At 60 pictures per second this is a third of a second.
  expect(await pictures).toBeLessThanOrEqual(20);
  await expect(banner(page)).toBeHidden();
  // Somebody took the lead and lost it again in the same moment.
  await say({ status: { scores: scores({ 'P-HIT': 1 }, {}) }, moments: [moment('lead', 'blue')] });
  await page.waitForTimeout(500);
  await expect(banner(page)).toBeHidden();
});

test('an own penalty comes at once and in red, the bot\u2019s is one quiet line', async ({
  page,
}) => {
  const say = await play(page);
  await say({ events: [event('P-CROSS', { team: 'red' })] });
  await expect(lostPoints(page)).toHaveText('BotCrossing the border\u221250');
  await expect(lostPoints(page).getByRole('article')).toHaveCount(0);

  const card = lostPoints(page).getByRole('article');
  const pictures = picturesUntil(page, '.cards article');
  await say({ events: [event('P-TOUCH'), event('P-FIELD')] });
  // At 60 pictures per second this is a third of a second.
  expect(await pictures).toBeLessThanOrEqual(20);
  await expect(card).toContainText('\u2212300');
  await expect(card).toContainText('You');
  await expect(card.locator('.card-points')).toHaveCSS('background-color', RED);
  await expect(card).toContainText('Robot rescued', { timeout: 4000 });
});

test('the second hit of the same robot brings the warning about disqualification', async ({
  page,
}) => {
  const say = await play(page);
  await say({ events: [event('P-HIT', { count: 1 })] });
  await expect(lostPoints(page)).toContainText('Hitting the opponent');
  await expect(lostPoints(page)).not.toContainText('disqualify');
  await say({ events: [event('P-HIT', { count: 2 })] });
  await expect(lostPoints(page)).toContainText('might disqualify your team', { timeout: 4000 });
});

test('from above in a high window, a card is one line below the field', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  const say = await play(page);
  const cards = display(page).getByRole('log', { name: 'Lost points' });
  const keysAt = async () => (await display(page).locator('.match-keys').boundingBox())!.y;
  await say({ events: [event('P-CROSS')] });
  await expect(cards).toContainText('Crossing the border');
  expect((await cards.boundingBox())!.y, 'beside the board').toBeLessThan(300);

  for (const name of ['Behind', 'Above']) {
    await page.keyboard.press('KeyC');
    await expect(display(page).getByText(/^Camera:/)).toHaveText(`Camera: ${name}`);
  }
  await expect.poll(async () => (await cards.boundingBox())!.y).toBeGreaterThan(800);
  const { y, height } = (await cards.boundingBox())!;
  expect(height).toBeLessThan(45);
  expect(y + height).toBeLessThan(await keysAt());
});

for (const [width, height, textSize] of [
  [640, 360, 'normal'],
  [1366, 641, 'normal'],
  [1366, 641, 'largest'],
  [800, 900, 'normal'],
] as const) {
  test(`at ${width} x ${height} with ${textSize} text no card and no list lies on anything else`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const say = await play(page, { textSize });
    await say({ status: { robot: stuck }, isSlow: true });
    await expect(page.locator('.speed-line')).toBeVisible({ timeout: 30_000 });
    /** New ones in every camera, because they leave by themselves. */
    const look = async (selector: string, events: readonly RuleEvent[] = []): Promise<void> => {
      for (const camera of ['Driver', 'Behind', 'Above', 'Claw']) {
        await expect(display(page).locator('.tools')).toContainText(`Camera: ${camera}`);
        await say({ events });
        await expect.poll(() => overlaps(page, selector), `${selector}, ${camera}`).toEqual([]);
        await page.keyboard.press('KeyC');
      }
    };
    await look('.bot-line', [event('P-CROSS', { team: 'red' })]);
    const second = event('P-HIT', { count: 2 });
    await look('.card', [second, second]);
    await page.keyboard.press('KeyL');
    await look('.log');
  });
}

test('a card can still be read after a pause', async ({ page }) => {
  const say = await play(page);
  await say({ events: [event('P-CROSS')] });
  await expect(lostPoints(page)).toContainText('Crossing the border');
  await page.keyboard.press('Escape');
  await expect(pauseMenu(page)).toBeVisible();
  await page.waitForTimeout(5500);
  await page.keyboard.press('Escape');
  await expect(lostPoints(page)).toContainText('Crossing the border', { timeout: 1000 });
});

test('a tree that falls has words, but not one that only trembles', async ({ page }) => {
  const say = await play(page);
  const loss = moment('loss', 'blue', { points: -140, rule: 'S-TREE' });
  await say({ moments: [loss, moment('gain', 'blue', { points: 140, rule: 'S-TREE' })] });
  await say({ status: { elapsed: 62 } });
  await page.waitForTimeout(500);
  await expect(lostPoints(page)).toBeEmpty();
  await say({ moments: [{ ...loss, time: 62 }] });
  await page.waitForTimeout(500);
  await expect(lostPoints(page)).toBeEmpty();
  await say({ status: { elapsed: 63 } });
  await expect(lostPoints(page)).toHaveText('\u2212140YouYour tree fellPress V to see it again.');
});

test('a slow computer brings one line, and never two', async ({ page }) => {
  const say = await play(page);
  // GitHub's machines have no graphics card. There the line names that as the cause.
  const help = page.getByText(/^(Slow motion!|Your browser does not use the graphics)/);
  await say({ isSlow: true });
  await expect(help.filter({ visible: true })).toHaveCount(1, { timeout: 30_000 });
  // Nothing else speaks about it. The other "Slow" is the name of the Shift key.
  const others = page
    .getByText(/slow(er)?\b/i)
    .filter({ visible: true, hasNotText: /^Slow motion!/ });
  await expect(others).toHaveText([/^Slow$/]);
});

test('who does not get over the bumper or hangs on pieces reads what helps', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const say = await play(page);
  const line = page.getByText('Turn to face across the bumper. Then drive.');
  await say({ status: { robot: stuck } });
  await expect(line).toBeVisible();
  // A penalty that comes now leaves the sentence free.
  await say({ events: [event('P-HIT')] });
  const card = lostPoints(page).getByRole('article');
  await expect(card).toBeVisible();
  // Both in one go: on a slow computer the card can be gone before a second question arrives.
  const [message, plate] = await card.evaluate(
    async (element, sentence) => {
      await Promise.all(element.getAnimations().map((a) => a.finished));
      return [sentence.getBoundingClientRect(), element.getBoundingClientRect()] as const;
    },
    (await line.elementHandle())!,
  );
  expect(plate.y + plate.height).toBeLessThan(message.y);

  await say({ status: { robot: { ...stuck, isStuckOnBumper: false, wayOffCone: 'back' } } });
  await expect(line).toBeHidden();
  const cone = page.getByText('On a cone? Drive back. Still stuck? Press T (\u221250).');
  await expect(cone).toBeInViewport({ ratio: 1 });
  await say({ status: { robot: { ...stuck, isStuckOnBumper: false, wayFree: 'back' } } });
  await expect(cone).toBeHidden();
  const held = page.getByText('Something holds the robot. Drive back with S.');
  await expect(held).toBeInViewport({ ratio: 1 });
  // The hand is the reason why it is stuck, so that comes first.
  await say({ status: { robot: { ...stuck, isHandAtBumper: true } } });
  await expect(held).toBeHidden();
  const hand = page.getByText('The hand is too low for the bumper. Lift it with 3.');
  await expect(hand).toBeInViewport({ ratio: 1 });
  // On its back it has one way out only.
  await say({ status: { robot: { ...stuck, hasFallen: true, isRescueFree: true } } });
  await expect(hand).toBeHidden();
  const fallen = page.getByText('Your robot has fallen over. Press T to lift it up (free here).');
  await expect(fallen).toBeInViewport({ ratio: 1 });
  await say({ status: { robot: { ...stuck, isStuckOnBumper: false } } });
  await expect(fallen).toBeHidden();
});

for (const { width, height, textSize } of [
  { width: 640, height: 360, textSize: 'normal' },
  { width: 1366, height: 641, textSize: 'largest' },
] as const) {
  test(`with ${textSize} text at ${width} x ${height} a line says that the bot is stuck, but never over a hint for the own robot`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const say = await play(page, { textSize });
    const line = hintLine(page);
    const waits = 'The other robot is stuck. It waits for a rescue.';
    await say({ status: { robot: robotStatus(), rivalStandstill: 'waits for rescue' } });
    await expect(line).toHaveText(waits);
    await expect(line).toBeInViewport({ ratio: 1 });
    await say({ status: { robot: stuck } });
    await expect(line).toHaveText('Turn to face across the bumper. Then drive.');
    await say({ status: { robot: robotStatus() } });
    await expect(line).toHaveText(waits);
    // It moves again, or the hands of its team have come.
    await say({ status: { rivalStandstill: undefined } });
    await expect(line).toBeHidden();
  });
}

test('from above, the hint stands beside the field, and goes back with the next camera', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const say = await play(page);
  await say({ status: { robot: stuck } });
  const hint = page.getByText('Turn to face across the bumper. Then drive.');
  await expect(hint).toBeVisible();
  const boxOf = async (part: Locator) => (await part.boundingBox())!;
  const board = await boxOf(page.locator('.board'));
  const middle = (await boxOf(hint)).x;
  for (const name of ['Behind', 'Above']) {
    await page.keyboard.press('KeyC');
    await expect(display(page).getByText(/^Camera:/)).toHaveText(`Camera: ${name}`);
  }
  await expect.poll(async () => (await boxOf(hint)).x).toBeLessThan(middle);
  const beside = await boxOf(hint);
  expect(beside.x + beside.width).toBeLessThan(board.x);
  // Wide enough for a few words in a line.
  expect(beside.width).toBeGreaterThan(150);
  await page.keyboard.press('KeyC');
  await expect.poll(async () => (await boxOf(hint)).x).toBe(middle);
});

/** Three clean trees and a win against Champion: a match can finish no step of the path any more. */
const treesBefore = saved(420, { trees: 3 });
const winBefore = saved(600, {
  modeId: 'bot-match',
  opponent: { ...rival, skill: 'champion', total: 500 },
});

/** The longest note about how the robot was treated. */
const crashed: MatchResult['damage'] = {
  hardHits: 12,
  worn: ['hand', 'hand', 'left-rear-chain', 'right-rear-chain'],
};

/** Ends the match with these points and penalties. */
async function finish(
  page: Page,
  own: Counts,
  bot: Counts,
  {
    seconds = 180,
    before = [treesBefore, winBefore],
    damage,
    player = 'blue',
    work,
  }: {
    seconds?: number;
    before?: SavedResult[];
    damage?: MatchResult['damage'];
    player?: Team;
    /** How both robots worked, the player's first. */
    work?: readonly [Work, Work];
  } = {},
): Promise<Locator> {
  const say = await play(page, { side: player }, before);
  const other = player === 'blue' ? 'red' : 'blue';
  await say({
    result: matchResult({
      ...{ modeId: 'bot-match', team: player, seconds, ...side(player, own) },
      ...(work && { work: work[0] }),
      opponent: {
        ...{ robotId, skill: 'regular', team: other, ...side(other, bot) },
        ...(work && { work: work[1] }),
      },
      ...(damage && { damage }),
    }),
  });
  const end = resultPage(page);
  await expect(end).toBeVisible();
  return end;
}
const title = (end: Locator) => end.getByRole('heading', { level: 1 });
const decided = (end: Locator) => end.locator('.decided p');

test('after a defeat the result names the cause and the next tree', async ({ page }) => {
  const learner = measured.find((entry) => entry.robotId === robotId)!.learner;
  const end = await finish(page, trees(1, { 'P-WALL': 1 }), trees(5));
  await expect(title(end)).toHaveText('The bot wins by 580');
  await expect(end.locator('.final-red')).toContainText('Winner');
  await expect(end.locator('.final-blue')).not.toContainText('Winner');
  await expect(decided(end)).toHaveText(['Finished trees: you 1, the bot 5.']);
  await expect(end.locator('.next-step')).toHaveText(
    `Try for 2 treesYou finished 1 tree. A careful driver gets ${Math.floor(learner.trees)} at full speed.`,
  );
  await expect(end.getByRole('button', { name: 'Play again' })).toHaveAccessibleDescription(
    /^The bot wins by 580 You 120 .*Regular bot 700/,
  );
  await end.getByRole('button', { name: 'Home' }).click();
  await expect(page.getByText('Won 0 of 1')).toBeVisible();
});

test('after the fullest defeat every button is in view on a small notebook', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 633 });
  const own = trees(2, { 'P-HIT': 2, 'P-LOOSE': 1 });
  const lost = saved(10, { modeId: 'bot-match', opponent: { ...rival, total: 400 } });
  const before = [lost, treesBefore];
  const end = await finish(page, own, trees(4), { before, damage: crashed });
  await expect(end).toContainText('New best! The old one was 10.');
  await expect(end).toContainText('12 hard hits.');
  await expect(decided(end)).toHaveCount(2);
  await expect(end.locator('.result-warning')).toBeVisible();
  for (const name of ['Play again', 'Play Rookie', 'All points', 'Home']) {
    await expect(end.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }
});

test('a first win finishes steps of the path and leads to the next one', async ({ page }) => {
  const end = await finish(page, trees(4), trees(1), { before: [treesBefore] });
  await expect(title(end)).toHaveText('You win by 420');
  await expect(end.locator('.step-done')).toHaveText(
    `Steps 6, 7 and 11 of ${SKILLS.length} doneCollect before a rival, Beat Rookie, Beat Regular`,
  );
  const next = end.getByRole('button', { name: 'Next step Two trees in one container' });
  await expect(next).toBeFocused();
  await expect(next).toHaveAccessibleDescription(
    new RegExp(`^You win by 420 .*Steps 6, 7 and 11 of ${SKILLS.length} done`),
  );
  await expect(end.getByRole('button')).toHaveText([
    /^Next step/,
    'Play again',
    /^Replay/,
    /^All/,
    'Home',
  ]);
  await end.getByRole('button', { name: 'Play again' }).click();
  await expect(team(page, 'Regular bot')).toBeVisible(FIRST_PICTURE);
});

test('in a small window what comes next is in view, and the rest scrolls above it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const end = await finish(page, trees(2, { 'P-HIT': 2, 'P-LOOSE': 1 }), trees(4));
  await expect(end.getByRole('button', { name: 'Play again' })).toBeFocused();
  for (const name of ['Play again', 'Play Rookie', 'All points', 'Home']) {
    await expect(end.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  }
  const advice = end.locator('.next-step');
  await advice.scrollIntoViewIfNeeded();
  await end.locator('.sheet').evaluate((sheet) => sheet.scrollTo(0, sheet.scrollHeight));
  const [words, buttons] = [await advice.boundingBox(), await end.locator('.menu').boundingBox()];
  expect(words!.y + words!.height).toBeLessThanOrEqual(buttons!.y);
});

test('in a small window hard hits do not push a finished step below the buttons', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  const end = await finish(page, trees(4), trees(1), { before: [treesBefore], damage: crashed });
  await expect(end.getByRole('button', { name: /^Next step/ })).toBeFocused();
  await expect(end).toContainText('12 hard hits.');
  const [step, buttons] = [end.locator('.step-done'), end.locator('.menu')];
  // The step comes in with a small move.
  await expect
    .poll(async () => {
      const [words, first] = [await step.boundingBox(), await buttons.boundingBox()];
      return words!.y + words!.height - first!.y;
    })
    .toBeLessThanOrEqual(0);
});

test('after a defeat by a faster robot one button plays at the next speed', async ({ page }) => {
  const own = { trips: 6, pieces: 6, lastTripAt: 168, stood: 30 };
  const work = [own, { trips: 12, pieces: 12, lastTripAt: 168, stood: 20 }] as const;
  const end = await finish(page, trees(2), trees(4), { work });
  await expect(decided(end)).toHaveText([
    'One trip took you 28 seconds, the bot only 14: it drove at Normal speed, you at Calm.',
  ]);
  await expect(end.locator('.next-step h2')).toHaveText('Try Normal speed');
  await end.getByRole('button', { name: 'Normal speed' }).click();
  await expect(team(page, 'Regular bot')).toBeVisible(FIRST_PICTURE);
  await leaveMatch(page);
  await expect(startButton(page)).toContainText('normal speed');
});

test('whoever plays red finds every number on the right, where the red containers stand', async ({
  page,
}) => {
  const end = await finish(page, trees(3), trees(1), { player: 'red' });
  await expect(title(end)).toHaveText('You win by 280');
  await expect(end.locator('.final-red')).toContainText(/You.*420.*Winner/s);
  await expect(end.locator('.final-blue')).toContainText(/Regular bot.*140/s);
  await end.getByRole('button', { name: 'All points' }).click();
  await expect(end.getByRole('columnheader')).toHaveText(['Bot', 'You']);
  const row = end.getByRole('row', { name: /^Finished tree/ });
  await expect(row.getByRole('cell')).toHaveText([/^1 /, /^3 /]);

  await end.getByRole('button', { name: 'Play again' }).click();
  const [bot, own] = [team(page, 'Regular bot'), team(page, 'You')];
  await expect(own).toBeVisible(FIRST_PICTURE);
  expect((await bot.boundingBox())!.x).toBeLessThan((await own.boundingBox())!.x);
  await leaveMatch(page);
  // The side stays until somebody changes it.
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('radio', { name: /^Red/ })).toBeChecked();
});

test('a win with many hits is no clean win', async ({ page }) => {
  const end = await finish(page, trees(4, { 'P-HIT': 4 }), { 'P-HIT': 2 });
  await expect(title(end)).toHaveText('You win by 360');
  await expect(title(end).locator('+ p')).toHaveText(
    '4 hits: a real referee might disqualify you.',
  );
  await expect(decided(end)).toHaveText(['Finished trees: you 4, the bot 0.']);
  await expect(end.getByRole('heading', { name: 'Do not hit the other robot' })).toBeVisible();

  await expect(end.getByRole('table')).toBeHidden();
  await end.getByRole('button', { name: 'All points' }).click();
  const row = end.getByRole('row', { name: /^Hitting the opponent/ });
  await expect(row.getByRole('cell')).toHaveText([/^4 .*\u2212400$/, /^2 .*\u2212200$/]);
  await expect(end.getByRole('columnheader')).toHaveText(['You', 'Bot']);
  await expect(end.getByRole('table')).toContainText('4 times, first at 2:44.');
  await expect(end.getByRole('table')).toContainText('disqualify the bot\u2019s team');
});

test('a draw tells what was missing for the win', async ({ page }) => {
  const end = await finish(page, { 'S-BLOCK1': 5, 'P-LOOSE': 1 }, {});
  await expect(title(end)).toHaveText('A draw');
  await expect(end.locator('.winner')).toHaveCount(0);
  await expect(end.getByRole('heading', { name: 'What was missing' })).toBeVisible();
  await expect(decided(end)).toHaveText([
    'Your penalties cost you 50. Without them you would have won.',
  ]);
});

test('a match that was stopped has no winner and does not count', async ({ page }) => {
  const end = await finish(page, { 'S-BLOCK1': 1 }, {}, { seconds: 13 });
  await expect(title(end)).toHaveText('Stopped after 0:13');
  await expect(end).not.toContainText(/win(s|ner\b)? by|New best|What decided it/);
  await expect(end.locator('.winner')).toHaveCount(0);
  await expect(end.getByRole('button')).toHaveText(['Play again', /^Replay/, 'All points', 'Home']);
  await end.getByRole('button', { name: 'Home' }).click();
  await expect(page.getByText(/^Won \d/)).toHaveCount(0);
});
