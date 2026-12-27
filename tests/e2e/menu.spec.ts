/** The home page and the pause menu: what is in view, what is remembered, and what starts what. */
import type { Locator, Page } from '@playwright/test';
import { MODES } from '../../src/modes';
import { SKILLS } from '../../src/progress/path';
import { ROBOTS } from '../../src/robots';
import { drawRarely } from './draw-rarely';
import { holdView } from './hold-view';
import { chooseMode, pauseMenu, playMode, resultPage, startButton, startMatch } from './pages';
import { expect, test } from './problems';
import { result, visitWith } from './visit';

// Wide enough for the names of all robots, small enough for a machine without a graphics card.
test.use({ viewport: { width: 900, height: 506 } });

const [classBot, treeLifter, rollerTube] = ROBOTS;

const open = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const back = (page: Page) => page.getByRole('button', { name: 'Back' }).click();
const chosen = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Robot' }).getByRole('radio', { name, exact: true });
/** The list or table right under a heading. */
const under = (page: Page, heading: string): Locator =>
  page
    .locator('section', { has: page.getByRole('heading', { name: heading, exact: true }) })
    .last();

test('the first press counts, however late the first picture comes', async ({ page }) => {
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 0;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Robot', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(classBot!.name);
});

test('plate, robot page and recipe speak of the robot that was chosen', async ({ page }) => {
  await drawRarely(page);
  await page.goto('/');
  for (const robot of ROBOTS) {
    await chosen(page, robot.name).check({ force: true });
    await open(page, 'Robot');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(robot.name);
    await expect(page.getByText(robot.summary)).toBeVisible();
    await expect(page.locator('.robot-facts div', { hasText: 'in one trip' })).toContainText(
      String(robot.capacity),
    );
    await expect(under(page, 'How to build a tree').locator('li strong')).toHaveText(
      robot.recipe.map(({ text }) => text),
    );
    await back(page);
    await expect(page.getByRole('button', { name: 'Robot', exact: true })).toBeFocused();
  }
});

const group = (page: Page, name: string): Locator =>
  page.getByRole('group', { name: 'What to do' }).getByRole('radio', { name });

/** Every group gets four entries at least, with names as long as the longest. */
const fillGroups = (page: Page): Promise<void> =>
  page.evaluate(() => {
    for (const list of document.querySelectorAll('.front .modes')) {
      while (list.querySelectorAll('.mode').length < 4) {
        const entry = list.querySelector('.mode')!.cloneNode(true) as HTMLElement;
        for (const input of entry.querySelectorAll('input')) input.name = 'made-up';
        (entry.querySelector('span') ?? entry.firstChild!).textContent = 'Last 30 seconds';
        list.append(entry);
      }
    }
  });

for (const [width, height] of [
  [1366, 768],
  [1366, 641],
  [1280, 720],
  [1024, 640],
  [1920, 1080],
  [640, 360],
] as const) {
  test(`at ${width} x ${height} all that starts a match is in view @everywhere`, async ({
    page,
  }) => {
    await drawRarely(page);
    await page.setViewportSize({ width, height });
    // Without a graphics card a fine picture of this size takes longer than the test has.
    await visitWith(page, {
      settings: { modeId: 'bot-match', botSkill: 'champion', quality: 'fast' },
    });
    await fillGroups(page);
    for (const name of ['Think', 'Train', 'Play']) {
      await page.locator('.group', { hasText: name }).click();
      const entries = page.locator('.front .mode:visible');
      const own = MODES.filter(({ group }) => group === name.toLowerCase());
      await expect(entries).toHaveCount(Math.max(4, own.length));
      for (const entry of await entries.all()) await expect(entry).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('button', { name: /^Two players/ })).toBeInViewport({ ratio: 1 });
    }
    for (const name of ['Champion', 'Hard']) {
      await expect(page.locator('.front label', { hasText: name })).toBeInViewport({ ratio: 1 });
    }
    await expect(page.locator('.picker label', { hasText: classBot!.name })).toBeInViewport({
      ratio: 1,
    });
    // Both speeds stand side by side.
    for (const text of ['calm speed', 'Bot: full speed']) {
      await expect(page.getByText(text, { exact: true })).toBeInViewport({ ratio: 1 });
    }
    for (const name of [
      /^Next step/,
      /^Path/,
      'Start',
      /^Two players/,
      /^Tournament/,
      'Next robot of the bot',
      'Settings',
      'Full screen',
    ]) {
      await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    }
    await expect(page.getByText('Not affiliated')).toBeInViewport({ ratio: 1 });
  });
}

