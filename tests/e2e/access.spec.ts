/** For everybody: larger text, no colours, only the keyboard, only the ears. */
import type { Locator, Page } from '@playwright/test';
import { begin } from '../../src/modes/tournament';
import { OWN } from '../../src/modes/tournament/testing';
import type { Moment } from '../../src/modes/types';
import { ROBOTS } from '../../src/robots';
import { side, trees } from '../../src/ui/logic/testing';
import { drawRarely } from './draw-rarely';
import { makeUp } from './made-up';
import { clock, display, FIRST_PICTURE, pauseMenu, startButton, startMatch } from './pages';
import { expect, test } from './problems';
import { result, visitWith } from './visit';

const SMALL_NOTEBOOK = { width: 1366, height: 641 };
const SMALLEST = { width: 640, height: 360 };

const textSize = (page: Page): Promise<number> =>
  page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));

/** Every text and button that nobody can see: outside of the window, or cut off without a way to scroll. */
const outOfReach = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const isHidden = (part: Element): boolean =>
      part instanceof SVGElement ||
      part.closest('.only-spoken, legend, [aria-hidden="true"]') !== null ||
      !part.checkVisibility({ visibilityProperty: true });
    const canReach = (part: Element): boolean => {
      let { left, right, top, bottom } = part.getBoundingClientRect();
      const page = document.querySelector('#ui');
      for (let around = part.parentElement!; around !== page; around = around.parentElement!) {
        const { overflowX, overflowY } = getComputedStyle(around);
        const edge = around.getBoundingClientRect();
        // A pixel more or less is only rounding.
        if (overflowY !== 'visible' && (top < edge.top - 2 || bottom > edge.bottom + 2)) {
          if (overflowY !== 'auto') return false;
          ({ top, bottom } = edge);
        }
        if (overflowX !== 'visible' && (left < edge.left - 2 || right > edge.right + 2)) {
          if (overflowX !== 'auto') return false;
          ({ left, right } = edge);
        }
      }
      return left > -2 && top > -2 && right < innerWidth + 2 && bottom < innerHeight + 2;
    };
    const parts = [...document.querySelectorAll('#ui *')].filter(
      (part) =>
        part.tagName === 'BUTTON' ||
        [...part.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim()),
    );
    return parts
      .filter((part) => !isHidden(part) && !canReach(part))
      .map((part) => part.textContent || part.ariaLabel || part.outerHTML);
  });

/** A page slides in first, and on a slow machine that takes a while. */
const allInReach = (page: Page, name = 'home'): Promise<void> =>
  expect.poll(() => outOfReach(page), name).toEqual([]);

const open = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true }).first().click();

const NO_ROOM = 'Larger text needs a larger window.';
const MORE_COVERED = 'Penalty cards cover more of the field.';
/** The hidden pause menu asks for the text size too. */
const note = (page: Page, words: string) => page.getByRole('main').getByText(words);

/** Every page that the menu leads to, one after the other. */
async function lookAtAllPages(page: Page): Promise<void> {
  const back = page.getByRole('button', { name: 'Back', exact: true });
  const look = async (name: string | RegExp): Promise<void> => {
    await open(page, name);
    await expect(back).toBeInViewport({ ratio: 1 });
    await allInReach(page, String(name));
  };
  for (const name of [/^Path/, 'Robot', 'Keys', 'Results', /^Two players/, /^Tournament/]) {
    await look(name);
    await back.click();
  }
  await page.locator('.group', { hasText: 'Think' }).click();
  await look(/^Strategy lab/);
  await back.click();
  await look('Rules');
  await page.getByRole('tab', { name: 'Not clear yet' }).click();
  await allInReach(page, 'Not clear yet');
}

