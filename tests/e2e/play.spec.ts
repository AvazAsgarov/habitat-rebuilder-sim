/** A match alone with the real physics, from the first press to the saved result, and what can go wrong before. */
import type { Page } from '@playwright/test';
import {
  clock,
  display,
  FIRST_PICTURE,
  lostPoints,
  matchBegins,
  pauseMenu,
  playMode,
  resultPage,
  startButton,
} from './pages';
import { expect, test } from './problems';

async function start(page: Page, mode: string): Promise<void> {
  await page.goto('/');
  await playMode(page, mode);
}

test('drive, get stuck, pay for the rescue, end, and find the result after a reload @everywhere', async ({
  page,
}) => {
  await start(page, 'Free practice');

  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3000);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyT');
  const card = lostPoints(page);
  // Both at once: the card stays for a few seconds only.
  await expect(card).toContainText(/50.*Robot rescued/);

  await page.keyboard.press('Escape');
  const pause = pauseMenu(page);
  await expect(pause).toBeVisible();
  await pause.getByRole('button', { name: /end/i }).click();

  const result = resultPage(page);
  await expect(result).toBeVisible({ timeout: 20_000 });
  await result.getByRole('button', { name: 'All points' }).click();
  await expect(result.getByRole('row', { name: /^Robot rescued/ })).toBeVisible();
  await result.getByRole('button', { name: 'Home' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Results' }).click();
  const row = page.getByRole('row', { name: /Class Bot Plus Free practice, Easy/ });
  await expect(row).toContainText('50');
});

test('the keys stay after free practice, and the choice of the player outlasts a reload', async ({
  page,
}) => {
  const drive = display(page).getByText('Drive', { exact: true });
  const plate = display(page).getByText('Keys', { exact: true });
  await start(page, 'Free practice');
  await expect(drive).toBeVisible();
  await expect(plate).toBeHidden();

  await page.waitForTimeout(1000);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^End and count/ }).click();
  const result = resultPage(page);
  await result.getByRole('button', { name: 'Play again' }).click({ timeout: 20_000 });
  await expect(result).toBeHidden(FIRST_PICTURE);
  await expect(drive).toBeVisible(FIRST_PICTURE);

  await page.keyboard.press('KeyH');
  await expect(plate).toBeVisible();
  await expect(drive).toBeHidden();
  await start(page, 'Free practice');
  await expect(plate).toBeVisible();
  await expect(drive).toBeHidden();
});

test('leaving the window pauses the match and lets go of the keys', async ({ page }) => {
  await start(page, 'Free practice');
  await page.keyboard.down('KeyW');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(pauseMenu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pauseMenu(page)).toBeHidden();
});

test('a solo match counts down, starts its clock, and starts again cleanly @everywhere', async ({
  page,
}) => {
  await start(page, 'Solo match');
  await expect(clock(page)).toHaveText('3:00');
  await expect(clock(page)).toHaveText(/2:5\d/, FIRST_PICTURE);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /again|restart/i }).click();
  await expect(clock(page)).toHaveText('3:00', FIRST_PICTURE);
});

test('ending during the countdown leaves no result behind', async ({ page }) => {
  await start(page, 'Solo match');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^end/i }).click();
  await page.getByRole('button', { name: 'Results' }).click();
  await expect(page.getByText('No results yet')).toBeVisible();
});

test('on a slow computer the match runs late, but the keys do not', async ({ page }) => {
  // The physics needs 100 ms for every input, six times as long as a picture takes.
  await page.route(/worker.*\.js/, async (route) => {
    const response = await route.fetch();
    const slow = `self.addEventListener('message', ({ data }) => {
      if (data.type !== 'input') return;
      for (const end = performance.now() + 100; performance.now() < end; );
    });`;
    await route.fulfill({ response, body: slow + (await response.text()) });
  });
  await start(page, 'Free practice');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3000);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyT');
  await expect(page.getByText(/your robot drives again in/i)).toBeVisible({ timeout: 5000 });
});

test('in a small window every button of pause and result can be reached', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await start(page, 'Free practice');
  // A match that has not begun gives no result.
  await page.waitForTimeout(1000);
  await page.keyboard.press('Escape');
  const pause = pauseMenu(page);
  await pause.getByText('Fast', { exact: true }).click();
  await pause.getByRole('button', { name: /end/i }).click();
  await resultPage(page).getByRole('button', { name: 'Home' }).click();
  await expect(startButton(page)).toBeVisible();
});

/** The file with the 3D view. Its name comes from the folder. */
const VIEW = '**/assets/render-*.js';
const PHYSICS = '**/assets/jolt-physics*.wasm';
/** Keeps it away from the page until the answer is called. */
async function holdView(page: Page): Promise<() => void> {
  let bring = (): void => {};
  const wanted = new Promise<void>((go) => (bring = go));
  await page.route(VIEW, async (route) => {
    await wanted;
    await route.continue();
  });
  return bring;
}