/** Everything that the yellow button may say, the longest name of a robot included. */
const OFFERS = [
  ...SKILLS.map(({ title }) => title),
  ...ROBOTS.map(({ name }) => `Try it with ${name}`),
  'Try another situation',
  'Beat your 123.4 s',
];

/**
 * In rooms of these heights, or in the whole window: what is cut off, or lies on something else, with
 * each offer on the button and with each mode chosen. Not every computer draws letters equally wide
 * and high. So the letters are a little wider here, and a quarter of a rem has to stay free.
 */
const cutOff = (page: Page, heights: readonly number[] = []): Promise<string[]> =>
  page.evaluate(
    ([offers, rooms]) => {
      const room = document.querySelector<HTMLElement>('#ui')!;
      const front = room.querySelector<HTMLElement>('.front')!;
      front.style.letterSpacing = '0.02em';
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const title = front.querySelector('.offer strong')!;
      const box = (part: string): DOMRect => front.querySelector(part)!.getBoundingClientRect();
      const faults: string[] = [];
      const look = (what: string): void => {
        const { height } = room.getBoundingClientRect();
        const [head, next, go] = [box('h1'), box('.next'), box('.go')] as const;
        const [links, last] = [box('.pages-nav'), box('footer')] as const;
        const isWhole = head.top >= 0 && last.bottom <= height;
        const free = links.top - go.bottom - parseFloat(getComputedStyle(front).rowGap);
        const isApart = next.top >= head.bottom && free >= rem / 4;
        if (!isWhole || !isApart) faults.push(`${innerWidth} x ${height}: ${what}`);
      };
      for (const height of rooms.length > 0 ? rooms : [innerHeight]) {
        room.style.height = `${height}px`;
        for (const mode of front.querySelectorAll<HTMLInputElement>('[name="home-mode"]')) {
          mode.click();
          look(mode.value);
        }
        // The last mode has no bot. A full match needs the most room.
        front.querySelector<HTMLInputElement>('[value="bot-match"]')!.click();
        for (const offer of offers) {
          title.textContent = offer;
          look(offer);
        }
      }
      return faults;
    },
    [OFFERS, heights] as const,
  );

for (const steps of [[], ['bumper']]) {
  const who = steps.length === 0 ? 'on the first visit' : 'after the first step';
  test(`${who} the menu fits into a window of any height`, async ({ page }) => {
    // Nobody looks at the field here, and so many sizes of it would take long.
    await holdView(page);
    // As narrow as this, the text has the same size in every height.
    await page.setViewportSize({ width: 640, height: 800 });
    await visitWith(page, { steps });
    const game = page.getByText('Build trees out of foam');
    await expect(game).toBeVisible({ visible: steps.length === 0 });
    const heights = Array.from({ length: 56 }, (_, index) => 360 + 8 * index);
    expect(await cutOff(page, heights)).toEqual([]);
  });

  test(`${who} the menu fits into ordinary windows, with every size of the text`, async ({
    page,
  }) => {
    await holdView(page);
    await visitWith(page, { steps });
    for (const [width, height] of [
      [640, 360],
      [960, 540],
      [1024, 600],
      [1280, 585],
      [1366, 641],
      [1366, 768],
      [1920, 1080],
    ] as const) {
      await page.setViewportSize({ width, height });
      for (const textSize of ['normal', 'large', 'largest']) {
        await page
          .locator(`[name="home-text"][value="${textSize}"]`)
          .evaluate((answer: HTMLInputElement) => answer.click());
        expect(await cutOff(page), textSize).toEqual([]);
        await expect(page.locator('html')).toHaveAttribute('data-text-size', textSize);
      }
    }
  });
}