test('very large text: chosen in the settings, every page still shows everything @everywhere', async ({
  page,
}) => {
  await drawRarely(page);
  await page.setViewportSize(SMALL_NOTEBOOK);
  await visitWith(page, {
    settings: { quality: 'fast', modeId: 'bot-match', robotId: OWN.robotId },
    results: [result(230), result(-60)],
    tournament: begin(2027, OWN),
  });
  const normal = await textSize(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  const larger = page.getByRole('main').getByText('Very large');
  await expect(larger, 'nobody has to look for it').toBeInViewport({ ratio: 1 });
  await expect(note(page, NO_ROOM)).toBeHidden();
  await expect(note(page, MORE_COVERED)).toBeHidden();
  await page.getByRole('main').getByText('Large', { exact: true }).click();
  await expect(note(page, MORE_COVERED), 'what it costs').toBeInViewport({ ratio: 1 });
  await expect(note(page, NO_ROOM)).toBeHidden();
  await allInReach(page, 'Settings with large text');
  await larger.click();
  await expect.poll(() => textSize(page)).toBeGreaterThan(1.6 * normal);
  await expect(note(page, NO_ROOM), 'never two notes').toBeVisible();
  await expect(note(page, MORE_COVERED)).toBeHidden();
  await expect(page.getByRole('radio', { name: 'Very large' })).toBeInViewport();
  await allInReach(page, 'Settings');

  await page.reload();
  await expect.poll(() => textSize(page), 'it stays').toBeGreaterThan(1.6 * normal);
  await allInReach(page, 'home');
  await lookAtAllPages(page);
});

test('in the smallest window every page still shows everything', async ({ page }) => {
  await drawRarely(page);
  await page.setViewportSize(SMALLEST);
  await visitWith(page, {
    // The robot with the longest name
    settings: { quality: 'fast', modeId: 'bot-match', robotId: ROBOTS[0]!.id },
    results: [result(230), result(-60)],
    tournament: begin(2027, OWN),
  });
  await allInReach(page, 'home');
  await open(page, 'Settings');
  await expect(note(page, NO_ROOM), 'why the choice changes nothing').toBeInViewport();
  await allInReach(page, 'Settings');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await lookAtAllPages(page);
});

test('very large text: match and pause show everything, and the pause can change it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 540 });
  const say = await makeUp(page);
  await visitWith(page, {
    settings: { quality: 'fast', modeId: 'bot-match', textSize: 'largest' },
  });
  await startMatch(page);
  await say({ status: { phase: 'running', countdown: 0, elapsed: 60, remaining: 120 } });
  await expect(clock(page)).toHaveText('2:00');
  await allInReach(page, 'match');
  await page.keyboard.press('Escape');
  await expect(pauseMenu(page)).toBeVisible();
  await allInReach(page, 'pause');
  const large = await textSize(page);
  await pauseMenu(page).getByRole('group', { name: 'Text size' }).getByText('Normal').click();
  await expect.poll(() => textSize(page)).toBeLessThan(large / 1.4);
});

test('very large text and no colours: the referee sees every button, and what is marked', async ({
  page,
}) => {
  await page.setViewportSize(SMALL_NOTEBOOK);
  await page.emulateMedia({ forcedColors: 'active' });
  await visitWith(page, {
    settings: { quality: 'fast', modeId: 'judging', textSize: 'largest' },
  });
  await startButton(page).click();
  const desk = page.getByRole('region', { name: 'Your calls' });
  await expect(desk).toBeVisible(FIRST_PICTURE);
  await allInReach(page, 'the match runs');
  await page.keyboard.press('Space');
  const [hit, carry] = [/^Hitting the opponent/, /^Too many pieces/].map((name) =>
    desk.getByRole('button', { name }),
  );
  await page.keyboard.press('Digit2');
  await expect(hit!).toHaveAttribute('aria-pressed', 'true');
  const paint = (button: Locator): Promise<string> =>
    button.evaluate((part) => getComputedStyle(part).backgroundColor);
  expect(await paint(hit!)).not.toBe(await paint(carry!));
  // Nobody has hit anybody in the first second.
  await page.keyboard.press('ArrowLeft');
  await expect(desk.getByRole('status')).toContainText('Blue did not do that just now.');
  await allInReach(page, 'a wrong call');
  await page.keyboard.press('Escape');
  await expect(pauseMenu(page)).toBeVisible();
  await allInReach(page, 'the pause');
});

