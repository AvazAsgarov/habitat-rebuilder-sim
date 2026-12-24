import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { PAGE_KEYS } from '../control';
import type { MatchResult } from '../modes/types';
import { DEFAULT_SETTINGS, loadResults, loadSettings, saveResult } from '../progress';
import { ROBOTS } from '../robots';
import type { UiActions } from '../ui/types';
import { Game } from './game';

/** The picture and the menus only write down what they are asked for. */
const recorder = () =>
  new Proxy({} as Record<string, ReturnType<typeof vi.fn>>, {
    get: (calls, name: string) => (calls[name] ??= vi.fn()),
  });
let view = recorder();
let ui = recorder();
let actions: UiActions;
vi.mock('../render', () => ({ createGameView: () => view }));
vi.mock('../ui', () => ({
  createGameUi: (_root: unknown, _data: unknown, given: UiActions) => {
    actions = given;
    return ui;
  },
}));

let worker: { onmessage: (event: unknown) => void; sent: { type: string }[] };
class FakeWorker {
  onmessage = (): void => {};
  sent: { type: string }[] = [];
  constructor() {
    worker = this;
  }
  postMessage(message: { type: string }): void {
    this.sent.push(message);
  }
}

let stored: Map<string, string>;
let canvas: EventTarget;
const [first, second, third] = ROBOTS.map((robot) => robot.id) as [string, string, string];

beforeEach(() => {
  vi.useFakeTimers();
  [view, ui, stored] = [recorder(), recorder(), new Map()];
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
  view.stats!.mockReturnValue({ fps: 60, quality: 'balanced' });
  vi.stubGlobal('WheelEvent', { DOM_DELTA_PIXEL: 0 });
  new Game(canvas as unknown as HTMLCanvasElement, {} as HTMLElement, 'test');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const choose = (change: Partial<typeof DEFAULT_SETTINGS>): void =>
  actions.changeSettings({ ...loadSettings(), ...change });
const shownRobots = (): unknown[] => view.showIdle!.mock.calls.map(([id]) => id);
const pointer = (type: string, clientX: number, clientY: number, more: object = {}): boolean =>
  canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, clientX, clientY, ...more }));
const press = (code: string): boolean =>
  window.dispatchEvent(Object.assign(new Event('keydown'), { code }));

const result = (total: number): MatchResult => ({
  team: 'blue',
  seed: 1,
  modeId: 'solo-match',
  robotId: first,
  level: 'easy',
  treeValue: 140,
  seconds: 180,
  score: { total, earned: total, endPenalties: 0, playPenalties: 0, trees: 0 } as never,
  log: [],
});
function finishMatch(total: number): void {
  actions.start('solo-match');
  worker.onmessage({ data: { type: 'ready', setup: {}, options: { team: 'blue' } } });
  const update = { status: {}, scene: {}, events: [], moments: [], result: result(total) };
  worker.onmessage({ data: { type: 'update', update } });
}

test('the picture shows the robot that was chosen, and of quick changes only the last one', () => {
  expect(shownRobots()).toEqual([first]);
  choose({ robotId: second });
  choose({ robotId: third });
  vi.runAllTimers();
  expect(shownRobots()).toEqual([first, third]);
  actions.start('free-practice');
  actions.quit();
  expect(shownRobots()).toEqual([first, third, third]);
});

test('a change of something else does not build the robot again', () => {
  choose({ pieceLook: 'white', modeId: 'solo-match' });
  vi.runAllTimers();
  expect(shownRobots()).toEqual([first]);
});

test('the picture hears what the menu hides, once per change', () => {
  const covered = { left: 0.4, bottom: 0.1 };
  actions.cover(covered);
  actions.cover({ ...covered });
  vi.runAllTimers();
  expect(view.showIdle!.mock.calls.slice(1)).toEqual([[first, { covered }]]);
  actions.start('free-practice');
  actions.quit();
  expect(view.showIdle!.mock.lastCall).toEqual([first, { covered }]);
});

test('a change here does not turn back what another tab has chosen', () => {
  const here = loadSettings();
  stored.set(
    'habitat-rebuilder:settings',
    JSON.stringify({ version: 1, data: { ...here, robotId: third, level: 'hard' } }),
  );
  actions.changeSettings({ ...here, pieceLook: 'white' });
  expect(loadSettings()).toMatchObject({ robotId: third, level: 'hard', pieceLook: 'white' });
});

