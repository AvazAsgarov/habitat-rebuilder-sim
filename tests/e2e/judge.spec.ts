/** "Be the referee", with the real match and the keyboard alone. */
import type { Locator, Page } from '@playwright/test';
import type { Violation } from '../../src/modes/judging';
import measured from '../../src/modes/judging/measured.json' with { type: 'json' };
import { PLAY_RULES } from '../../src/modes/judging';
import { MATCH_SECONDS } from '../../src/spec/rules';
import { clock, FIRST_PICTURE, pauseMenu, startButton } from './pages';
import { expect, test } from './problems';
import { waitForButtons } from './quiet-keys';
import { visitWith } from './visit';

declare global {
  interface Window {
    /** The one with the physics. */
    physics?: Worker;
    /** What it has told last about the mistakes in the match. */
    truth?: { readonly type: 'truth'; readonly log: readonly Violation[] };
  }
}

const judge = (page: Page): Locator => page.getByRole('region', { name: 'Be the referee' });
const desk = (page: Page): Locator => page.getByRole('region', { name: 'Your calls' });
/** Seconds of the match that have passed, as the clock shows them. */
async function passed(page: Page): Promise<number> {
  const [minutes, seconds] = (await clock(page).innerText()).split(':').map(Number);
  return MATCH_SECONDS - minutes! * 60 - seconds!;
}

const bottomOf = async (element: Locator): Promise<number> => {
  const { y, height } = (await element.boundingBox())!;
  return y + height;
};

const faster = (page: Page): Locator => judge(page).getByRole('button', { name: /^Faster/ });

/**
 * Watches until the mistake can be seen. A slow machine presses the key late, and a call counts only
 * for a few seconds. So the last seconds before the mistake run at normal speed.
 */
async function watchUntil(page: Page, { time }: Violation): Promise<void> {
  const until = (moment: number) =>
    expect.poll(() => passed(page), { timeout: 120_000 }).toBeGreaterThan(moment);
  await page.keyboard.press('ArrowRight');
  await expect(faster(page)).toHaveAttribute('aria-pressed', 'true');
  await until(time - 4);
  await page.keyboard.press('ArrowRight');
  await expect(faster(page)).toHaveAttribute('aria-pressed', 'false');
  await until(time);
}

const call = async (page: Page, team: 'blue' | 'red', { rule }: Violation): Promise<void> => {
  await page.keyboard.press(team === 'blue' ? 'ArrowLeft' : 'ArrowRight');
  await page.keyboard.press(`Digit${(PLAY_RULES as readonly string[]).indexOf(rule) + 1}`);
};

/** The official rules do not say whether this counts. So below the last picture there is a link. */
const leaveInTheHand = (page: Page, team: 'blue' | 'red'): Promise<void> =>
  page.evaluate((team) => {
    const { physics, truth } = window;
    const held = { rule: 'P-HELD', team, time: 180, until: 180, isOpen: true, isOurs: true };
    const data = { ...truth, log: [held, ...truth!.log] };
    physics!.dispatchEvent(new MessageEvent('message', { data }));
  }, team);

/** There and back with the keyboard alone. */
async function readTheRule(page: Page, link: string): Promise<void> {
  const rules = page.getByRole('dialog', { name: 'Rules' });
  await desk(page).getByRole('button', { name: link, exact: true }).press('Enter');
  await expect(rules).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(rules).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeHidden();
}

async function open(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const Real = window.Worker;
    window.Worker = class extends Real {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        // Another one makes the sounds.
        if (!/\/worker[^/]*$/.test(`${url}`)) return;
        window.physics = this;
        this.addEventListener('message', ({ data }) => {
          if (data.type === 'truth') window.truth = data;
        });
      }
    };
  });
  await visitWith(page, { settings: { modeId: 'judging', quality: 'fast' } });
}

