import { event } from '../../src/ui/logic/testing';
import { expect, test } from './problems';
import { playFor } from './play-for';

test('the page with the rules opens from home and says what is ours', async ({ page }) => {
  await page.goto('/');
  await page.locator('.group', { hasText: 'Think' }).click();
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
  const rules = page.getByRole('dialog', { name: 'Rules' });
  await expect(rules.getByRole('img', { name: /finished tree.*140 points/ })).toBeVisible();
  await expect(rules.locator('[data-rule]')).toHaveCount(8);
  await expect(rules.locator('[data-rule="P-CROSS"]')).toContainText('Our reading');
  await expect(rules.locator('[data-rule="P-WALL"]')).not.toContainText('Our reading');
  // The keys of the page below do nothing, and Escape leads back to where it was opened.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(rules).toBeHidden();
  await expect(page.getByRole('button', { name: 'Rules', exact: true })).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Class Bot Plus' })).toBeChecked();
});

test('a card leads to its rule, and the match waits', async ({ page }) => {
  const say = await playFor(page, 'first-block');
  await say({ events: [event('P-CROSS')] });
  await page
    .getByRole('log', { name: 'Lost points' })
    .getByRole('button', { name: 'Our reading' })
    .click();
  const rules = page.getByRole('dialog', { name: 'Rules' });
  const asked = rules.locator('.is-asked');
  await expect(asked).toHaveCount(1);
  await expect(asked).toContainText('Crossing the border');
  // Only here it says what to do instead.
  await expect(asked).toContainText('Turn before the border');
  await expect(rules.getByText('Aim for about 3 cm')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(rules).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
});
