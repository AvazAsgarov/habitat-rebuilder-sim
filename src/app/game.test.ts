import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { PAGE_KEYS } from '../control';
import { version } from '../../package.json';
import type { DrillResult, MatchResult } from '../modes/types';
import { DEFAULT_SETTINGS, loadResults, loadSettings, saveResult } from '../progress';
import { EDITION } from '../replay';
import { ROBOTS } from '../robots';
import type { AboutResult as About, UiActions } from '../ui/types';
import { Game } from './game';

/** The picture and the menus only write down what they are asked for. */
const recorder = () =>
  new Proxy({} as Record<string, ReturnType<typeof vi.fn>>, {
    get: (calls, name: string) => (calls[name] ??= vi.fn()),
  });
let view = recorder();
let ui = recorder();
let sound = recorder();
let actions: UiActions;
vi.mock('../render', () => ({ createGameView: () => view }));
vi.mock('../sound', () => ({ createSoundView: () => sound }));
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
  [view, ui, sound, stored] = [recorder(), recorder(), recorder(), new Map()];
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
  vi.stubGlobal('HTMLButtonElement', class {});
  new Game(canvas as unknown as HTMLCanvasElement, {} as HTMLElement, 'test');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const choose = (change: Partial<typeof DEFAULT_SETTINGS>): void =>
  actions.changeSettings({ ...loadSettings(), ...change });
