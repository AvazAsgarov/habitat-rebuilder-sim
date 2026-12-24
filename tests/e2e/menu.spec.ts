import type { Locator, Page } from '@playwright/test';
import type { SavedResult, Settings } from '../../src/progress/types';
import { ROBOTS } from '../../src/robots';
import { expect, test } from './problems';

const [classBot, treeLifter, rollerTube] = ROBOTS;

/** Fills the browser's storage once, as earlier visits would have. */
async function visitWith(
  page: Page,
  stored: { settings?: Partial<Settings>; results?: readonly SavedResult[] },
): Promise<void> {
  await page.addInitScript((data) => {
    if (sessionStorage.getItem('filled')) return;
    sessionStorage.setItem('filled', 'yes');
    for (const [name, value] of Object.entries(data)) {
      localStorage.setItem(
        `habitat-rebuilder:${name}`,
        JSON.stringify({ version: 1, data: value }),
      );
    }
  }, stored);
  await page.goto('/');
}

const result = (total: number, change: Partial<SavedResult> = {}): SavedResult => ({
  date: '2027-01-02T10:00:00.000Z',
  modeId: 'solo-match',
  robotId: classBot!.id,
  level: 'easy',
  treeValue: 140,
  seconds: 180,
  total,
  earned: total,
  penalties: 0,
  trees: 0,
  ...change,
});

const openTab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click();
const chosen = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Robot' }).getByRole('radio', { name, exact: true });
/** The list or table right under a heading. */
const under = (page: Page, heading: string): Locator =>
  page
    .locator('section', { has: page.getByRole('heading', { name: heading, exact: true }) })
    .last();

test('plate, robot page and recipe speak of the robot that was chosen', async ({ page }) => {
  await page.goto('/');
  const plate = page.getByLabel('Chosen robot').locator('strong');
  for (const robot of ROBOTS) {
    await openTab(page, 'Play');
    await chosen(page, robot.name).check({ force: true });
    await expect(plate).toHaveText(robot.name);
    await openTab(page, 'Robots');
    await expect(under(page, 'Strengths').getByRole('listitem')).toHaveText([...robot.strengths]);
    await expect(under(page, 'Weaknesses').getByRole('listitem')).toHaveText([...robot.weaknesses]);
    await expect(under(page, 'How to build a tree').locator('li strong')).toHaveText(
      robot.recipe.map(({ text }) => text),
    );
  }
});

test('the pause menu shows the steps of the robot in the match', async ({ page }) => {
  await visitWith(page, { settings: { robotId: rollerTube!.id, quality: 'fast' } });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  await openTab(page, 'How to build a tree');
  await expect(page.getByRole('dialog').locator('.recipe li strong')).toHaveText(
    rollerTube!.recipe.map(({ text }) => text),
  );
});

test('every best score stands under its own robot, with the help it was reached with', async ({
  page,
}) => {
  await visitWith(page, {
    settings: { modeId: 'solo-match' },
    results: [
      result(-30),
      result(110),
      result(220, { robotId: treeLifter!.id, level: 'hard' }),
      result(900, { robotId: treeLifter!.id, treeValue: 90 }),
      result(330, { robotId: rollerTube!.id, modeId: 'free-practice', level: 'medium' }),
    ],
  });
  const startRow = page.getByRole('tabpanel', { name: 'Play' }).locator('.start-row p');
  await expect(startRow).toHaveText(
    '110 with Easy helpYour best in Solo match with Class Bot Plus',
  );
  await chosen(page, 'Tree Lifter').check({ force: true });
  await expect(startRow).toContainText('220 with Hard help');
  await chosen(page, 'Roller Tube').check({ force: true });
  await expect(startRow).toHaveText(
    'No result yet in Solo match with Roller Tube at 140 points a tree',
  );

  await openTab(page, 'My results');
  const cells = (mode: string) => page.getByRole('row', { name: mode }).first().getByRole('cell');
  await expect(cells('Solo match')).toHaveText([
    '110with Easy help',
    '220with Hard help',
    'Not yet',
  ]);
  await expect(cells('Free practice')).toHaveText(['Not yet', 'Not yet', '330with Medium help']);
});

test('all stored matches can be seen, and deleting them asks first', async ({ page, context }) => {
  await visitWith(page, { results: Array.from({ length: 30 }, (_, i) => result(i * 10)) });
  await openTab(page, 'My results');
  const matches = page.getByRole('table').last().locator('tbody tr');
  await expect(matches).toHaveCount(7);
  await page.getByRole('button', { name: 'Show all 30 matches' }).click();
  await expect(matches).toHaveCount(30);

  // While the question is open, no arrow changes the robot, and another tab finishes a match.
  await page.getByRole('button', { name: 'Delete all results' }).click();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByLabel('Chosen robot').locator('strong')).toHaveText(classBot!.name);
  const other = await context.newPage();
  await other.goto('/');
  await other.evaluate(
    (data) => {
      localStorage.setItem('habitat-rebuilder:results', JSON.stringify({ version: 1, data }));
    },
    Array.from({ length: 31 }, (_, i) => result(i * 10)),
  );
  await other.close();
  await expect(matches).toHaveCount(31);
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.getByText('No results yet.')).toBeFocused();
});

test('the mode is remembered after leaving a match and after a reload', async ({ page }) => {
  await page.goto('/');
  const solo = page.getByRole('radio', { name: 'Solo match' });
  await solo.check({ force: true });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /^Leave/ }).click();
  await expect(solo).toBeChecked();
  await page.reload();
  await expect(solo).toBeChecked();
});

test('a small window keeps a small plate, and the change is still spoken', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Next robot' }).click();
  await expect(chosen(page, 'Tree Lifter')).toBeChecked();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Tree Lifter, 2 of 3');
  await expect(page.getByRole('button', { name: 'Start' })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.robots .robot-card').first()).toBeInViewport({ ratio: 1 });
});

test('the result says so when the browser cannot keep it', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /^End and count/ }).click();
  const shown = page.getByLabel('Result', { exact: true });
  await expect(shown).toContainText('This result is not saved.', { timeout: 30_000 });
  await expect(shown).toContainText('Your first result in Free practice with Class Bot Plus');
});