for (const [width, height] of [
  [1366, 641],
  [1366, 768],
  [1024, 640],
] as const) {
  test(`at ${width} x ${height} the pause menu needs no scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await visitWith(page, {
      settings: { modeId: 'bot-match', botSkill: 'champion', level: 'medium', quality: 'fast' },
    });
    await startMatch(page);
    await page.keyboard.press('Escape');
    const pause = pauseMenu(page);
    for (const name of ['Full screen', 'Continue', 'Start again', 'Leave']) {
      await expect(pause.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    }
    for (const name of ['Robot speed', 'Camera', 'Picture quality']) {
      await expect(pause.getByRole('group', { name })).toBeInViewport({ ratio: 1 });
    }
    const hidden = await pause
      .locator('.column-main')
      .evaluate((column) => column.scrollHeight - column.clientHeight);
    expect(hidden).toBeLessThanOrEqual(0);
  });
}

test('on a small notebook every step of a tree is in view', async ({ page }) => {
  await drawRarely(page);
  await page.setViewportSize({ width: 1366, height: 641 });
  await page.goto('/');
  await open(page, 'Robot');
  const steps = page.locator('.robot-page .recipe li');
  await expect(steps).toHaveCount(classBot!.recipe.length);
  for (const step of await steps.all()) await expect(step).toBeInViewport({ ratio: 1 });
});

test('the pause menu shows the steps of the robot in the match', async ({ page }) => {
  await visitWith(page, { settings: { robotId: rollerTube!.id, quality: 'fast' } });
  await startMatch(page);
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'How to build a tree' }).click();
  await expect(page.getByRole('dialog').locator('.recipe li strong')).toHaveText(
    rollerTube!.recipe.map(({ text }) => text),
  );
});

test('every best score stands under its own robot, with its help and its speed', async ({
  page,
}) => {
  await drawRarely(page);
  await visitWith(page, {
    settings: { modeId: 'solo-match' },
    results: [
      result(-30),
      result(110),
      result(220, { robotId: treeLifter!.id, level: 'hard', pace: 'full' }),
      result(900, { robotId: treeLifter!.id, treeValue: 90 }),
      result(330, { robotId: rollerTube!.id, modeId: 'free-practice', level: 'medium' }),
      result(100, { pace: 'full' }),
    ],
  });
  const best = page.getByRole('region', { name: 'Play' }).locator('.best');
  await expect(best).toHaveText('Best 110 Easy, calm speed');
  await chosen(page, 'Tree Lifter').check({ force: true });
  await expect(best).toHaveText('Best 220 Hard, full speed');
  await chosen(page, 'Roller Tube').check({ force: true });
  await expect(best).toHaveText('');

  await open(page, 'Results');
  const cells = (mode: string) => page.getByRole('row', { name: mode }).first().getByRole('cell');
  const withOthers = (...first: string[]) => ROBOTS.map((_, i) => first[i] ?? 'Not yet');
  await expect(cells('Solo match')).toHaveText(
    withOthers('110Easy, calm speed', '220Hard, full speed'),
  );
  await expect(cells('Free practice')).toHaveText(
    withOthers('Not yet', 'Not yet', '330Medium, calm speed'),
  );
  // The best one of all is missing above, and both places say why.
  await expect(page.getByText('Only matches with 140 points for a finished tree.')).toBeVisible();
  await expect(page.getByRole('row', { name: /900$/ })).toContainText('calm speed, 90 per tree');
});

test('all stored matches can be seen, and deleting them asks first', async ({ page, context }) => {
  await drawRarely(page);
  await visitWith(page, { results: Array.from({ length: 30 }, (_, i) => result(i * 10)) });
  await open(page, 'Results');
  const matches = page.getByRole('table').last().locator('tbody tr');
  await expect(matches).toHaveCount(7);
  await page.getByRole('button', { name: 'Show all 30' }).click();
  await expect(matches).toHaveCount(30);

  // While the question is open, no arrow changes the robot, and another tab finishes a match.
  await page.getByRole('button', { name: 'Delete all results' }).click();
  await page.keyboard.press('ArrowRight');
  await expect(chosen(page, classBot!.name)).toBeChecked();
  // Leaving the page is no answer: the question is gone afterwards.
  await page.keyboard.press('Escape');
  await open(page, 'Results');
  await expect(page.getByText('Delete every result and every star?')).toBeHidden();
  await page.getByRole('button', { name: 'Delete all results' }).click();
  const other = await context.newPage();
  await other.goto('/');
  await other.evaluate(
    (data) => {
      localStorage.setItem('habitat-rebuilder:results', JSON.stringify({ version: 1, data }));
    },
    Array.from({ length: 31 }, (_, i) => result(i * 10)),
  );
  await other.close();
  await expect(matches).toHaveCount(31);
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.getByText('No results yet.')).toBeFocused();
});

for (const [name, vendor, lines] of [
  ['Safari says how long it keeps the results', 'Apple Computer, Inc.', 1],
  ['any other browser keeps the results and says nothing', 'Google Inc.', 0],
] as const) {
  test(name, async ({ page }) => {
    await drawRarely(page);
    await page.addInitScript(
      (value) => Object.defineProperty(navigator, 'vendor', { value }),
      vendor,
    );
    await visitWith(page, { results: [result(10)] });
    await open(page, 'Results');
    await expect(page.getByRole('button', { name: 'Delete all results' })).toBeVisible();
    await expect(page.getByText(/^Safari deletes your results/)).toHaveCount(lines);
  });
}

test('the help level sets the robot speed until the player chooses one', async ({ page }) => {
  await drawRarely(page);
  const speed = (name: string): Locator =>
    page.getByRole('group', { name: 'Robot speed' }).getByRole('radio', { name });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(speed('Calm')).toBeChecked();
  await page.keyboard.press('Escape');
  await page.getByRole('group', { name: 'Help' }).getByText('Hard', { exact: true }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(speed('Normal')).toBeChecked();
  await expect(page.locator('.go .speed')).toHaveText('normal speed');
  await page.getByRole('group', { name: 'Robot speed' }).getByText('Full', { exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('group', { name: 'Help' }).getByText('Medium', { exact: true }).click();
  await page.getByRole('group', { name: 'Help' }).getByText('Easy', { exact: true }).click();
  await expect(page.locator('.go .speed')).toHaveText('full speed');
  await page.reload();
  await expect(page.locator('.go .speed')).toHaveText('full speed');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(speed('Full')).toBeChecked();
});

test('a click on the speed that is already on is a choice, too', async ({ page }) => {
  await drawRarely(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('group', { name: 'Robot speed' }).getByText('Calm', { exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('group', { name: 'Help' }).getByText('Hard', { exact: true }).click();
  await expect(page.locator('.go .speed')).toHaveText('calm speed');
});

test('breakdowns and the start direction are as the player wants, also after a reload', async ({
  page,
}) => {
  await drawRarely(page);
  const breakdowns = (name: string): Locator =>
    page.getByRole('group', { name: 'Breakdowns' }).getByRole('radio', { name });
  const direction = page.getByRole('group', { name: 'Start direction' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(breakdowns('Off')).toBeChecked();
  await page.getByRole('group', { name: 'Breakdowns' }).getByText('On', { exact: true }).click();
  await expect(direction.getByRole('radio', { name: 'Containers' })).toBeChecked();
  await direction.getByText('Nursery', { exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(breakdowns('On')).toBeChecked();
  await expect(direction.getByRole('radio', { name: 'Nursery' })).toBeChecked();
});

test('the mode is remembered after leaving a match and after a reload', async ({ page }) => {
  await page.goto('/');
  const solo = page.getByRole('radio', { name: 'Solo match' });
  await playMode(page, 'Solo match');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /^Leave/ }).click();
  await expect(solo).toBeChecked();
  await page.reload();
  await expect(solo).toBeChecked();
});

test('every mode is under its group, and each group remembers its last one', async ({ page }) => {
  await drawRarely(page);
  await page.goto('/');
  const front = page.getByRole('region', { name: 'Play' });
  const mode = (name: string) => front.getByRole('radio', { name, exact: true });
  await expect(group(page, 'Play')).toBeChecked();
  await expect(mode('Free practice')).toBeChecked();
  for (const { title, group: own } of MODES.filter((one) => one.group)) {
    await page.locator(`.group:has([value="${own}"])`).click();
    await expect(mode(title)).toBeVisible();
  }

  // With the keyboard alone: down to another mode, over to another group, and back.
  await group(page, 'Play').check({ force: true });
  await mode('Free practice').focus();
  await page.keyboard.press('ArrowDown');
  await expect(mode('Solo match')).toBeChecked();
  await group(page, 'Play').focus();
  await page.keyboard.press('ArrowRight');
  await expect(mode('Precision')).toBeChecked();
  await mode('Ramp run').check({ force: true });
  await group(page, 'Play').check({ force: true });
  await expect(mode('Solo match')).toBeChecked();
  await group(page, 'Train').check({ force: true });
  await expect(mode('Ramp run')).toBeChecked();

  await page.reload();
  await expect(group(page, 'Train')).toBeChecked();
  await expect(mode('Ramp run')).toBeChecked();
});

test('what opens a page is there, beside the mode that can start', async ({ page }) => {
  await drawRarely(page);
  await page.goto('/');
  await page.locator('.group', { hasText: 'Think' }).click();
  await expect(page.getByRole('radio', { name: 'Be the referee' })).toBeChecked();
  await expect(startButton(page)).toBeVisible();
  // Bots drive both robots, so there is nothing to choose about them.
  for (const name of ['Champion', 'Hard']) {
    await expect(page.locator('.front label', { hasText: name })).toBeHidden();
  }
  // With the keyboard alone: from the mode on to a page, and Enter opens it.
  await page.getByRole('radio', { name: 'Be the referee' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: 'Compare robots' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Compare the robots');
  await back(page);
  await expect(page.getByRole('button', { name: 'Compare robots' })).toBeFocused();
});

test('the yellow button shows the Enter sign only when Enter presses it', async ({ page }) => {
  await page.goto('/');
  const sign = page.locator('.front .offer .icon');
  await expect(sign).toBeVisible();
  // Back from a page the focus is on what opened it, and Enter would open it once more.
  await open(page, 'Settings');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeFocused();
  await expect(sign).toBeHidden();
  await page.locator('.front .main-button').focus();
  await expect(sign).toBeVisible();
});

test('the menu does not move away from under the pointer when it appears', async ({ page }) => {
  await page.goto('/');
  // It appears once more, and this time its movement stops at the first moment and at the last.
  const [first, last] = await page.locator('.front').evaluate((front: HTMLElement) => {
    front.hidden = true;
    front.getBoundingClientRect();
    front.hidden = false;
    const at = (): number[][] =>
      [...front.querySelectorAll('label, button')].map((one) => {
        const { x, y } = one.getBoundingClientRect();
        return [x, y];
      });
    const moving = front.getAnimations({ subtree: true });
    for (const one of moving) {
      one.pause();
      one.currentTime = 0;
    }
    const before = at();
    for (const one of moving) one.finish();
    return [before, at()];
  });
  expect(first!.length).toBeGreaterThan(5);
  expect(first).toEqual(last);
});

test('the arrows go through all entries, also those that open a page', async ({ page }) => {
  await drawRarely(page);
  await page.goto('/');
  const robot = page.locator('.picker input:checked');
  const before = await robot.inputValue();
  const tournament = page.getByRole('button', { name: 'Tournament' });
  await chooseMode(page, 'Full match');
  await page.keyboard.press('ArrowRight');
  await expect(tournament).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Full match' })).toBeChecked();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Free practice' })).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await expect(tournament).toBeFocused();
  await expect(robot).toHaveValue(before);
});

test('the next step starts from every group and leaves its own one open', async ({ page }) => {
  await page.goto('/');
  await page.locator('.group', { hasText: 'Think' }).click();
  await startMatch(page, page.getByRole('button', { name: /^Next step/ }));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /^Leave/ }).click();
  await expect(group(page, 'Play')).toBeChecked();
  await expect(startButton(page)).toBeVisible();
});

test('in a small window the plate shows one name, and the change is still spoken', async ({
  page,
}) => {
  await drawRarely(page);
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Next robot' }).click();
  const names = page.locator('.picker strong');
  await expect(names.filter({ hasText: 'Tree Lifter' })).toBeVisible();
  await expect(names.filter({ hasText: 'Roller Tube' })).toBeHidden();
  await expect(page.getByRole('main').getByRole('status')).toHaveText(
    `Tree Lifter, 2 of ${ROBOTS.length}`,
  );
});

test('the button for the full screen fills the screen and gives it back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await page.getByRole('button', { name: 'Leave full screen' }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  await expect(page.getByRole('button', { name: 'Full screen', exact: true })).toBeVisible();
});

test('the result says so when the browser cannot keep it', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await page.goto('/');
  await startMatch(page);
  await page.waitForTimeout(1000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /^End and count/ }).click();
  const shown = resultPage(page);
  await expect(shown).toContainText('Not saved:', { timeout: 30_000 });
  await expect(shown).toContainText('Place one block first');
  // Nothing was earned and nothing was paid.
  await expect(shown.getByRole('button', { name: 'All points' })).toBeHidden();
});
