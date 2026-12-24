import type { Page } from '@playwright/test';
import { expect, test } from './problems';

const ROBOTS = [
  { name: 'Class Bot Plus', key: 'Down to pick up a cone' },
  { name: 'Tree Lifter', key: 'Down to grip a cone' },
  { name: 'Roller Tube', key: 'Down over a cone, pull it in' },
] as const;

const chosen = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Robot' }).getByRole('radio', { name, exact: true });

/** Walks on with the Tab key, as someone without a mouse does. */
async function tabTo(page: Page, name: string): Promise<void> {
  const button = page.getByRole('button', { name, exact: true });
  for (let i = 0; i < 12; i++) {
    if (await button.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`The Tab key does not reach "${name}"`);
}

test('with the keyboard alone: choose each robot, play it, and find its keys', async ({ page }) => {
  await page.goto('/');
  for (const [index, { name, key }] of ROBOTS.entries()) {
    // The mode has the focus on arrival; the robots come next.
    await page.keyboard.press('Tab');
    if (index > 0) await page.keyboard.press('ArrowRight');
    await expect(chosen(page, name)).toBeChecked();
    await tabTo(page, 'Start');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press('Escape');
    const pause = page.getByRole('dialog', { name: 'Paused' });
    await expect(pause).toContainText(name);
    await expect(pause.getByText(key)).toBeVisible();
    // For a quarter of a second the menu ignores Enter: it may still be held from driving.
    await page.waitForTimeout(300);
    await tabTo(page, 'Leave This match is not saved');
    await page.keyboard.press('Enter');
  }
  await page.reload();
  await expect(chosen(page, 'Roller Tube')).toBeChecked();
});

test('swiping with the mouse and the arrows changes the robot everywhere', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 450 });
  await page.goto('/');
  await page.mouse.move(800, 200);
  await page.mouse.down();
  await page.mouse.move(680, 200, { steps: 4 });
  await page.mouse.up();
  await expect(chosen(page, 'Tree Lifter')).toBeChecked();
  await page.getByRole('button', { name: 'Next robot' }).click();
  await expect(chosen(page, 'Roller Tube')).toBeChecked();
  // A button keeps the arrows to itself; a click beside it gives them back to the robots.
  await page.keyboard.press('ArrowRight');
  await expect(chosen(page, 'Roller Tube')).toBeChecked();
  await page.mouse.click(800, 100);
  await page.keyboard.press('ArrowRight');
  await expect(chosen(page, 'Class Bot Plus')).toBeChecked();
  await page.keyboard.press('ArrowLeft');

  await page.getByRole('tab', { name: 'Robots' }).click();
  await expect(chosen(page, 'Roller Tube')).toBeChecked();
  await expect(page.getByText('Go down over a cone and close')).toBeVisible();
  await page.getByRole('tab', { name: 'Compare' }).click();
  for (const { name } of ROBOTS) await expect(page.getByRole('radio', { name })).toBeAttached();
  await expect(page.getByRole('row', { name: /Motors and servos/ })).toBeVisible();
});
