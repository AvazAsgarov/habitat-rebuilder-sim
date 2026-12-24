import type { Page } from '@playwright/test';
import { tabTo } from './keyboard';
import { expect, test } from './problems';

const opponent = (page: Page) => page.getByRole('group', { name: 'Opponent' });
const botRobot = (page: Page) => page.getByRole('group', { name: 'Its robot' });
const board = (page: Page, name: string) =>
  page.getByLabel('Match display').getByRole('group', { name, exact: true });

test('with the keyboard alone: choose an opponent, play, and find the match again', async ({
  page,
}) => {
  await page.goto('/');
  await expect(opponent(page)).toBeHidden();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('radio', { name: /Full match/ })).toBeChecked();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  await expect(opponent(page).getByRole('radio', { name: 'Regular' })).toBeChecked();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(botRobot(page).getByRole('radio', { name: 'Tree Lifter' })).toBeChecked();
  await tabTo(page, 'Start');
  await page.keyboard.press('Enter');

  await expect(board(page, 'You')).toBeVisible({ timeout: 30_000 });
  await expect(board(page, 'Regular bot')).toContainText('No penalties');
  await expect(page.getByRole('timer')).toHaveText(/2:5\d/, { timeout: 30_000 });
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause).toContainText('against the Regular bot');
  await pause.getByRole('tab', { name: 'Two robots' }).click();
  await expect(pause.getByText('Stay on your side')).toBeVisible();
  await pause.getByRole('button', { name: /^end/i }).click();

  const result = page.getByLabel('Result', { exact: true });
  await expect(result.getByRole('heading', { level: 1 })).toHaveText(
    /^(You win|The bot wins|A draw)/,
    {
      timeout: 20_000,
    },
  );
  await expect(result).toContainText('What decided it');
  // The first second after the match belongs to keys that are still held.
  await page.waitForTimeout(1100);
  await page.keyboard.press('Enter');
  await expect(board(page, 'Regular bot')).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Leave/ }).click();

  await page.reload();
  await expect(opponent(page).getByRole('radio', { name: 'Regular' })).toBeChecked();
  await page.getByRole('tab', { name: 'My results' }).click();
  await expect(page.getByRole('row', { name: /Regular \(Tree Lifter\)/ })).toBeVisible();
});

test('a match without an opponent shows no trace of one', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('group', { name: 'Mode' }).getByText('Solo match').click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('Penalties so far')).toBeVisible({ timeout: 30_000 });
  await expect(board(page, 'You')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Two robots' })).toBeHidden();
});
