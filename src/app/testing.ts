/**
 * The page for a test: the picture, the sound, the menus and the physics only write down what they
 * are asked for. Whoever uses this has to import nothing of the page itself. Every test gets a new one.
 */
import { afterEach, beforeEach, vi } from 'vitest';
import { BUILDING_PLANS } from '../control/bot';
import type { MatchResult } from '../modes/types';
import { loadSettings, type Settings } from '../progress';
import { ROBOTS } from '../robots';
import { matchResult } from '../ui/logic/testing';
import type { UiActions } from '../ui/types';
import { Game } from './game';

const recorder = () =>
  new Proxy({} as Record<string, ReturnType<typeof vi.fn>>, {
    // With a `then` it would look like something to wait for.
    get: (calls, name: string) => (name === 'then' ? undefined : (calls[name] ??= vi.fn())),
  });
/** Something to wait for that is there already. So most tests do not have to wait for a picture. */
const AT_ONCE = { then: (go: () => void): void => go() };
export let view = recorder();
export let ui = recorder();
export let sound = recorder();
export let actions: UiActions;
let bringView: () => Promise<typeof view>;
vi.mock('../render', () => ({ createGameView: () => bringView() }));
vi.mock('../sound', () => ({ createSoundView: () => sound }));
vi.mock('../ui', () => ({
  createGameUi: (_root: unknown, _data: unknown, given: UiActions) => {
    actions = given;
    return ui;
  },
}));

export let worker: {
  onmessage: (event: unknown) => void;
  sent: { type: string }[];
  terminate: () => void;
};
class FakeWorker {
  onmessage = (): void => {};
  sent: { type: string }[] = [];
  terminate = vi.fn();
  constructor() {
    worker = this;
  }
  postMessage(message: { type: string }): void {
    this.sent.push(message);
  }
}

/** What the browser keeps for the page. */
export let stored: Map<string, string>;
export let canvas: EventTarget;

beforeEach(async () => {
  vi.useFakeTimers();
  [sound, stored] = [recorder(), new Map()];
  const page = Object.assign(new EventTarget(), {
    innerWidth: 1280,
    innerHeight: 720,
    setTimeout: (act: () => void, ms: number) => setTimeout(act, ms),
  });
  vi.stubGlobal('window', page);
  vi.stubGlobal(
    'document',
    Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }),
  );
  vi.stubGlobal('requestAnimationFrame', vi.fn());
  vi.stubGlobal('Worker', FakeWorker);
  // The strategy lab takes one worker then.
  vi.stubGlobal('navigator', { hardwareConcurrency: 1 });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  });
  canvas = Object.assign(new EventTarget(), {
    classList: { add: vi.fn(), remove: vi.fn() },
    setPointerCapture: vi.fn(),
    getContext: () => null,
  });
  vi.stubGlobal('WheelEvent', { DOM_DELTA_PIXEL: 0 });
  vi.stubGlobal('HTMLButtonElement', class {});
  await openPage();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/**
 * Opens the page once more, up to where it waits for the picture. A test that hands out the picture
 * by itself can let it take longer, or fail.
 */
export async function openPage(handOut = async (): Promise<typeof view> => view): Promise<void> {
  [view, ui] = [recorder(), recorder()];
  view.firstPicture!.mockReturnValue(AT_ONCE);
  view.stats!.mockReturnValue({ fps: 60, quality: 'balanced' });
  bringView = handOut;
  new Game(canvas as unknown as HTMLCanvasElement, {} as HTMLElement, 'test');
  await vi.dynamicImportSettled();
}

export const [first, second, third] = ROBOTS.map((robot) => robot.id) as [string, string, string];
export const choose = (change: Partial<Settings>): void =>
  actions.changeSettings({ ...loadSettings(), ...change });
export const SETUP = { robots: [{ team: 'red' }, { team: 'blue' }] };
export const FIRST = { scene: { is: 'the first' }, status: { elapsed: 0, scores: {} } };
/** Answers with what the game had asked for, or with something else that was still on its way. */
export const answerReady = (change: object = {}): void => {
  const asked = worker.sent.filter(({ type }) => type === 'start').at(-1) as { options?: object };
  const options = { ...asked.options, ...change };
  worker.onmessage({ data: { type: 'ready', setup: SETUP, options, first: FIRST } });
};
export const startMatch = (): void => {
  actions.start('free-practice');
  answerReady();
};
export const CHOICE = { robotId: 'tree-lifter', pace: 'full', treeValue: 140 } as const;
/** The strategy lab plays three matches, one with each plan, in the worker that was made last. */
export const compare = (): void => {
  actions.lab.choose(CHOICE);
  actions.lab.compare();
  vi.advanceTimersByTime(100_000);
  for (const plan of BUILDING_PLANS) {
    worker.onmessage({
      data: { type: 'done', run: { plan, seed: 1, seconds: [], result: { score: { total: 0 } } } },
    });
  }
};
export const LAB_REVIEW = {
  ...{ type: 'review', clips: [], moments: [], start: 0, end: 181 },
  ...{ setup: SETUP, from: 90, first: FIRST },
};
/** The page draws once. */
export const picture = (nowMs = 0): void =>
  vi.mocked(requestAnimationFrame).mock.lastCall![0](nowMs);
export const shownRobots = (): unknown[] => view.showIdle!.mock.calls.map(([id]) => id);
export const pointer = (
  type: string,
  clientX: number,
  clientY: number,
  more: object = {},
): boolean =>
  canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, clientX, clientY, ...more }));
export const press = (code: string): boolean =>
  window.dispatchEvent(Object.assign(new Event('keydown'), { code }));
/** False when the page takes the key, so that the browser does nothing of its own. */
export const key = (type: 'keydown' | 'keyup', code: string, more: object = {}): boolean =>
  window.dispatchEvent(
    Object.assign(new Event(type, { cancelable: true }), { code, key: code, ...more }),
  );
export const startTwo = (modeId = 'friend-match', crew = false): void => {
  actions.start(modeId, undefined, crew);
  answerReady();
};
/** The last message of this kind to the worker. */
export const lastOf = (type: string): object | undefined =>
  worker.sent.filter((message) => message.type === type).at(-1);
/** What everybody holds, as the worker hears it with the next picture. */
export const held = (): unknown => {
  update();
  picture();
  const { hands } = lastOf('input') as { hands: { held: string[] }[] };
  return hands.map((hand) => hand.held);
};

/** The robot stands at the start with an empty hand, and nothing has counted yet. */
export const STATUS = {
  robot: { team: 'blue', carrying: 0, toolPoint: [0, 0.2, 1] },
  scores: {},
  elapsed: 9,
  remaining: null,
  rewinds: 0,
  canRewind: false,
};
/** One moment of a running match, as the worker tells it. */
export const update = (change: object = {}, more: object = {}): void => {
  const nothing = { status: STATUS, scene: {}, events: [], moments: [], result: null };
  worker.onmessage({ data: { type: 'update', update: { ...nothing, ...change }, ...more } });
};

export function result(total: number): MatchResult {
  const nothing = matchResult();
  return { ...nothing, score: { ...nothing.score, total, earned: total } };
}
export function finishMatch(
  total: number,
  change: Partial<MatchResult> = {},
  stepId?: string,
): void {
  actions.start(change.modeId ?? 'solo-match', stepId);
  answerReady();
  update({ result: { ...result(total), ...change } });
}
