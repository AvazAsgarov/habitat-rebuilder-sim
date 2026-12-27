import type { Page } from '@playwright/test';
import { ROBOTS as ALL } from '../../src/robots';
import { drawRarely } from './draw-rarely';
import { tabTo } from './keyboard';
import { matchBegins, pauseMenu } from './pages';
import { expect, test } from './problems';

// Wide enough for the names of all robots, small enough for a machine without a graphics card.
test.use({ viewport: { width: 900, height: 506 } });

const ROBOTS = [
  { name: 'Class Bot Plus', key: 'Down to pick up a cone' },
  { name: 'Tree Lifter', key: 'Down to grip a cone' },
  { name: 'Roller Tube', key: 'Down over a cone, pull it in' },
] as const;

const chosen = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Robot' }).getByRole('radio', { name, exact: true });

test('with the keyboard alone: choose each robot, play it, and find its keys @everywhere', async ({
  page,
}) => {
  await page.goto('/');
  for (const [index, { name, key }] of ROBOTS.entries()) {
    // The next step has the focus on arrival, and the arrows choose the robot.
    await expect(page.getByRole('button', { name: /^Next step/ })).toBeFocused();
    if (index > 0) await page.keyboard.press('ArrowRight');
    await expect(chosen(page, name)).toBeChecked();
    await page.keyboard.press('Enter');
    await matchBegins(page);
    await page.keyboard.press('Escape');
    const pause = pauseMenu(page);
    await expect(pause).toContainText(name);
    await expect(pause.getByText(key)).toBeVisible();
    // For a quarter of a second the menu ignores Enter: it may still be held from driving.
    await page.waitForTimeout(300);
    await tabTo(page, 'Leave');
    await page.keyboard.press('Enter');
    // The home screen ignores a held Enter for just as long.
    await page.waitForTimeout(300);
  }
  await page.reload();
  await expect(chosen(page, 'Roller Tube')).toBeChecked();
});

test('a drag turns the picture and keeps the robot; plate and arrow keys change it @everywhere', async ({
  page,
}) => {
  await page.goto('/');
  const hint = page.getByText('Drag to turn, scroll to zoom');
  await expect(hint).toBeVisible();
  await page.mouse.move(800, 200);
  await page.mouse.down();
  await page.mouse.move(640, 200, { steps: 4 });
  await page.mouse.up();
  await expect(hint).toBeHidden();
  await expect(chosen(page, 'Class Bot Plus')).toBeChecked();

  await page.getByRole('button', { name: 'Next robot' }).click();
  await expect(chosen(page, 'Tree Lifter')).toBeChecked();
  // The focus is still on the button that was clicked.
  await page.keyboard.press('ArrowRight');
  await expect(chosen(page, 'Roller Tube')).toBeChecked();
  // After the last one the first comes again.
  for (const { name } of [...ALL.slice(ROBOTS.length), ALL[0]!]) {
    await page.keyboard.press('ArrowRight');
    await expect(chosen(page, name)).toBeChecked();
  }
  await page.locator('.picker label', { hasText: 'Tree Lifter' }).click();
  // The focus goes along with the arrows, or Space would switch back.
  await page.keyboard.press('ArrowRight');
  await expect(chosen(page, 'Roller Tube')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(chosen(page, 'Roller Tube')).toBeChecked();

  await page.getByRole('button', { name: 'Robot', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Roller Tube' })).toBeVisible();
  await expect(page.getByText('Go down over a cone and close')).toBeVisible();
  // The arrows change the robot with a page open, and also after it was closed.
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('heading', { name: 'Tree Lifter' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowRight');
  await expect(chosen(page, 'Roller Tube')).toBeChecked();
  await page.getByRole('button', { name: 'Robot', exact: true }).click();
  const isSlower = page.getByRole('button', { name: /^A real robot is .*slower/ });
  await expect(isSlower).toBeInViewport();
  await isSlower.click();
  await expect(page.getByText('It turns square to the bumper.')).toBeInViewport();
  await expect(isSlower).not.toBeInViewport();
  // Opened again, the page begins at its top.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Robot', exact: true }).click();
  await expect(isSlower).toBeInViewport();
  await page.getByRole('button', { name: 'Compare the robots' }).click();
  for (const { name } of ROBOTS) await expect(page.getByRole('radio', { name })).toBeAttached();
  await expect(page.getByRole('row', { name: /Motors and servos/ })).toBeVisible();

  await page.reload();
  await expect(chosen(page, 'Roller Tube')).toBeChecked();
  await expect(hint).toBeHidden();
});

test('Enter starts the next step also after a drag, when no button has the focus', async ({
  page,
}) => {
  await page.goto('/');
  await page.mouse.move(800, 200);
  await page.mouse.down();
  await page.mouse.move(700, 220, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: /^Next step/ })).not.toBeFocused();
  await page.keyboard.press('Enter');
  await matchBegins(page);
});

test('on a small notebook the page of every robot shows a whole tree without scrolling', async ({
  page,
}) => {
  await drawRarely(page);
  await page.setViewportSize({ width: 1366, height: 641 });
  await page.goto('/');
  for (const { name } of ROBOTS) {
    await chosen(page, name).check({ force: true });
    await page.getByRole('button', { name: 'Robot', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    const steps = await page.locator('.robot-page .recipe li').all();
    expect(steps.length).toBeGreaterThan(3);
    for (const step of steps) await expect(step).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
  }
});

test('in a small window the plate with the names stays beside the page of the robot', async ({
  page,
}) => {
  await drawRarely(page);
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Robot', exact: true }).click();
  for (const { name } of ROBOTS) {
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    const sheet = (await page.locator('.home .sheet-drawer').boundingBox())!;
    const plate = (await page.locator('.home .picker').boundingBox())!;
    expect(plate.x).toBeGreaterThanOrEqual(sheet.x + sheet.width);
    expect(plate.x + plate.width).toBeLessThanOrEqual(640);
    await page.getByRole('button', { name: 'Next robot' }).click();
  }
});
