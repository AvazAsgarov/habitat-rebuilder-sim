import type { Page } from '@playwright/test';
import { READINGS } from '../../src/spec/readings';
import { COUNTED, RULES, type PenaltyId } from '../../src/spec/rules';
import { formatPoints } from '../../src/ui/logic/format';
import { event } from '../../src/ui/logic/testing';
import { drawRarely } from './draw-rarely';
import { tabTo } from './keyboard';
import { lostPoints, pauseMenu } from './pages';
import { expect, test } from './problems';
import { playFor } from './play-for';

/** With the number it says for what the number is charged, as on the page. */
const HEADINGS = (Object.keys(COUNTED) as PenaltyId[]).map(
  (id) => `${RULES[id].title} ${formatPoints(RULES[id].points)} ${COUNTED[id]}`,
);
const rulesOf = (page: Page) => page.getByRole('dialog', { name: 'Rules' });

test('with the keyboard alone: what brings points, what costs them and what is open', async ({
  page,
}) => {
  await drawRarely(page);
  await page.goto('/');
  await page.getByRole('radio', { name: 'Think' }).press('Space');
  await tabTo(page, 'Rules');
  await page.keyboard.press('Enter');
  const rules = rulesOf(page);
  await expect(rules.getByRole('img', { name: /finished tree.*140 points/ })).toBeVisible();
  const points = rules.getByRole('tabpanel', { name: 'Points' });
  for (const name of HEADINGS) {
    const line = points.getByRole('listitem').filter({
      has: page.getByRole('heading', { name, exact: true }),
    });
    await expect(line).toBeAttached();
  }
  // The keys of the page below do nothing. Here the arrows turn the page.
  await page.keyboard.press('ArrowRight');
  await expect(points).toBeHidden();
  const open = rules.getByRole('tabpanel', { name: 'Not clear yet' });
  for (const { question } of READINGS) await expect(open.getByText(question)).toBeVisible();
  await expect(open.locator('.rule').first()).toContainText('We count: 140.');
  await expect(rules).toContainText('This simulator is unofficial');
  await expect(rules.getByRole('link', { name: 'geniusolympiad.org' })).toBeVisible();
  // Escape leads back to where the page was opened.
  await page.keyboard.press('Escape');
  await expect(rules).toBeHidden();
  await expect(page.getByRole('button', { name: 'Rules', exact: true })).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Class Bot Plus' })).toBeChecked();
});

test('a card leads to its rule, or says that it is not clear, and the match waits', async ({
  page,
}) => {
  const say = await playFor(page, 'first-block');
  const rules = rulesOf(page);
  const asked = rules.locator('.is-asked');
  const cards = lostPoints(page);

  await say({ events: [event('P-CROSS')] });
  await cards.getByRole('button', { name: 'The rule' }).click();
  await expect(asked).toHaveCount(1);
  await expect(asked).toContainText('Crossing the border');
  // Only here it says what to do instead.
  await expect(asked).toContainText('Turn before the tapes');
  await expect(rules.getByText('Aim for about 3 cm')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(rules).toBeHidden();
  await expect(pauseMenu(page)).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await say({ events: [event('P-CROSS', { inLane: true })] });
  const card = cards.locator('.card', { hasText: 'out of the nursery' });
  await card.getByRole('button', { name: 'The rule' }).click();
  // The same foul has the same name everywhere, and these words are about this place.
  await expect(asked).toContainText('Crossing the border');
  await expect(asked).toContainText('Leave on your own side');
  await expect(rules.getByText('Crossing the border').filter({ visible: true })).toHaveCount(1);
  await expect(rules.getByText('Turn before the tapes')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Continue' }).click();

  await say({ events: [event('P-CROSS', { onBumper: true })] });
  await cards.getByRole('button', { name: 'Rule not clear' }).click();
  await expect(asked).toHaveCount(1);
  await expect(asked).toBeInViewport();
  await expect(asked).toContainText('We count: in line with the tapes.');
  await expect(asked).toContainText('Drive to your own half');
});

test('nothing is cut off in a small window or with large letters', async ({ page }) => {
  await drawRarely(page);
  await page.goto('/');
  await page.getByRole('radio', { name: 'Think' }).press('Space');
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
  const rules = rulesOf(page);
  for (const [width, height, letters] of [
    [640, 360, ''],
    [1024, 640, ''],
    [1366, 641, ''],
    [1024, 640, '26px'],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate((size) => (document.documentElement.style.fontSize = size), letters);
    for (const name of ['Points', 'Not clear yet']) {
      await rules.getByRole('tab', { name }).click();
      const tooWide = await rules.evaluate((dialog) =>
        [...dialog.querySelectorAll<HTMLElement>('.rules-page, h2, h3, p, dt, footer')]
          .filter((part) => part.offsetParent && part.scrollWidth > part.clientWidth + 1)
          .map((part) => part.textContent),
      );
      expect(tooWide, `${name} at ${width} x ${height} ${letters}`).toEqual([]);
    }
  }
});