test('the font size of the browser counts', async ({ page }) => {
  await drawRarely(page);
  await page.setViewportSize(SMALL_NOTEBOOK);
  await visitWith(page, { settings: { quality: 'fast' } });
  const normal = await textSize(page);
  const browser = await page.context().newCDPSession(page);
  // What "Very large" in the settings of Chrome does
  await browser.send('Page.setFontSizes', { fontSizes: { standard: 24 } });
  await expect.poll(() => textSize(page)).toBeGreaterThan(1.3 * normal);
  await allInReach(page);
});

test('without the colours of the page one sees what is chosen, and how long a bar is', async ({
  page,
}) => {
  await drawRarely(page);
  await page.emulateMedia({ forcedColors: 'active' });
  await visitWith(page, { settings: { quality: 'fast', side: 'red' } });
  const look = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((part) => {
        const { backgroundColor, backgroundImage } = getComputedStyle(part);
        return { backgroundColor, backgroundImage };
      });
  await page.getByRole('button', { name: 'Settings' }).click();
  const chosen = await look('.settings input:checked + span');
  const other = await look('.settings input:not(:checked) + span');
  expect(chosen.backgroundColor).not.toBe(other.backgroundColor);
  await page.getByRole('button', { name: 'Back', exact: true }).click();

  await page.getByRole('button', { name: 'Robot', exact: true }).click();
  await page.getByRole('button', { name: 'Compare the robots' }).click();
  expect((await look('.compare-bar')).backgroundImage).toContain('gradient');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /^Two players/ }).click();
  const [blue, red] = [await look('.two-head'), await look('.two-head:last-child')];
  expect(blue.backgroundColor).not.toBe(red.backgroundColor);
  await page.keyboard.press('Escape');

  // Dark lines and dark words need light paper.
  await page.locator('.group', { hasText: 'Think' }).click();
  await open(page, 'Rules');
  for (const drawing of ['.tree-plan', '.rules .field-map']) {
    expect((await look(drawing)).backgroundColor, drawing).toBe('rgb(255, 255, 255)');
  }
});

test('in a low window the row that the keys change is in view', async ({ page }) => {
  await drawRarely(page);
  await page.setViewportSize(SMALLEST);
  await visitWith(page, { settings: { quality: 'fast', crew: true, modeId: 'bot-match' } });
  await page.getByRole('button', { name: /^Two players/ }).click();
  const here = page.locator('.two-together .is-here');
  for (const row of ['Robot', 'Help', 'Speed', 'Match', 'Bot']) {
    await expect(here).toContainText(row);
    // One part in a thousand is only rounding.
    await expect(here).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press('KeyS');
  }
});

test('a solo match speaks its points, its last seconds and what is in the hand', async ({
  page,
}) => {
  const say = await makeUp(page);
  await visitWith(page, { settings: { quality: 'fast', modeId: 'solo-match' } });
  await startMatch(page);
  const own = side('blue', trees(1)).score;
  await say({
    status: { phase: 'running', countdown: 0, elapsed: 60, remaining: 120, scores: { blue: own } },
  });
  await expect(clock(page)).toHaveText('2:00');
  const moment = (kind: Moment['kind'], points: number): Moment => ({
    ...{ kind, points, team: 'blue', rule: null, at: null, pieces: [], time: 60, since: 60 },
  });
  const spoken = display(page).locator('.only-spoken[role="status"]');
  await say({ moments: [moment('gain', 50)] });
  await expect(spoken).toHaveText(`+50. You have ${own.total}.`);
  await say({ moments: [moment('last-seconds', 0)] });
  await expect(spoken).toHaveText(`30 seconds left. You have ${own.total}.`);
  await expect(display(page).locator('.counter').first()).toMatchAriaSnapshot(
    `- paragraph: Carrying 0 of 3`,
  );
});

test('the results name both teams of a match of two', async ({ page }) => {
  await drawRarely(page);
  const total = 340;
  const opponent = { robotId: ROBOTS[1]!.id, total };
  await visitWith(page, {
    settings: { quality: 'fast' },
    results: [result(230, { modeId: 'friend-match', opponent })],
  });
  await page.getByRole('button', { name: 'Results' }).click();
  await expect(page.getByRole('cell', { name: 'Blue 230 Red 340' })).toBeVisible();
});
