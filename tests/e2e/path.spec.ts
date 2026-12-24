import type { Page } from '@playwright/test';
import { MODES } from '../../src/modes';
import { SKILLS } from '../../src/progress';
import type { SavedResult } from '../../src/progress/types';
import { ROBOTS } from '../../src/robots';
import { tabTo } from './keyboard';
import { expect, test } from './problems';
import { bestRun, result, visitWith } from './visit';

test.use({ viewport: { width: 900, height: 506 } });

const titleOf = (id: string) => SKILLS.find((skill) => skill.id === id)!.title;
const offer = (page: Page) => page.locator('.next .lid');
const link = (page: Page) => page.getByRole('button', { name: /^Path/ });
const mode = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const skill = (page: Page, id: string) => page.getByRole('radio', { name: titleOf(id) });

/** Ends the match that was started and waits for the home screen. */
async function leave(page: Page): Promise<void> {
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Leave/ }).click();
  await expect(offer(page)).toBeFocused();
}

const against = (skill: 'rookie' | 'champion', total: number, bot: number) =>
  result(total, { modeId: 'bot-match', opponent: { robotId: ROBOTS[0]!.id, skill, total: bot } });
const drills = MODES.filter(({ drill }) => drill);

test('a new player starts the first skill with one key', async ({ page }) => {
  await page.goto('/');
  await expect(offer(page)).toHaveText(`Next step ${SKILLS[0]!.title}`);
  await expect(link(page)).toHaveAccessibleName(`Path, 0 of ${SKILLS.length} skills`);
  await expect(mode(page, 'Free practice')).toBeChecked();
  await page.keyboard.press('Enter');
  await leave(page);
  await expect(mode(page, 'Solo match')).toBeChecked();
});

test('a player from before there was a path finds what is already done', async ({ page }) => {
  // Saved by the first versions: no speed, no drill, no opponent.
  const { pace: _, ...old } = result(330, { trees: 2 });
  await visitWith(page, {
    results: [old as SavedResult, result(-50, { modeId: 'free-practice', trees: 1 })],
  });
  await expect(link(page)).toHaveAccessibleName(`Path, 3 of ${SKILLS.length} skills`);
  await expect(offer(page)).toContainText(titleOf('bumper'));
  await link(page).click();
  await expect(page.getByRole('radio', { name: /, done$/ })).toHaveCount(3);
  for (const id of ['first-block', 'first-tree', 'clean-match']) {
    await expect(skill(page, id)).toHaveAccessibleName(`${titleOf(id)}, done`);
  }
  await expect(skill(page, 'bumper')).toHaveAccessibleName(`${titleOf('bumper')}, next`);
});

test('the next step against a bot brings the bot along', async ({ page }) => {
  await visitWith(page, {
    settings: { botSkill: 'champion' },
    results: [result(330, { trees: 1 })],
    'best-runs': drills.map(({ id }) => bestRun(id, 11, { stars: 1, mostStars: 1 })),
  });
  await expect(offer(page)).toContainText('Beat Rookie');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Rookie bot')).toBeVisible({ timeout: 30_000 });
});

test('whoever has done everything gets the oldest record to beat', async ({ page }) => {
  await visitWith(page, {
    results: [against('champion', 620, 570), result(560, { trees: 4 })],
    'best-runs': drills.map(({ id }, i) => bestRun(id, 9.7 + i, { date: `2027-01-0${9 - i}` })),
  });
  await expect(link(page)).toHaveAccessibleName(
    `Path, ${SKILLS.length} of ${SKILLS.length} skills`,
  );
  await expect(offer(page)).toHaveText(new RegExp(`^${drills.at(-1)!.title} Beat your 1`));
  await page.keyboard.press('Enter');
  await leave(page);
  await expect(mode(page, drills.at(-1)!.title)).toBeChecked();
});

test('with the keyboard alone: look along the path and start any skill', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(link(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(skill(page, SKILLS[0]!.id)).toBeFocused();
  await expect(skill(page, SKILLS[0]!.id)).toBeChecked();
  await page.keyboard.press('ArrowRight');
  await expect(skill(page, SKILLS[1]!.id)).toBeChecked();
  const card = page.locator('.path-card');
  await expect(card).toContainText(SKILLS[1]!.why);
  await expect(card).toContainText('Ramp run');

  await page.keyboard.press('Escape');
  await expect(link(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(card).toContainText(SKILLS[2]!.why);
  await page.keyboard.press('Enter');
  await leave(page);
  await expect(mode(page, 'Precision')).toBeChecked();
});

for (const [width, height] of [
  [640, 360],
  [1366, 641],
  [1920, 1080],
] as const) {
  test(`at ${width} x ${height} the whole path is in view`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // The step with the longest title.
    await visitWith(page, {
      results: [against('champion', 620, 570), result(560, { trees: 4 })],
      'best-runs': drills.map(({ id }) => bestRun(id, 11, { stars: 2, mostStars: 2 })),
    });
    const title = offer(page).locator('strong');
    await expect(title).toHaveText(titleOf('all-stars'));
    const lines = await title.evaluate(
      (element) => element.clientHeight / parseFloat(getComputedStyle(element).lineHeight),
    );
    expect(lines).toBeLessThan(1.5);
    await link(page).click();
    const trees = page.locator('.stop .skill-tree');
    await expect(trees).toHaveCount(SKILLS.length);
    for (const tree of await trees.all()) await expect(tree).toBeInViewport({ ratio: 0.99 });
    await expect(page.locator('.path-card')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.stop :checked ~ .stop-name')).toBeInViewport({ ratio: 1 });
    const over = await page
      .locator('.path-page')
      .evaluate((path) => path.scrollHeight - path.clientHeight);
    expect(over).toBeLessThanOrEqual(0);
  });
}

test('a drill shows its number and its stars, and never points', async ({ page }) => {
  await visitWith(page, {
    settings: { modeId: 'ramp-run' },
    results: [
      result(0, { modeId: 'ramp-run', drill: { value: 10.92, stars: 2 } }),
      result(0, { modeId: 'precision', drill: { value: null, stars: 0 } }),
      result(140, { trees: 1 }),
    ],
    'best-runs': [
      bestRun('ramp-run', 10.92, { stars: 2, mostStars: 2 }),
      bestRun('ramp-run', 9.2, { robotId: ROBOTS[1]!.id, version: '0.0.1' }),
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
