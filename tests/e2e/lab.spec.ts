/** The strategy lab: the page with made-up matches, and once with real ones that are given up. */
import type { Page } from '@playwright/test';
import { expect, test } from './problems';
import { result, visitWith } from './visit';

const entry = (page: Page) => page.getByRole('button', { name: /^Strategy lab/ });
const open = async (page: Page): Promise<void> => {
  await page.locator('.group', { hasText: 'Think' }).click();
  await entry(page).click();
};
const compare = (page: Page) => page.getByRole('button', { name: 'Compare', exact: true });
const slider = (page: Page) => page.getByRole('slider', { name: 'Time in the match' });
const row = (page: Page, plan: string) => page.getByRole('row', { name: new RegExp(`^${plan}`) });

/** Every match at once: the plans are 100 points apart, and blocks first has nothing for 2 minutes. */
const MADE_UP = `
  self.onmessage = ({ data }) => {
    if (data.type !== 'play') return;
    const { plan, seed } = data;
    const most = { 'tree-by-tree': 900, 'blocks-first': 800, 'nearest-first': 700 }[plan] + seed;
    const isLate = plan === 'blocks-first';
    const seconds = Array.from({ length: 181 }, (_, at) => {
      const share = isLate ? Math.max(0, at - 120) / 60 : at / 180;
      return { total: Math.round(most * share), trees: Math.floor(6 * share), unfinished: 1, penalties: 0 };
    });
    for (const second of seconds) self.postMessage({ type: 'second', plan, seed, second });
    const result = { score: { total: most, items: [] }, log: [] };
    self.postMessage({ type: 'done', run: { plan, seed, seconds, result } });
  };
`;
const makeUpMatches = (page: Page) =>
  page.route(/\/lab-worker[^/]*\.js$/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: MADE_UP }),
  );

test('leaving the page ends the matches at once', async ({ page }) => {
  /** The match and the sounds have workers of their own, and those stay. */
  const players = (): number =>
    page.workers().filter((worker) => worker.url().includes('/lab-worker')).length;
  await page.goto('/');
  await open(page);
  await expect(slider(page)).toBeHidden();
  await compare(page).click();
  // Real matches: the curves have begun to grow.
  await expect(slider(page)).toBeEnabled({ timeout: 60_000 });
  await expect(page.getByRole('heading', { name: 'The bot is playing' })).toBeVisible();
  expect(players()).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect.poll(players).toBe(0);
});

test('the keyboard alone starts a comparison and asks for any moment of it', async ({ page }) => {
  await makeUpMatches(page);
  await visitWith(page, { settings: { quality: 'fast' }, results: [result(320)] });
  const groups = page.getByRole('group', { name: 'What to do' });
  await groups.getByRole('radio', { name: 'Play' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(groups.getByRole('radio', { name: 'Think' })).toBeChecked();
  await entry(page).focus();
  await page.keyboard.press('Enter');
  await compare(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').getByText(/^Tree by tree earns the most/)).toBeVisible();
  await expect(page.getByText(/^About 100 points more than blocks first/)).toBeVisible();
  await expect(page.getByText(/^8 matches for each plan\./)).toBeVisible();
  await expect(page.getByText('Your best: 320')).toBeVisible();
  await expect(row(page, 'Blocks first')).toContainText('805');

  // From "More matches" one Tab leads to the slider.
  await page.keyboard.press('Tab');
  await expect(slider(page)).toBeFocused();
  await expect(page.getByRole('table', { name: 'At the end of the match' })).toBeVisible();
  await page.keyboard.press('Home');
  for (let i = 0; i < 90; i++) await page.keyboard.press('ArrowRight');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', 'after 1:30');
  await expect(page.getByRole('table', { name: 'After 1:30' })).toBeVisible();
  await expect(row(page, 'Blocks first').getByRole('cell').first()).toHaveText('0');
  await expect(row(page, 'Tree by tree').getByRole('cell').first()).toHaveText('453');
  await expect(page.getByRole('button', { name: 'Watch tree by tree from here' })).toBeVisible();
});

test('another robot asks for matches of its own, and the first one keeps its results', async ({
  page,
}) => {
  await makeUpMatches(page);
  await visitWith(page, { settings: { quality: 'fast' } });
  await open(page);
  await compare(page).click();
  const verdict = page.getByRole('heading', { name: /^Tree by tree earns the most/ });
  await expect(verdict).toBeVisible();
  const robots = page.getByRole('group', { name: 'Robot', exact: true });
  await robots.getByText('Tree Lifter').click();
  await expect(verdict).toBeHidden();
  await expect(compare(page)).toBeVisible();
  await robots.getByText('Class Bot Plus').click();
  await expect(verdict).toBeVisible();
});

for (const [width, height] of [
  [640, 360],
  [1366, 768],
  [1920, 1080],
] as const) {
  test(`at ${width} x ${height} nothing is cut off`, async ({ page }) => {
    await makeUpMatches(page);
    await page.setViewportSize({ width, height });
    await visitWith(page, { settings: { quality: 'fast' } });
    await open(page);
    await compare(page).click();
    const words = page.getByText(/^8 matches for each plan\./);
    await expect(words).toBeVisible();
    const sheet = page.locator('.lab');
    const [wide, room] = await sheet.evaluate((one) => [one.scrollWidth, one.clientWidth]);
    expect(wide).toBeLessThanOrEqual(room!);
    // On a usual screen everything is there at once.
    if (height >= 768) await expect(words).toBeInViewport({ ratio: 1 });
    else await words.scrollIntoViewIfNeeded();
    await expect(words).toBeInViewport();
  });
}