test('a result of another tab appears here and counts as the best', () => {
  saveResult(result(450));
  window.dispatchEvent(Object.assign(new Event('storage'), { key: 'habitat-rebuilder:results' }));
  expect(ui.showHome!.mock.lastCall![1]).toMatchObject([{ total: 450 }]);
  finishMatch(300);
  expect(ui.showResult!.mock.lastCall).toMatchObject([{}, { best: { total: 450 }, saved: true }]);
  expect(loadResults().map(({ total }) => total)).toEqual([300, 450]);
});

test('says so when the browser did not keep the result', () => {
  localStorage.setItem = () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
  finishMatch(120);
  expect(ui.showResult!.mock.lastCall).toMatchObject([{}, { best: null, saved: false }]);
  actions.quit();
  expect(ui.showHome!.mock.lastCall![1]).toMatchObject([{ total: 120 }]);
});

/** One picture of a match that goes on. */
const play = (remaining: number | null = null): void => {
  const update = { status: { remaining }, scene: {}, events: [], moments: [], result: null };
  worker.onmessage({ data: { type: 'update', update } });
};
function startMatch(): void {
  actions.start('free-practice');
  worker.onmessage({ data: { type: 'ready', setup: {}, options: { team: 'blue' } } });
}

test('a slow picture brings one line of help, and none in the pause menu', () => {
  startMatch();
  view.stats!.mockReturnValue({ fps: 20, quality: 'fast' });
  for (let second = 0; second < 9; second++) {
    play();
    vi.advanceTimersByTime(1000);
  }
  expect(ui.showSpeedHelp!.mock.lastCall).toEqual(['slow-at-lowest']);
  actions.pause();
  play();
  expect(ui.showSpeedHelp!.mock.lastCall).toEqual([null]);
});

test('leaving the full screen pauses the match, entering it does not', () => {
  startMatch();
  const change = (element: object | null): void => {
    Object.assign(document, { fullscreenElement: element });
    document.dispatchEvent(new Event('fullscreenchange'));
  };
  change({});
  expect(ui.showPause).not.toHaveBeenCalled();
  change(null);
  expect(ui.showPause).toHaveBeenCalledOnce();
});

test('the keys of the page do what the key help says', () => {
  startMatch();
  press(PAGE_KEYS.camera);
  expect(loadSettings().camera).not.toBe(DEFAULT_SETTINGS.camera);
  press(PAGE_KEYS.rescue);
  expect(worker.sent.at(-1)).toEqual({ type: 'rescue' });
  press(PAGE_KEYS.pause);
  expect(ui.showPause).toHaveBeenCalledOnce();
});

test('a drag turns the robot in the menu and leaves the camera of the match alone', () => {
  pointer('pointermove', 300, 300);
  expect(view.turn).not.toHaveBeenCalled();
  pointer('pointerdown', 300, 300);
  pointer('pointermove', 340, 290);
  expect(view.turn).toHaveBeenCalledExactlyOnceWith(40, -10);
  pointer('pointerup', 340, 290);
  pointer('pointermove', 400, 290);
  expect(view.turn).toHaveBeenCalledOnce();
  pointer('wheel', 200, 100, { deltaY: -100, deltaMode: 0 });
  expect(view.zoom).toHaveBeenCalledWith(expect.closeTo(1 / 1.14, 5), 200, 100);
  expect(loadSettings().camera).toBe(DEFAULT_SETTINGS.camera);
});

test('a drag during a match takes the free camera, and the camera key leaves it again', () => {
  actions.start('free-practice');
  pointer('wheel', 200, 100, { deltaY: 100, deltaMode: 0 });
  expect(view.zoom).not.toHaveBeenCalled();
  worker.onmessage({ data: { type: 'ready', setup: {}, options: { team: 'blue' } } });
  pointer('pointerdown', 300, 300);
  expect(loadSettings().camera).toBe(DEFAULT_SETTINGS.camera);
  pointer('pointermove', 340, 290);
  expect(loadSettings().camera).toBe('free');
  expect(view.turn).toHaveBeenCalledExactlyOnceWith(40, -10);
  press(PAGE_KEYS.camera);
  expect(loadSettings().camera).toBe('driver');
});

test('two fingers zoom towards the point between them', () => {
  pointer('pointerdown', 100, 100);
  pointer('pointerdown', 200, 100, { pointerId: 2 });
  pointer('pointermove', 300, 100, { pointerId: 2 });
  expect(view.turn).not.toHaveBeenCalled();
  expect(view.zoom).toHaveBeenCalledExactlyOnceWith(0.5, 200, 100);
});
