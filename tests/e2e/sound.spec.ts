/** Whether the page sounds as it should, nobody can hear here. But it must not cost or break anything. */
import type { Page } from '@playwright/test';
import type { ToWorker } from '../../src/app/protocol';
import { PAGE_KEYS } from '../../src/control';
import type { ToMaker } from '../../src/sound/maker';
import { expect, test } from './problems';
import { visitWith } from './visit';

declare global {
  interface Window {
    contexts: AudioContext[];
    /** Finished sounds that were started, and those of them that are over. */
    started: number;
    ended: number;
    /** What goes to the left and to the right loudspeaker. */
    ears: AnalyserNode[];
  }
}

/** Notes down every loudspeaker that the page opens and every sound that it starts. */
const listen = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    Object.assign(window, { contexts: [], started: 0, ended: 0 });
    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) {
        super(options);
        window.contexts.push(this);
      }
    };
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...when) {
      start.apply(this, when);
      if (this.loop) return;
      window.started += 1;
      this.addEventListener('ended', () => (window.ended += 1));
    };
  });
};

const states = (page: Page): Promise<string[]> =>
  page.evaluate(() => window.contexts.map(({ state }) => state));

const startMatch = async (page: Page, mode: string): Promise<void> => {
  await page.getByRole('group', { name: 'Mode' }).getByText(mode).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByLabel('Match display')).toBeVisible({ timeout: 30_000 });
};

/** All parts of the sound that the browser still keeps, after it has cleaned up. */
async function countNodes(page: Page): Promise<number> {
  const browser = await page.context().newCDPSession(page);
  await browser.send('Performance.enable');
  await browser.send('HeapProfiler.collectGarbage');
  const { metrics } = await browser.send('Performance.getMetrics');
  await browser.detach();
  return metrics.find(({ name }) => name === 'AudioHandlers')!.value;
}

test('nothing before the first click, sound in a match, silence in a pause', async ({ page }) => {
  await listen(page);
  await visitWith(page, { settings: { modeId: 'solo-match' } });
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  expect(await states(page)).toEqual([]);

  await startMatch(page, 'Solo match');
  await expect.poll(() => states(page), { timeout: 10_000 }).toEqual(['running']);
  await expect
    .poll(() => page.evaluate(() => window.started), { timeout: 15_000 })
    .toBeGreaterThan(2);
  await page.keyboard.press('Escape');
  await expect.poll(() => states(page)).toEqual(['suspended']);
  await page.keyboard.press('Escape');
  await expect.poll(() => states(page)).toEqual(['running']);

  await page.keyboard.press('KeyM');
  await expect.poll(() => states(page)).toEqual(['suspended']);
  await page.keyboard.press('KeyM');
  await expect.poll(() => states(page)).toEqual(['running']);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(() => states(page)).toEqual(['suspended']);
});

test('a match to judge can be heard while it runs, and not while somebody judges it', async ({
  page,
}) => {
  await listen(page);
  await visitWith(page, { settings: { modeId: 'judging', quality: 'fast' } });
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: /^Stop/ })).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => states(page), { timeout: 15_000 }).toEqual(['running']);
  await page.keyboard.press('Space');
  await expect.poll(() => states(page)).toEqual(['suspended']);
  await page.keyboard.press('Space');
  await expect.poll(() => states(page)).toEqual(['running']);
});

/** The same between two knocks, when only what always sounds is there. */
async function quietest(page: Page): Promise<number> {
  const counts: number[] = [];
  for (let i = 0; i < 6; i++) {
    counts.push(await countNodes(page));
    await page.waitForTimeout(400);
  }
  return Math.min(...counts);
}

const restart = async (page: Page): Promise<void> => {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Start again/ }).click();
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeHidden({ timeout: 30_000 });
  await page.waitForTimeout(700);
};

test('match after match, with sound and without: what sounded once is thrown away', async ({
  page,
}) => {
  await listen(page);
  await visitWith(page, { settings: { pace: 'full' } });
  await startMatch(page, 'Full match');
  await expect.poll(() => states(page), { timeout: 10_000 }).toEqual(['running']);
  await page.waitForTimeout(3000);
  for (const key of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyW'] as const) {
    await page.keyboard.down(key);
    await page.keyboard.press('Space');
    await page.waitForTimeout(1200);
    await page.keyboard.up(key);
  }
  const first = await quietest(page);
  expect(first).toBeGreaterThan(50);
  // Not one part more than after the first match. A slow browser may need a while to clean up.
  const nothingStays = () =>
    expect.poll(() => countNodes(page), { timeout: 40_000 }).toBeLessThanOrEqual(first);
  for (let i = 0; i < 4; i++) await restart(page);
  await nothingStays();
  await page.keyboard.press('KeyM');
  for (let i = 0; i < 3; i++) await restart(page);
  expect(await states(page)).toEqual(['suspended']);
  await page.keyboard.press('KeyM');
  await expect.poll(() => states(page)).toEqual(['running']);
  await nothingStays();
  const [started, ended] = await page.evaluate(() => [window.started, window.ended]);
  expect(started! - ended!).toBeLessThan(25);
});