test('the menu works before the field is there, and an early start waits for it', async ({
  page,
}) => {
  const bring = await holdView(page);
  await page.goto('/');
  await page.getByRole('radio', { name: 'Solo match' }).check({ force: true });
  await startButton(page).click();
  await expect(page.getByRole('status')).toContainText('Setting up the field');
  await page.waitForTimeout(500);
  await expect(display(page)).toBeHidden();
  bring();
  await matchBegins(page);
  await expect(page.locator('#view')).toHaveCSS('opacity', '1');
});

test('what somebody chose before the field was there stays', async ({ page }) => {
  const bring = await holdView(page);
  await page.goto('/');
  const mode = page.getByRole('radio', { name: 'Full match' });
  const robot = page.locator('.picker input:checked');
  const before = await robot.inputValue();
  await mode.check({ force: true });
  await page.getByRole('button', { name: 'Next robot', exact: true }).click();
  const chosen = await robot.inputValue();
  expect(chosen).not.toBe(before);
  bring();
  await expect(page.locator('#view')).toHaveCSS('opacity', '1', FIRST_PICTURE);
  await expect(mode).toBeChecked();
  await expect(robot).toHaveValue(chosen);
});

test('all of "Think" works before the field is there, and a match to judge waits for it', async ({
  page,
}) => {
  const bring = await holdView(page);
  await page.goto('/');
  await page.locator('.group', { hasText: 'Think' }).click();
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Rules' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Compare robots' }).click();
  await expect(page.getByRole('heading', { name: 'Compare the robots' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Strategy lab/ }).click();
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The bot is playing' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('radio', { name: 'Be the referee' }).check({ force: true });
  await startButton(page).click();
  await expect(page.getByRole('status')).toContainText('Setting up the field');
  const judge = page.getByRole('region', { name: 'Be the referee' });
  await page.waitForTimeout(500);
  await expect(judge).toBeHidden();
  bring();
  await expect(judge).toBeVisible(FIRST_PICTURE);
});

test('the physics comes while somebody still reads the menu, so no match has to wait for it', async ({
  page,
}) => {
  const physics = page.waitForResponse(PHYSICS);
  await page.goto('/');
  expect((await physics).ok()).toBe(true);
  await expect(startButton(page)).toBeVisible();
});

test('when the physics did not come then, the match asks for it again', async ({
  page,
  problems,
}) => {
  let isCut = true;
  await page.route(PHYSICS, (route) => (isCut ? route.abort() : route.continue()));
  const lost = page.waitForEvent('requestfailed', (request) => request.url().endsWith('.wasm'));
  await page.goto('/');
  await lost;
  await expect(page.locator('#view')).toHaveCSS('opacity', '1', FIRST_PICTURE);
  isCut = false;
  await startButton(page).click();
  await matchBegins(page);
  // The browser itself writes down that a file did not come.
  problems.length = 0;
});

test('when the field cannot be loaded the page says what to do', async ({ page, problems }) => {
  await page.route(VIEW, (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('The 3D view could not start');
  await expect(page.getByRole('button', { name: 'Load again' })).toBeFocused();
  problems.length = 0;
});

test('without WebGL the page says what to do @everywhere', async ({ page, problems }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('hardware acceleration');
  problems.length = 0;
});

test('a browser that is too old for the game reads that it is @everywhere', async ({
  page,
  problems,
}) => {
  // It stops at a word that it does not know, like this one.
  await page.route(/assets\/index-.*\.js/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: 'a word of tomorrow' }),
  );
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('update your browser');
  problems.length = 0;
});

test('a font that is missing stops nothing, and nobody reads that something did', async ({
  page,
  problems,
}) => {
  let bring = (): void => {};
  const wanted = new Promise<void>((go) => (bring = go));
  await page.route(/assets\/index-.*\.js/, async (route) => {
    await wanted;
    await route.continue();
  });
  await page.route('**/*.woff2', (route) => route.abort());
  const isMissing = page.waitForEvent('requestfailed');
  await page.goto('/', { waitUntil: 'commit' });
  await isMissing;
  await page.waitForTimeout(300);
  await expect(page.getByRole('alert')).toHaveCount(0);
  bring();
  await expect(startButton(page)).toBeVisible();
  problems.length = 0;
});

test('when the physics cannot start, the page says what to do @everywhere', async ({
  page,
  problems,
}) => {
  await page.route(/worker.*\.js/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: 'a word of tomorrow' }),
  );
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Update your browser');
  problems.length = 0;
});
