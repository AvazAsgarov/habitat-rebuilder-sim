/** "Be the referee", with the real match and the keyboard alone. */
import type { Locator, Page } from '@playwright/test';
import type { Violation } from '../../src/modes/judging';
import measured from '../../src/modes/judging/measured.json' with { type: 'json' };
import { PLAY_RULES } from '../../src/modes/judging';
import { MATCH_SECONDS } from '../../src/spec/rules';
import { expect, test } from './problems';
import { visitWith } from './visit';

declare global {
  interface Window {
    /** The one with the physics. */
    physics?: Worker;
  }
}

const judge = (page: Page): Locator => page.getByRole('region', { name: 'Be the referee' });
const desk = (page: Page): Locator => page.getByRole('region', { name: 'Your calls' });
/** Seconds of the match that have passed, as the clock shows them. */
async function passed(page: Page): Promise<number> {
  const [minutes, seconds] = (await page.getByRole('timer').innerText()).split(':').map(Number);
  return MATCH_SECONDS - minutes! * 60 - seconds!;
}

const bottomOf = async (element: Locator): Promise<number> => {
  const { y, height } = (await element.boundingBox())!;
  return y + height;
};

/** Holds the key for faster until the mistake can be seen. */
async function watchUntil(page: Page, { time }: Violation): Promise<void> {
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => passed(page), { timeout: 120_000 }).toBeGreaterThan(time);
  await page.keyboard.up('ArrowRight');
}

const call = async (page: Page, team: 'blue' | 'red', { rule }: Violation): Promise<void> => {
  await page.keyboard.press(team === 'blue' ? 'ArrowLeft' : 'ArrowRight');
  await page.keyboard.press(`Digit${(PLAY_RULES as readonly string[]).indexOf(rule) + 1}`);
};

async function open(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const Real = window.Worker;
    window.Worker = class extends Real {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        // Another one makes the sounds.
        if (/\/worker[^/]*$/.test(`${url}`)) window.physics = this;
      }
    };
  });
  await visitWith(page, { settings: { modeId: 'judging', quality: 'fast' } });
}

test('a match is judged from the first call to the mark', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(judge(page)).toBeVisible({ timeout: 30_000 });
  const first = (measured[0] as Violation[]).find(({ isOpen }) => !isOpen)!;
  await watchUntil(page, first);

  await page.keyboard.press('Space');
  await call(page, first.team === 'blue' ? 'red' : 'blue', first);
  // It does not say what it was, and the match stays for another try.
  await expect(desk(page).getByRole('status')).toContainText('Look at the other robot');
  // On a small notebook, too, the way on is in view below that answer.
  await page.setViewportSize({ width: 1366, height: 641 });
  const goOn = desk(page).getByRole('button', { name: /^Go on/ });
  await expect
    .poll(async () => (await bottomOf(desk(page))) - (await bottomOf(goOn)))
    .toBeGreaterThan(0);
  await call(page, first.team, first);
  await expect(desk(page).getByRole('heading', { name: 'Right!' })).toBeVisible();
  await page.keyboard.press('Space');
  await expect(desk(page).getByRole('button', { name: /^Stop/ })).toBeVisible();

  // Nobody waits for the rest: the match ends here, and the last picture is judged.
  await page.evaluate(() => window.physics!.postMessage({ type: 'finish' }));
  await page.keyboard.down('ArrowRight');
  for (const side of ['Blue', 'Red']) {
    await expect(desk(page).getByRole('heading', { name: `${side}\u2019s side` })).toBeVisible({
      timeout: 120_000,
    });
    await page.keyboard.press('Enter');
    await expect(desk(page).getByRole('button', { name: /^Go on/ })).toBeVisible();
    await page.keyboard.press('Enter');
  }
  await page.keyboard.up('ArrowRight');
  await expect(judge(page).getByText(/\d of \d+ seen, 1 wrong call/)).toBeVisible();
  await expect(judge(page).getByRole('button', { name: 'Match 2' })).toBeFocused();
  // Whoever watches a scene from here comes back to it, and can take the next one.
  const scene = judge(page).getByRole('button', { name: /^Right/ });
  await scene.focus();
  await page.keyboard.press('Enter');
  await expect(desk(page).getByRole('heading', { name: 'Right!' })).toBeVisible();
  await page.keyboard.press('Space');
  await expect(scene).toBeFocused();
  await judge(page).getByRole('button', { name: 'Home' }).click();
  await expect(page.getByRole('radio', { name: 'Be the referee' })).toBeChecked();
});

test('a break stops the match, and it can start again', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(judge(page)).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => passed(page), { timeout: 90_000 }).toBeGreaterThan(1);
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog', { name: 'Paused' });
  await expect(pause.getByRole('button', { name: 'Continue' })).toBeFocused();
  const stopped = await passed(page);
  await page.waitForTimeout(1500);
  expect(await passed(page)).toBe(stopped);
  await pause.getByRole('button', { name: 'Start again' }).click();
  await expect(pause).toBeHidden();
  // What the computer has played already is still there, so nobody waits.
  await expect.poll(() => passed(page)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await pause.getByRole('button', { name: 'Leave' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});