test('a match is judged from the first call to the mark', async ({ page }) => {
  // More than two minutes on GitHub, and some machines there are half as fast.
  test.slow();
  await open(page);
  await startButton(page).click();
  await expect(judge(page)).toBeVisible(FIRST_PICTURE);
  const first = (measured[0] as Violation[]).find(({ isOpen }) => !isOpen)!;
  await watchUntil(page, first);

  const hint = desk(page).getByText('Drag to look around');
  await expect(hint).toBeHidden();
  await page.keyboard.press('Space');
  await expect(hint).toBeVisible();
  await call(page, first.team === 'blue' ? 'red' : 'blue', first);
  // It does not say what it was, and the match stays for another try.
  await expect(desk(page).getByRole('status')).toContainText('Look at the other robot');
  // On a small notebook, too, the way on is in view below that answer.
  const before = page.viewportSize()!;
  await page.setViewportSize({ width: 1366, height: 641 });
  const goOn = desk(page).getByRole('button', { name: /^Go on/ });
  await expect
    .poll(async () => (await bottomOf(desk(page))) - (await bottomOf(goOn)))
    .toBeGreaterThan(0);
  // The rest is long, and without a graphics card a large picture takes most of a second.
  await page.setViewportSize(before);
  // On a low desk the answer needs the room of the hint.
  await expect(hint).toBeHidden();
  await call(page, first.team, first);
  await expect(desk(page).getByRole('heading', { name: 'Right!' })).toBeVisible();
  // Whoever reads the rule comes back to the ruling, and Space goes on as before.
  await readTheRule(page, 'The rule');
  await expect(desk(page).getByRole('heading', { name: 'Right!' })).toBeVisible();
  await page.keyboard.press('Space');
  await expect(desk(page).getByRole('button', { name: /^Stop/ })).toBeVisible();

  // Nobody waits for the rest: the match ends here, and the last picture is judged.
  await page.evaluate(() => window.physics!.postMessage({ type: 'finish' }));
  await faster(page).click();
  await expect(faster(page)).toHaveAttribute('aria-pressed', 'true');
  for (const side of ['Blue', 'Red']) {
    await expect(desk(page).getByRole('heading', { name: `${side}\u2019s side` })).toBeVisible({
      timeout: 300_000,
    });
    // The drawings are about this side, so what touches the wall is in a container of this team.
    await expect(desk(page).locator(`.rule-picture .container.${side.toLowerCase()}`)).toHaveCount(
      3,
    );
    if (side === 'Blue') await leaveInTheHand(page, 'blue');
    await page.keyboard.press('Enter');
    await expect(desk(page).getByRole('button', { name: /^Go on/ })).toBeVisible();
    if (side === 'Blue') await readTheRule(page, 'Rule not clear');
    await page.keyboard.press('Space');
  }
  await expect(judge(page).getByText(/\d of \d+ seen, 1 wrong call/)).toBeVisible();
  await expect(judge(page).getByRole('button', { name: 'Match 2' })).toBeFocused();
  // Whoever watches a scene from here comes back to it, and can take the next one.
  await waitForButtons(page);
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
  await startButton(page).click();
  await expect(judge(page)).toBeVisible(FIRST_PICTURE);
  await expect.poll(() => passed(page), { timeout: 90_000 }).toBeGreaterThan(1);
  await page.keyboard.press('Escape');
  const pause = pauseMenu(page);
  await expect(pause.getByRole('button', { name: 'Continue' })).toBeFocused();
  // Tab goes round in the pause and does not reach the desk below it.
  for (const name of ['Start again', 'Leave', 'Rules', 'Continue']) {
    await page.keyboard.press('Tab');
    await expect(pause.getByRole('button', { name })).toBeFocused();
  }
  const stopped = await passed(page);
  await page.waitForTimeout(1500);
  expect(await passed(page)).toBe(stopped);
  await pause.getByRole('button', { name: 'Start again' }).click();
  await expect(pause).toBeHidden();
  // What the computer has played already is still there, so nobody waits.
  await expect.poll(() => passed(page)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(pause).toBeVisible();
  await expect(pause.getByText('Your calls are lost')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(pause).toBeHidden();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  // The drawings show the robot that is called. A small window hides them, but they are there.
  await page.keyboard.press('Space');
  await expect(desk(page).getByRole('button', { name: /^Go on/ })).toBeVisible();
  await expect(desk(page).locator('.robot-red')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(desk(page).locator('.robot-red.too-far')).toHaveCount(1);
  await page.keyboard.press('Digit4');
  await page.keyboard.press('Escape');
  await expect(pause.getByText('Your calls are lost')).toBeVisible();
  await pause.getByRole('button', { name: 'Leave' }).click();
  await expect(startButton(page)).toBeVisible();
});