/** Listens on both sides, just before the loudspeakers. */
const listenOnBothSides = (): void => {
  const { connect } = AudioNode.prototype as { connect: (...to: unknown[]) => AudioNode };
  AudioNode.prototype.connect = function (this: AudioNode, ...to: unknown[]) {
    if (to[0] instanceof AudioDestinationNode) {
      const sides = new ChannelSplitterNode(this.context, { numberOfOutputs: 2 });
      window.ears = [0, 1].map((side) => {
        const ear = new AnalyserNode(this.context, { fftSize: 32768 });
        connect.call(sides, ear, side);
        return ear;
      });
      connect.call(this, sides);
    }
    return connect.apply(this, to);
  } as typeof connect;
};

/**
 * The spectators talk on both sides, as loud as a robot that turns slowly, and now more on one side
 * and now more on the other. Whoever listens for robots sends them home.
 */
const sendSpectatorsHome = (): void => {
  const { postMessage } = Worker.prototype as { postMessage: (...what: unknown[]) => void };
  Worker.prototype.postMessage = function (this: Worker, ...what: unknown[]) {
    const [message] = what as [ToWorker | ToMaker];
    if (message.type !== 'crowd') postMessage.apply(this, what);
  };
};

/** Where it is louder, by 2 dB or more. */
const louderSide = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const [left, right] = window.ears.map((ear) => {
      const wave = new Float32Array(ear.fftSize);
      ear.getFloatTimeDomainData(wave);
      return Math.sqrt(wave.reduce((sum, value) => sum + value ** 2, 0) / wave.length);
    }) as [number, number];
    if (Math.max(left, right) < 1e-4) return 'silence';
    return left > 1.26 * right ? 'left' : right > 1.26 * left ? 'right' : 'the middle';
  });

test('two friends hear their robots side by side, as they sit', async ({ page }) => {
  await listen(page);
  await page.addInitScript(listenOnBothSides);
  await page.addInitScript(sendSpectatorsHome);
  // Two halves need this much. The machines of GitHub begin with a smaller window.
  await page.setViewportSize({ width: 960, height: 400 });
  await visitWith(page, {
    settings: { quality: 'fast', keysChecked: ['friends-arrows'], volume: 3 },
  });
  await page.getByRole('button', { name: /^Two players/ }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('timer')).toHaveText(/2:5\d/, { timeout: 40_000 });
  // Whoever turns on the spot hits nothing.
  for (const [key, side] of [
    ['KeyA', 'left'],
    ['ArrowRight', 'right'],
  ] as const) {
    await page.keyboard.down(key);
    await expect.poll(() => louderSide(page), { timeout: 15_000 }).toBe(side);
    await page.keyboard.up(key);
    await expect.poll(() => louderSide(page), { timeout: 15_000 }).toBe('silence');
  }
  await page.keyboard.press('Escape');
  await expect.poll(() => states(page)).toEqual(['suspended']);
  // The replay of both can be heard, and whoever leaves it is back in the silent pause.
  await page.keyboard.press(PAGE_KEYS.replay);
  await expect.poll(() => states(page), { timeout: 15_000 }).toEqual(['running']);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  await expect.poll(() => states(page)).toEqual(['suspended']);
});

test('the volume is asked for, shown, and kept', async ({ page }) => {
  await visitWith(page, {});
  await page.getByRole('button', { name: 'Settings' }).click();
  const sound = page.getByRole('group', { name: 'Sound' });
  await expect(sound.getByLabel('Medium')).toBeChecked();
  await sound.getByText('High').click();
  await page.keyboard.press('KeyM');
  await expect(sound.getByLabel('Off')).toBeChecked();
  await page.keyboard.press('KeyM');
  await expect(sound.getByLabel('High')).toBeChecked();
  await sound.getByText('Low').click();
  await page.reload();
  await startMatch(page, 'Free practice');
  await page.keyboard.press('Escape');
  const paused = page.getByRole('dialog', { name: 'Paused' }).getByRole('group', { name: 'Sound' });
  await expect(paused.getByLabel('Low')).toBeChecked();
  await page.keyboard.press('KeyM');
  await expect(paused.getByLabel('Off')).toBeChecked();
});

const SILENT = {
  'without a loudspeaker': () => {
    window.AudioContext = class {
      constructor() {
        throw new DOMException('No output device', 'NotSupportedError');
      }
    } as never;
  },
  'without the interface for sound': () => {
    Reflect.deleteProperty(window, 'AudioContext');
  },
  'with a loudspeaker that never answers': () => {
    AudioContext.prototype.resume = () => Promise.reject(new DOMException('No', 'NotAllowedError'));
    Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'suspended' });
  },
} as const;

for (const [how, prepare] of Object.entries(SILENT)) {
  test(`${how} the game goes on in silence`, async ({ page }) => {
    await page.addInitScript(prepare);
    await visitWith(page, {});
    await startMatch(page, 'Solo match');
    await page.keyboard.press('KeyM');
    await page.keyboard.press('KeyM');
    await expect(page.getByRole('timer')).toHaveText(/2:5\d/, { timeout: 30_000 });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^End and count/ }).click();
    await expect(page.getByLabel('Result', { exact: true })).toBeVisible({ timeout: 20_000 });
  });
}