const SETUP = { robots: [{ team: 'red' }, { team: 'blue' }] };
/** Answers with what the game had asked for. */
const answerReady = (): void => {
  const asked = worker.sent.filter(({ type }) => type === 'start').at(-1) as { options?: object };
  worker.onmessage({ data: { type: 'ready', setup: SETUP, options: asked.options } });
};
const startMatch = (): void => {
  actions.start('free-practice');
  answerReady();
};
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
  pace: 'calm',
  treeValue: 140,
  seconds: 180,
  rewinds: 0,
  score: { total, earned: total, endPenalties: 0, playPenalties: 0, trees: 0, items: [] } as never,
  log: [],
});
function finishMatch(total: number, change: Partial<MatchResult> = {}, stepId?: string): void {
  actions.start(change.modeId ?? 'solo-match', stepId);
  answerReady();
  const update = {
    status: { robot: { team: 'blue' }, scores: {} },
    scene: {},
    events: [],
    moments: [],
    result: { ...result(total), ...change },
  };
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

test('a match starts at the speed of its level, or at the one that the player chose', () => {
  const startedWith = (): unknown => {
    actions.start('free-practice');
    return worker.sent.at(-1);
  };
  expect(startedWith()).toMatchObject({ options: { level: 'easy', pace: 'calm' } });
  choose({ pace: 'full' });
  choose({ level: 'medium' });
  choose({ level: 'easy' });
  expect(startedWith()).toMatchObject({ options: { level: 'easy', pace: 'full' } });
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
  expect(ui.showHome!.mock.lastCall![1]).toMatchObject({ results: [{ total: 450 }] });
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
  expect(ui.showHome!.mock.lastCall![1]).toMatchObject({ results: [{ total: 120 }] });
});

test('the result knows what was there before it, so it can tell what is new', () => {
  finishMatch(10);
  finishMatch(140);
  const drill: DrillResult = { value: 10, because: '', stars: 1 };
  finishMatch(0, { modeId: 'ramp-run', drill });
  const [[, one], [, two], [, three]] = ui.showResult!.mock.calls as [
    [0, About],
    [0, About],
    [0, About],
  ];
  expect(one).toMatchObject({
    before: { results: [], runs: [] },
    now: { results: [{ total: 10 }] },
  });
  expect(two.before).toEqual(one.now);
  expect(three.before).toEqual(two.now);
  expect(three.now).toMatchObject({ results: [{}, {}, {}], runs: [{ value: 10 }] });
});

describe('a match for a step of the path', () => {
  const steps = (): unknown => (ui.showHome!.mock.lastCall![1] as { steps: unknown }).steps;
  const askedFor = (): unknown => (ui.showMatch!.mock.lastCall![2] as { id: string } | null)?.id;
  /** The referee counts this much right now. */
  const score = (earned: number, trees = 0, rewinds = 0): void => {
    const status = { robot: { team: 'blue' }, scores: { blue: { earned, trees } }, rewinds };
    const update = { status, scene: {}, events: [], moments: [], result: null };
    worker.onmessage({ data: { type: 'update', update } });
  };

  test('says when it is reached, once, and keeps it although the match is left', () => {
    actions.start('solo-match', 'first-block');
    answerReady();
    expect(askedFor()).toBe('first-block');
    score(0);
    expect(ui.showStepReached).not.toHaveBeenCalled();
    score(10);
    score(10);
    expect(ui.showStepReached).toHaveBeenCalledTimes(1);
    actions.restart();
    answerReady();
    expect(askedFor()).toBeUndefined();
    actions.quit();
    expect(steps()).toEqual(['first-block']);
    actions.clearResults();
    actions.start('solo-match');
    answerReady();
    actions.quit();
    expect(steps()).toEqual([]);
  });

  test('has it in the result, also when the block fell afterwards', () => {
    actions.start('solo-match', 'first-block');
    answerReady();
    score(10);
    const update = { status: {}, scene: {}, events: [], moments: [], result: result(0) };
    worker.onmessage({ data: { type: 'update', update } });
    const [, about] = ui.showResult!.mock.lastCall as [0, About];
    expect([about.before.steps, about.now.steps]).toEqual([[], ['first-block']]);
  });

  test('is told to the result as long as it is open', () => {
    const openStep = (): unknown => (ui.showResult!.mock.lastCall as [0, About])[1].step?.skill.id;
    finishMatch(140, { seconds: 39 }, 'clean-match');
    expect(openStep()).toBe('clean-match');
    finishMatch(140, { seconds: 39 });
    expect(openStep()).toBeUndefined();
    // The stars of a drill are kept with its runs.
    const drill = (stars: 0 | 1): DrillResult => ({ value: 10, because: '', stars });
    finishMatch(0, { modeId: 'ramp-run', drill: drill(0) }, 'bumper');
    expect(openStep()).toBe('bumper');
    finishMatch(0, { modeId: 'ramp-run', drill: drill(1) }, 'bumper');
    expect(openStep()).toBeUndefined();
  });

  test('is no longer for that step when the player takes another bot', () => {
    choose({ botSkill: 'regular' });
    actions.start('bot-match', 'beat-regular');
    answerReady();
    expect(askedFor()).toBe('beat-regular');
    choose({ botSkill: 'rookie' });
    actions.restart();
    answerReady();
    expect(askedFor()).toBeUndefined();
  });

  test('going back takes a step for three trees out of reach, until the next match', () => {
    actions.start('solo-match', 'three-trees');
    answerReady();
    score(420, 3, 1);
    expect(ui.showStepReached).not.toHaveBeenCalled();
    actions.restart();
    answerReady();
    expect(askedFor()).toBe('three-trees');
    score(420, 3);
    expect(ui.showStepReached).toHaveBeenCalledTimes(1);
  });

  test('going back takes nothing from a first tree', () => {
    actions.start('solo-match', 'first-tree');
    answerReady();
    score(140, 1, 2);
    expect(ui.showStepReached).toHaveBeenCalledTimes(1);
  });

  test('asks for it again until it is done, and not in a match that nobody played for it', () => {
    actions.start('solo-match', 'clean-match');
    answerReady();
    score(140, 1);
    actions.restart();
    answerReady();
    expect(askedFor()).toBe('clean-match');
    actions.start('solo-match');
    answerReady();
    score(140, 1);
    expect(askedFor()).toBeUndefined();
    expect(ui.showStepReached).not.toHaveBeenCalled();
  });
});

describe('the best run of a drill', () => {
  const track = { robotId: first, seconds: 10, edition: EDITION, samples: 'x' };
  const drill: DrillResult = { value: 10, because: '', stars: 2, steps: [1, 2], track };
  const RUNS = 'habitat-rebuilder:best-runs';

  test('drives along as a ghost in its own drill, with its own robot and at its own speed', () => {
    finishMatch(0, { modeId: 'ramp-run', drill });
    expect(view.setGhost!.mock.calls).toEqual([[null]]);
    const ghostIn = (modeId: string): unknown => {
      actions.start(modeId);
      answerReady();
      return view.setGhost!.mock.lastCall![0];
    };
    expect(ghostIn('ramp-run')).toEqual(track);
    for (const modeId of ['free-practice', 'solo-match', 'bot-match', 'precision']) {
      expect(ghostIn(modeId)).toBeNull();
    }
    choose({ robotId: second });
    expect(ghostIn('ramp-run')).toBeNull();
    choose({ robotId: first, pace: 'full' });
    expect(ghostIn('ramp-run')).toBeNull();
    choose({ pace: 'calm' });
    expect(ghostIn('ramp-run')).toEqual(track);
  });

  test('from before the physics changed is shown, but does not race against today', () => {
    finishMatch(0, { modeId: 'ramp-run', drill });
    const old = stored
      .get(RUNS)!
      .replaceAll(version, '0.0.1')
      .replaceAll(`"edition":${EDITION}`, `"edition":${EDITION - 1}`);
    stored.set(RUNS, old);
    window.dispatchEvent(Object.assign(new Event('storage'), { key: RUNS }));
    finishMatch(0, { modeId: 'ramp-run', drill: { ...drill, value: 20 } });
    expect(view.setGhost!.mock.lastCall).toEqual([null]);
    expect(ui.showResult!.mock.lastCall).toMatchObject([
      {},
      { bestRun: { value: 10, version: '0.0.1' } },
    ]);
    actions.quit();
    expect(ui.showHome!.mock.lastCall![1]).toMatchObject({ runs: [{ value: 20, version }] });
  });

  /** One moment of a running ramp run. The other robot is somewhere else. */
  const drive = (value: number | null, done: number): void => {
    const status = { remaining: 60, drill: { value, done } };
    const scene = { robots: [new Float32Array(7).fill(9), new Float32Array(7)] };
    const update = { status, scene, events: [], moments: [], result: null };
    worker.onmessage({ data: { type: 'update', update } });
  };

  test('is on the board, with the seconds that this run is behind it', () => {
    finishMatch(0, { modeId: 'ramp-run', drill: { ...drill, value: 10, steps: [5, 15] } });
    expect(ui.showBestRun!.mock.lastCall).toEqual([null]);
    actions.start('ramp-run');
    answerReady();
    expect(ui.showBestRun!.mock.lastCall).toMatchObject([{ value: 10 }]);
    drive(null, 1);
    expect(ui.showGap!.mock.lastCall).toEqual([null]);
    drive(12.5, 2);
    expect(ui.showGap!.mock.lastCall).toEqual([2.5]);
    // Nothing to compare with in a drill that was never finished.
    ui.showGap!.mockClear();
    actions.start('precision');
    answerReady();
    drive(20, 1);
    expect(ui.showBestRun!.mock.lastCall).toEqual([null]);
    expect(ui.showGap).not.toHaveBeenCalled();
  });

  test('is the one of the fastest speed in this run, as the result will be', () => {
    finishMatch(0, { modeId: 'ramp-run', drill });
    finishMatch(0, { modeId: 'ramp-run', pace: 'full', drill: { ...drill, value: 7 } });
    actions.start('ramp-run');
    answerReady();
    expect(ui.showBestRun!.mock.lastCall).toMatchObject([{ value: 10, pace: 'calm' }]);
    actions.pause();
    choose({ pace: 'full' });
    expect(ui.showBestRun!.mock.lastCall).toMatchObject([{ value: 7, pace: 'full' }]);
    choose({ pace: 'calm' });
    expect(ui.showBestRun!.mock.lastCall).toMatchObject([{ value: 7 }]);
  });

  test('is deleted with the results', () => {
    finishMatch(0, { modeId: 'ramp-run', drill });
    actions.quit();
    actions.clearResults();
    finishMatch(0, { modeId: 'ramp-run', drill });
    expect(ui.showResult!.mock.lastCall).toMatchObject([{}, { bestRun: null }]);
  });
});

/** One picture of a match that goes on. */
const play = (remaining: number | null = null): void => {
  const update = { status: { remaining }, scene: {}, events: [], moments: [], result: null };
  worker.onmessage({ data: { type: 'update', update } });
};
test('only a penalty shows points on the field of a drill', () => {
  const moments = [{ kind: 'gain' }, { kind: 'penalty' }];
  const shownIn = (modeId: string): unknown => {
    actions.start(modeId);
    answerReady();
    const update = { status: {}, scene: {}, events: [], moments, result: null };
    worker.onmessage({ data: { type: 'update', update } });
    return view.celebrate!.mock.lastCall![0];
  };
  expect(shownIn('precision')).toEqual([{ kind: 'penalty' }]);
  expect(shownIn('solo-match')).toEqual(moments);
});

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

test('a match that runs late brings the same one line as a slow picture', () => {
  startMatch();
  const update = { status: { remaining: null }, scene: {}, events: [], moments: [], result: null };
  for (let second = 0; second < 9; second++) {
    expect(ui.showSpeedHelp!.mock.lastCall).toEqual([null]);
    worker.onmessage({ data: { type: 'update', update, isSlow: true } });
    vi.advanceTimersByTime(1000);
  }
  expect(ui.showSpeedHelp!.mock.lastCall).toEqual(['slow']);
});

test('the keys stand below the field until a match was played to the end', () => {
  finishMatch(120, { modeId: 'free-practice', seconds: 400 });
  finishMatch(120, { seconds: 13 });
  // The clock of a drill ran out. That is no whole match.
  finishMatch(0, { modeId: 'precision', seconds: 120 });
  finishMatch(120);
  expect(ui.showKeys!.mock.calls).toEqual([[true], [true], [true], [true]]);
  startMatch();
  expect(ui.showKeys!.mock.lastCall).toEqual([false]);
});

test('whoever shows or hides the keys finds them like that in every later match', () => {
  startMatch();
  press(PAGE_KEYS.help);
  expect(ui.showKeys!.mock.lastCall).toEqual([false]);
  expect(loadSettings().keyBar).toBe('hidden');
  finishMatch(120);
  press(PAGE_KEYS.help);
  startMatch();
  expect(ui.showKeys!.mock.lastCall).toEqual([false]);
  press(PAGE_KEYS.help);
  expect(loadSettings().keyBar).toBe('shown');
  startMatch();
  expect(ui.showKeys!.mock.lastCall).toEqual([true]);
});

test('beside the result the camera goes round, but not beside another page', () => {
  const covered = { left: 0.4, bottom: 0 };
  actions.coverResult(covered);
  expect(view.goRound).not.toHaveBeenCalled();
  finishMatch(120);
  actions.coverResult(covered);
  expect(view.goRound!.mock.lastCall).toEqual([null, covered]);
});

test('tells the camera what the match display hides', () => {
  const edges = { top: 0.1, bottom: 0.1, left: 0, right: 0.2 };
  actions.coverMatch(edges);
  expect(view.coverMatch!.mock.lastCall).toEqual([edges]);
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

describe('the replay', () => {
  const REVIEW = { data: { type: 'review', clips: [], start: 0, end: 9 } };
  const status = { elapsed: 9, rewinds: 0, canRewind: true };
  const update = (change: object = {}, scene: object = {}): void => {
    const news = { status: { ...status, ...change }, scene, events: [], moments: [], result: null };
    worker.onmessage({ data: { type: 'update', update: news } });
  };
  const sent = (): string[] => worker.sent.map(({ type }) => type);

  test('opens with one key during play, without the pause menu in between', () => {
    startMatch();
    update();
    press(PAGE_KEYS.replay);
    expect(worker.sent.slice(-2)).toEqual([{ type: 'pause', paused: true }, { type: 'review' }]);
    worker.onmessage(REVIEW);
    expect(ui.openReplay).toHaveBeenCalledOnce();
    expect(ui.showPause).not.toHaveBeenCalled();
  });

  test('gives back the picture and the menu that were there before', () => {
    startMatch();
    const scene = { robots: [], pieces: [] };
    update({}, scene);
    press(PAGE_KEYS.pause);
    press(PAGE_KEYS.replay);
    worker.onmessage(REVIEW);
    worker.onmessage({ data: { type: 'scene', time: 4, scene: {}, status: {} } });
    press(PAGE_KEYS.pause);
    expect(view.push!.mock.lastCall![0]).toBe(scene);
    expect(ui.showPause).toHaveBeenCalledTimes(2);
    expect(sent().filter((type) => type === 'pause')).toHaveLength(1);
    press(PAGE_KEYS.pause);
    expect(worker.sent.at(-1)).toEqual({ type: 'pause', paused: false });
  });

  test('opens from the result and goes back there', () => {
    startMatch();
    update();
    finishMatch(50);
    actions.openReplay();
    worker.onmessage(REVIEW);
    // The lap round the last tree is over.
    expect(view.lookFrom).toHaveBeenCalled();
    actions.closeReplay();
    expect(ui.returnToResult).toHaveBeenCalledOnce();
    expect(ui.showPause).not.toHaveBeenCalled();
    expect(sent()).not.toContain('stop');
  });

  test('has nothing to show before the match has begun', () => {
    startMatch();
    press(PAGE_KEYS.replay);
    update({ elapsed: 0 });
    press(PAGE_KEYS.replay);
    expect(sent()).not.toContain('review');
    expect(ui.showPause).not.toHaveBeenCalled();
  });

  test('does not open any more when the player goes on before it is there', () => {
    startMatch();
    update();
    press(PAGE_KEYS.replay);
    press(PAGE_KEYS.pause);
    worker.onmessage(REVIEW);
    expect(ui.openReplay).not.toHaveBeenCalled();
  });

  test('keeps the keys of the robot away from the match', () => {
    startMatch();
    update();
    press(PAGE_KEYS.replay);
    worker.onmessage(REVIEW);
    worker.sent.length = 0;
    for (const code of ['KeyW', 'Space', PAGE_KEYS.rescue, PAGE_KEYS.back]) press(code);
    expect(worker.sent).toEqual([]);
  });

  test('five seconds back is asked for where it is allowed, and the display forgets them', () => {
    startMatch();
    update({ canRewind: false });
    press(PAGE_KEYS.back);
    expect(sent()).not.toContain('rewind');
    update();
    press(PAGE_KEYS.back);
    expect(worker.sent.at(-1)).toEqual({ type: 'rewind' });
    for (const forget of [ui.forgetAfter, view.forget]) expect(forget).not.toHaveBeenCalled();
    update({ elapsed: 4, rewinds: 1 });
    expect(ui.forgetAfter).toHaveBeenCalledWith(4);
    expect(view.forget).toHaveBeenCalledOnce();
    // In the pause as well, and the pause stays.
    press(PAGE_KEYS.pause);
    actions.rewind();
    expect(sent().at(-1)).toBe('rewind');
    expect(ui.resumeMatch).not.toHaveBeenCalled();
  });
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

test('a drag during a match looks around, and the camera key brings the chosen camera back', () => {
  actions.start('free-practice');
  pointer('wheel', 200, 100, { deltaY: 100, deltaMode: 0 });
  expect(view.zoom).not.toHaveBeenCalled();
  answerReady();
  pointer('pointerdown', 300, 300);
  pointer('pointermove', 340, 290);
  expect(view.turn).toHaveBeenCalledExactlyOnceWith(40, -10);
  // Nobody asked for another camera in the settings.
  expect(loadSettings().camera).toBe(DEFAULT_SETTINGS.camera);
  view.letGo!.mockReturnValueOnce(true);
  press(PAGE_KEYS.camera);
  expect(loadSettings().camera).toBe('driver');
  press(PAGE_KEYS.camera);
  expect(loadSettings().camera).toBe('chase');
});

test('the camera key wins against a hand that still moves and a wheel that still rolls', () => {
  startMatch();
  const roll = (timeStamp: number): void => {
    const event = new Event('wheel');
    // The page only reads the time, so an event has no way to set it.
    Object.defineProperty(event, 'timeStamp', { value: timeStamp });
    canvas.dispatchEvent(
      Object.assign(event, { clientX: 200, clientY: 100, deltaY: 40, deltaMode: 0 }),
    );
  };
  pointer('pointerdown', 300, 300);
  pointer('pointermove', 340, 300);
  roll(1000);
  press(PAGE_KEYS.camera);
  pointer('pointermove', 380, 300);
  for (const time of [1050, 1150, 1280]) roll(time);
  expect(view.turn).toHaveBeenCalledOnce();
  expect(view.zoom).toHaveBeenCalledOnce();
  // A new turn of the wheel counts again.
  roll(1500);
  expect(view.zoom).toHaveBeenCalledTimes(2);
});

test('the pause menu knows a camera in the hand, and any choice there gives it back', () => {
  view.isFree = true as never;
  startMatch();
  actions.pause();
  expect(ui.showPause!.mock.lastCall![1]).toBe(true);
  actions.chooseCamera(DEFAULT_SETTINGS.camera);
  expect(view.letGo).toHaveBeenCalledOnce();
  actions.chooseCamera('claw');
  expect(loadSettings().camera).toBe('claw');
});

test('Precision starts in the camera that shows its rulers, and leaves the saved one alone', () => {
  const cameraOf = (settings: unknown) => (settings as { camera: string }).camera;
  const seen = () => cameraOf(view.setOptions!.mock.lastCall![0]);
  choose({ camera: 'driver' });
  actions.start('precision');
  answerReady();
  expect(seen()).toBe('chase');
  expect(cameraOf(ui.showMatch!.mock.lastCall![1])).toBe('chase');
  press(PAGE_KEYS.camera);
  expect(seen()).toBe('top');
  expect(cameraOf(ui.updateSettings!.mock.lastCall![0])).toBe('top');
  actions.pause();
  const inPause = ui.showPause!.mock.lastCall![0] as typeof DEFAULT_SETTINGS;
  expect(inPause.camera).toBe('top');
  actions.chooseCamera('claw');
  expect(seen()).toBe('claw');
  // The pause menu hands back all the settings that it was shown.
  actions.changeSettings({ ...inPause, quality: 'fast' });
  expect(seen()).toBe('claw');
  expect(loadSettings()).toMatchObject({ camera: 'driver', quality: 'fast' });
  actions.restart();
  expect(seen()).toBe('chase');
  actions.quit();
  expect(seen()).toBe('driver');
  actions.start('ramp-run');
  expect(seen()).toBe('driver');
});

test('a click that slips and a wheel that rolls sideways are no drag', () => {
  pointer('pointerdown', 300, 300);
  pointer('pointermove', 303, 302);
  pointer('pointerup', 303, 302);
  pointer('wheel', 200, 100, { deltaY: 0, deltaX: 40, deltaMode: 0 });
  expect(view.turn).not.toHaveBeenCalled();
  expect(view.zoom).not.toHaveBeenCalled();
});

test('a drag ends with the button, wherever it came up, and with a pause', () => {
  startMatch();
  const drag = (): void => {
    pointer('pointerdown', 300, 300);
    pointer('pointermove', 340, 300);
  };
  const ends: [string, () => void][] = [
    ['in another window', () => pointer('pointermove', 350, 300, { buttons: 0 })],
    ['with a lost pointer', () => pointer('lostpointercapture', 350, 300)],
    ['with a pause', () => press(PAGE_KEYS.pause)],
  ];
  for (const [how, end] of ends) {
    drag();
    end();
    const before = view.turn!.mock.calls.length;
    pointer('pointermove', 400, 300);
    expect(view.turn!.mock.calls.length, how).toBe(before);
  }
});

test('two fingers zoom towards the point between them', () => {
  pointer('pointerdown', 100, 100);
  pointer('pointerdown', 200, 100, { pointerId: 2 });
  pointer('pointermove', 300, 100, { pointerId: 2 });
  expect(view.turn).not.toHaveBeenCalled();
  expect(view.zoom).toHaveBeenCalledExactlyOnceWith(0.5, 200, 100);
});

test('a pause holds the effects on the field, and going on releases them', () => {
  actions.start('free-practice');
  worker.onmessage({ data: { type: 'ready', setup: SETUP, options: { team: 'blue' } } });
  actions.pause();
  expect(view.pause).toHaveBeenLastCalledWith(true);
  actions.resume();
  expect(view.pause).toHaveBeenLastCalledWith(false);
});

test('the next input goes out with the picture, or at once while the physics is behind', () => {
  const inputs = () => worker.sent.filter(({ type }) => type === 'input').length;
  const draw = () => vi.mocked(requestAnimationFrame).mock.lastCall![0](0);
  const answer = (isBehind: boolean) => {
    const update = { status: {}, scene: {}, events: [], moments: [], result: null };
    worker.onmessage({ data: { type: 'update', update, isBehind, isSlow: false } });
  };
  actions.start('free-practice');
  worker.onmessage({ data: { type: 'ready', setup: SETUP, options: { team: 'blue' } } });
  draw();
  draw();
  expect(inputs()).toBe(1);
  answer(false);
  expect(inputs()).toBe(1);
  draw();
  expect(inputs()).toBe(2);
  answer(true);
  expect(inputs()).toBe(3);
  actions.pause();
  answer(true);
  expect(inputs()).toBe(3);
});

describe('the sound', () => {
  const volumes = (): unknown[] => sound.setVolume!.mock.calls.map(([volume]) => volume);

  test('goes off and on again with one key, on every page', () => {
    press(PAGE_KEYS.sound);
    expect(loadSettings().volume).toBe(0);
    startMatch();
    press(PAGE_KEYS.sound);
    actions.pause();
    press(PAGE_KEYS.sound);
    // The menu of the pause shows it, and its next choice does not turn it back.
    expect(ui.updateSettings!.mock.lastCall![0]).toMatchObject({ volume: 0 });
    press(PAGE_KEYS.sound);
    const { volume } = DEFAULT_SETTINGS;
    expect(volumes()).toEqual([0, volume, 0, volume]);
  });

  test('comes back as loud as it was', () => {
    choose({ volume: 3 });
    press(PAGE_KEYS.sound);
    press(PAGE_KEYS.sound);
    expect(volumes()).toEqual([3, 0, 3]);
    expect(loadSettings().volume).toBe(3);
  });

  test('is silent in a pause, in the menu, and after a replay', () => {
    startMatch();
    expect(sound.load!.mock.lastCall![1]).toEqual({ players: ['blue'] });
    actions.pause();
    expect(sound.pause).toHaveBeenLastCalledWith(true);
    actions.resume();
    expect(sound.pause).toHaveBeenLastCalledWith(false);
    actions.quit();
    expect(sound.pause).toHaveBeenLastCalledWith(true);
  });

  test('tells the points of a match, and in a drill only penalties', () => {
    const moments = [{ kind: 'gain' }, { kind: 'penalty' }];
    const told = (modeId: string): unknown => {
      actions.start(modeId);
      answerReady();
      const update = { status: { robot: {}, scores: {} }, scene: {}, events: [], moments };
      worker.onmessage({ data: { type: 'update', update: { ...update, result: null } } });
      return sound.celebrate!.mock.lastCall![0];
    };
    expect(told('solo-match')).toEqual(moments);
    expect(told('precision')).toEqual([{ kind: 'penalty' }]);
  });
});
