import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { KEYS, keySet, PAGE_KEYS } from '../control';
import { BUILDING_PLANS } from '../control/bot';
import { version } from '../../package.json';
import { nextMatch, type Tournament } from '../modes/tournament';
import { endingOf, playNext } from '../modes/tournament/testing';
import type { DrillResult, MatchResult, SessionOptions } from '../modes/types';
import {
  DEFAULT_SETTINGS,
  loadResults,
  loadSettings,
  loadSteps,
  loadTournament,
  pathOf,
  saveResult,
  saveTournament,
  type Evidence,
} from '../progress';
import { EDITION } from '../replay';
import { ROBOTS } from '../robots';
import type { AboutResult as About, UiActions } from '../ui/types';
import { Game } from './game';
import { Logbook } from './logbook';

/** The picture and the menus only write down what they are asked for. */
const recorder = () =>
  new Proxy({} as Record<string, ReturnType<typeof vi.fn>>, {
    // With a `then` it would look like something to wait for.
    get: (calls, name: string) => (name === 'then' ? undefined : (calls[name] ??= vi.fn())),
  });
/** Something to wait for that is there already. So most tests do not have to wait for a picture. */
const AT_ONCE = { then: (go: () => void): void => go() };
let view = recorder();
let ui = recorder();
let sound = recorder();
let actions: UiActions;
/** Hands out the picture. A test can let it take longer, or fail. */
let bringView: () => Promise<typeof view>;
vi.mock('../render', () => ({ createGameView: () => bringView() }));
vi.mock('../sound', () => ({ createSoundView: () => sound }));
vi.mock('../ui', () => ({
  createGameUi: (_root: unknown, _data: unknown, given: UiActions) => {
    actions = given;
    return ui;
  },
}));

let worker: {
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

let stored: Map<string, string>;
let canvas: EventTarget;
const [first, second, third] = ROBOTS.map((robot) => robot.id) as [string, string, string];

beforeEach(async () => {
  vi.useFakeTimers();
  [view, ui, sound, stored] = [recorder(), recorder(), recorder(), new Map()];
  bringView = async () => view;
  view.firstPicture!.mockReturnValue(AT_ONCE);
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
  view.stats!.mockReturnValue({ fps: 60, quality: 'balanced' });
  vi.stubGlobal('WheelEvent', { DOM_DELTA_PIXEL: 0 });
  vi.stubGlobal('HTMLButtonElement', class {});
  await openPage();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Opens the page, up to where it waits for the picture. */
const openPage = async (): Promise<void> => {
  new Game(canvas as unknown as HTMLCanvasElement, {} as HTMLElement, 'test');
  await vi.dynamicImportSettled();
};

describe('a match begins together with its first picture', () => {
  let finish: () => void;
  let fail: (error: Error) => void;
  const drawPage = (): void =>
    void (vi.mocked(requestAnimationFrame).mock.lastCall![0] as (at: number) => void)(0);
  const inputs = (): object[] => worker.sent.filter(({ type }) => type === 'input');
  const up = (code: string): boolean =>
    window.dispatchEvent(Object.assign(new Event('keyup'), { code }));
  beforeEach(() => {
    view.firstPicture!.mockImplementation(
      () => new Promise<void>((good, bad) => ([finish, fail] = [good, bad])),
    );
    view.render!.mockClear();
    startMatch();
  });

  test('until then neither the display is there nor does the clock run', async () => {
    expect(view.push).toHaveBeenCalledWith(FIRST.scene, FIRST.status, expect.anything());
    drawPage();
    expect(ui.showMatch).not.toHaveBeenCalled();
    expect(view.render).not.toHaveBeenCalled();
    expect(inputs()).toEqual([]);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showMatch).toHaveBeenCalledOnce();
    drawPage();
    expect(view.render).toHaveBeenCalledOnce();
    expect(inputs()).toHaveLength(1);
  });

  test('the countdown is there with the display, and not one picture later', async () => {
    expect(ui.updateMatch).not.toHaveBeenCalled();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.updateMatch).toHaveBeenCalledExactlyOnceWith(FIRST.status, undefined, false);
    const [shown] = ui.showMatch!.mock.invocationCallOrder;
    expect(ui.updateMatch!.mock.invocationCallOrder[0]).toBeGreaterThan(shown!);
    expect(view.render).not.toHaveBeenCalled();
  });

  test('a key that is held then drives from the first step, and a tap before is over', async () => {
    for (const code of ['KeyW', 'Digit1', 'KeyD']) press(code);
    for (const code of ['Digit1', 'KeyD']) up(code);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    drawPage();
    expect(inputs()).toEqual([{ type: 'input', hands: [{ held: [KEYS['KeyW']], pressed: [] }] }]);
  });

  test('Escape before that is not lost: the match opens and stands still', async () => {
    press(PAGE_KEYS.pause);
    press(PAGE_KEYS.pause);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showMatch).toHaveBeenCalledOnce();
    expect(ui.showPause).toHaveBeenCalledOnce();
    drawPage();
    expect(inputs()).toEqual([]);
    // The next match knows nothing of it.
    startMatch();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showPause).toHaveBeenCalledOnce();
  });

  test('of two starts only the last one begins', async () => {
    const endFirst = finish;
    actions.quit();
    startMatch();
    endFirst();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showMatch).not.toHaveBeenCalled();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showMatch).toHaveBeenCalledOnce();
  });

  test('when the picture fails the page says so', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    fail(new Error('the card is gone'));
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showError).toHaveBeenCalledWith('view');
    expect(ui.showMatch).not.toHaveBeenCalled();
    said.mockRestore();
  });
});

describe('the menu does not wait for the picture', () => {
  let arrive: (picture: typeof view) => void;
  let fail: (error: Error) => void;
  beforeEach(async () => {
    [view, ui] = [recorder(), recorder()];
    view.firstPicture!.mockReturnValue(AT_ONCE);
    bringView = () => new Promise((good, bad) => ([arrive, fail] = [good, bad]));
    await openPage();
  });

  test('it is there and takes what is chosen, and the picture shows that', async () => {
    expect(ui.showHome).toHaveBeenCalled();
    choose({ robotId: second });
    vi.advanceTimersByTime(1000);
    expect(view.showIdle).not.toHaveBeenCalled();
    ui.showHome!.mockClear();
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(shownRobots()).toEqual([second]);
    // Somebody may be reading a list of it.
    expect(ui.showHome).not.toHaveBeenCalled();
    expect(view.firstPicture).toHaveBeenCalledOnce();
  });

  test('a match that is ready first waits for it', async () => {
    startMatch();
    expect(ui.showLoading).toHaveBeenCalled();
    expect(ui.showMatch).not.toHaveBeenCalled();
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(view.load).toHaveBeenCalledOnce();
    expect(ui.showMatch).toHaveBeenCalledOnce();
    // The robot of the menu would only flash up.
    expect(view.showIdle).not.toHaveBeenCalled();
  });

  test('a match to judge waits for it as well, and opens with the whole field', async () => {
    actions.start('judging');
    answerReady();
    expect(ui.showLoading).toHaveBeenCalled();
    expect(ui.openJudge).not.toHaveBeenCalled();
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(view.push).toHaveBeenCalledWith(FIRST.scene, FIRST.status, expect.anything());
    expect(view.lookOver).toHaveBeenCalledWith('field');
    expect(ui.openJudge).toHaveBeenCalledOnce();
    expect(ui.showMatch).not.toHaveBeenCalled();
  });

  test('so does one that the computer has already played ahead behind the menu', async () => {
    choose({ modeId: 'judging' });
    answerReady();
    actions.start('judging');
    expect(ui.openJudge).not.toHaveBeenCalled();
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(view.load).toHaveBeenCalledOnce();
    expect(ui.openJudge).toHaveBeenCalledOnce();
  });

  test('the strategy lab compares without it, and only a match to watch waits', async () => {
    compare();
    expect(ui.showLab!.mock.lastCall![0]).toMatchObject({ watchable: BUILDING_PLANS });
    actions.lab.watch('blocks-first', 90);
    worker.onmessage({ data: LAB_REVIEW });
    expect(ui.showLoading).toHaveBeenCalled();
    expect(ui.openReplay).not.toHaveBeenCalled();
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(view.lookFrom).toHaveBeenCalledWith('top');
    expect(ui.openReplay).toHaveBeenCalledOnce();
  });

  test('it knows both players of a match that began while it was being built', async () => {
    actions.start('friend-match');
    arrive(view);
    await vi.advanceTimersByTimeAsync(0);
    expect(view.setOptions!.mock.lastCall![0]).toHaveProperty('friend');
  });

  test('without it the page says so', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    fail(new Error('no WebGL'));
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.showError).toHaveBeenCalledWith('view');
    said.mockRestore();
  });
});

const choose = (change: Partial<typeof DEFAULT_SETTINGS>): void =>
  actions.changeSettings({ ...loadSettings(), ...change });
const SETUP = { robots: [{ team: 'red' }, { team: 'blue' }] };
const FIRST = { scene: { is: 'the first' }, status: { elapsed: 0, scores: {} } };
/** Answers with what the game had asked for, or with something else that was still on its way. */
const answerReady = (change: object = {}): void => {
  const asked = worker.sent.filter(({ type }) => type === 'start').at(-1) as { options?: object };
  const options = { ...asked.options, ...change };
  worker.onmessage({ data: { type: 'ready', setup: SETUP, options, first: FIRST } });
};
const startMatch = (): void => {
  actions.start('free-practice');
  answerReady();
};
const CHOICE = { robotId: 'tree-lifter', pace: 'full', treeValue: 140 } as const;
/** The strategy lab plays three matches, one with each plan, in the worker that was made last. */
const compare = (): void => {
  actions.lab.choose(CHOICE);
  actions.lab.compare();
  vi.advanceTimersByTime(100_000);
  for (const plan of BUILDING_PLANS) {
    worker.onmessage({ data: { type: 'done', run: { plan, seed: 1, seconds: [], result: {} } } });
  }
};
const LAB_REVIEW = {
  ...{ type: 'review', clips: [], moments: [], start: 0, end: 181 },
  ...{ setup: SETUP, from: 90, first: FIRST },
};
/** The page draws once. */
const picture = (): void => vi.mocked(requestAnimationFrame).mock.lastCall![0](0);
const shownRobots = (): unknown[] => view.showIdle!.mock.calls.map(([id]) => id);
const pointer = (type: string, clientX: number, clientY: number, more: object = {}): boolean =>
  canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, clientX, clientY, ...more }));
const press = (code: string): boolean =>
  window.dispatchEvent(Object.assign(new Event('keydown'), { code }));

/** The robot stands at the start with an empty hand, and nothing has counted yet. */
const STATUS = {
  robot: { team: 'blue', carrying: 0, toolPoint: [0, 0.2, 1] },
  scores: {},
  rewinds: 0,
};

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
    status: STATUS,
    scene: {},
    events: [],
    moments: [],
    result: { ...result(total), ...change },
  };
  worker.onmessage({ data: { type: 'update', update } });
}

test('a new player starts on blue', () => {
  actions.start('bot-match');
  expect(worker.sent.at(-1)).toMatchObject({ options: { team: 'blue' } });
});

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

test('the player starts on the chosen side, alone and with a friend at the same robot', () => {
  const team = (...how: Parameters<UiActions['start']>): unknown => {
    actions.start(...how);
    return (worker.sent.at(-1) as unknown as { options: { team: string } }).options.team;
  };
  choose({ side: 'red' });
  vi.runAllTimers();
  expect(view.showIdle!.mock.lastCall).toMatchObject([first, { team: 'red' }]);
  expect(team('bot-match')).toBe('red');
  expect(team('solo-match', undefined, true)).toBe('red');
  answerReady();
  expect(view.load!.mock.lastCall![1]).toEqual(['red']);
  // Two friends sit as they play: the left one is blue.
  expect(team('friend-match')).toBe('blue');
  answerReady();
  expect(view.load!.mock.lastCall![1]).toEqual(['blue', 'red']);
});

test('the robot starts as the player has chosen, and the next match as well', () => {
  const startedWith = (): unknown => {
    actions.start('solo-match');
    return worker.sent.at(-1);
  };
  expect(startedWith()).toMatchObject({ options: { facing: 'containers' } });
  choose({ facing: 'nursery' });
  expect(startedWith()).toMatchObject({ options: { facing: 'nursery' } });
  expect(loadSettings().facing).toBe('nursery');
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

test('in the menu a new speed goes to nobody: a match to judge may be there, with bots alone', () => {
  choose({ side: 'red' });
  actions.start('solo-match');
  answerReady();
  actions.quit();
  choose({ modeId: 'judging' });
  answerReady();
  worker.sent.length = 0;
  choose({ pace: 'full' });
  expect(worker.sent).toEqual([]);
});

test('the picture hears what the menu hides, once per change', () => {
  const covered = { left: 0.4, bottom: 0.1 };
  actions.cover(covered);
  actions.cover({ ...covered });
  vi.runAllTimers();
  expect(view.showIdle!.mock.calls.slice(1)).toEqual([[first, { covered, team: 'blue' }]]);
  actions.start('free-practice');
  actions.quit();
  expect(view.showIdle!.mock.lastCall).toEqual([first, { covered, team: 'blue' }]);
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

test('larger text also reaches the signs over the field', () => {
  ui.rem!.mockReturnValue(28);
  actions.changeSettings({ ...loadSettings(), textSize: 'largest' });
  expect(ui.setTextSize).toHaveBeenLastCalledWith('largest');
  expect(view.resize).toHaveBeenLastCalledWith(1280, 720, 28);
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
  const say = (change: object): void => {
    const status = { ...STATUS, ...change };
    const update = { status, scene: {}, events: [], moments: [], result: null };
    worker.onmessage({ data: { type: 'update', update } });
  };
  /** The referee counts this much right now. */
  const score = (earned: number, trees = 0, rewinds = 0): void =>
    say({ scores: { blue: { earned, trees } }, rewinds });
  /** The hand holds so many pieces and is on this side of the bumper. */
  const carry = (carrying: number, z: number): void =>
    say({
      robot: { ...STATUS.robot, carrying, toolPoint: [0, 0.2, z] },
      scores: { blue: { earned: 0, trees: 0 } },
    });
  const cross = (): void => [1, -1].forEach((z) => carry(1, z));
  const nextShown = (): unknown =>
    (ui.showStepReached!.mock.lastCall![0] as { id: string } | null)?.id;

  test('says when it is reached, once, and keeps it although the match is left', () => {
    actions.start('solo-match', 'first-block');
    answerReady();
    expect(askedFor()).toBe('first-block');
    score(0);
    cross();
    expect(ui.showStepReached).not.toHaveBeenCalled();
    score(10);
    score(10);
    expect(ui.showStepReached).toHaveBeenCalledTimes(1);
    actions.quit();
    expect(steps()).toEqual(['bumper', 'first-block']);
    actions.clearResults();
    actions.start('solo-match');
    answerReady();
    actions.quit();
    expect(steps()).toEqual([]);
  });

  test('has it in the result, also when the block fell afterwards', () => {
    actions.start('solo-match', 'first-block');
    answerReady();
    score(0);
    score(10);
    const update = { status: STATUS, scene: {}, events: [], moments: [], result: result(0) };
    worker.onmessage({ data: { type: 'update', update } });
    const [, about] = ui.showResult!.mock.lastCall as [0, About];
    expect([about.before.steps, about.now.steps]).toEqual([[], ['first-block']]);
    // The display went on to another step. That is no failure, because nobody set out to do it.
    expect(nextShown()).toBe('bumper');
    expect(about.step).toBeNull();
  });

  test('is told to the result as long as it is open', () => {
    const openStep = (): unknown => (ui.showResult!.mock.lastCall as [0, About])[1].step?.skill.id;
    finishMatch(140, { seconds: 39 }, 'clean-match');
    expect(openStep()).toBe('clean-match');
    finishMatch(140, { seconds: 39 });
    expect(openStep()).toBeUndefined();
    // The stars of a drill are kept with its runs.
    const drill = (stars: 0 | 1): DrillResult => ({ value: 10, because: '', stars });
    finishMatch(0, { modeId: 'precision', drill: drill(0) }, 'no-touch');
    expect(openStep()).toBe('no-touch');
    finishMatch(0, { modeId: 'precision', drill: drill(1) }, 'no-touch');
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
    score(0);
    score(420, 3, 1);
    expect(ui.showStepReached).not.toHaveBeenCalled();
    actions.restart();
    answerReady();
    expect(askedFor()).toBe('three-trees');
    score(0);
    score(420, 3);
    expect(ui.showStepReached).toHaveBeenCalledTimes(1);
  });

  test('going back takes nothing from a first tree', () => {
    actions.start('solo-match', 'first-tree');
    answerReady();
    score(0);
    score(140, 1, 2);
    expect(ui.showStepReached).toHaveBeenCalledTimes(1);
  });

  test('goes on with the next step, as long as this match can reach it', () => {
    actions.start('free-practice', 'bumper');
    answerReady();
    score(0);
    cross();
    expect(nextShown()).toBe('first-block');
    score(10);
    expect(nextShown()).toBe('first-tree');
    score(140, 1);
    // The one after that is a drill.
    expect(nextShown()).toBeUndefined();
    expect(ui.showStepReached).toHaveBeenCalledTimes(3);
    actions.restart();
    answerReady();
    expect(askedFor()).toBeUndefined();
  });

  test('is seen in a match that was started for another one, or for none', () => {
    actions.start('bot-match');
    answerReady();
    score(0);
    cross();
    score(420, 3);
    expect(ui.showStepReached).not.toHaveBeenCalled();
    actions.quit();
    expect(steps()).toEqual(['bumper', 'first-block', 'first-tree', 'three-trees']);
  });

  test('is not seen in a match of two people', () => {
    actions.start('solo-match', undefined, true);
    answerReady();
    score(0);
    cross();
    score(420, 3);
    actions.quit();
    expect(steps()).toEqual([]);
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
    score(0);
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
    const status = { ...STATUS, remaining: 60, drill: { value, done } };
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
  const update = {
    status: { ...STATUS, remaining },
    scene: {},
    events: [],
    moments: [],
    result: null,
  };
  worker.onmessage({ data: { type: 'update', update } });
};
test('only a penalty shows points on the field of a drill', () => {
  const moments = [{ kind: 'gain' }, { kind: 'penalty' }];
  const shownIn = (modeId: string): unknown => {
    actions.start(modeId);
    answerReady();
    const update = { status: STATUS, scene: {}, events: [], moments, result: null };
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
  const update = {
    status: { ...STATUS, remaining: null },
    scene: {},
    events: [],
    moments: [],
    result: null,
  };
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
  expect(view.goRound!.mock.lastCall).toEqual([null, covered, 'blue']);
});

test('tells the camera what the match display hides', () => {
  const edges = { top: 0.1, bottom: 0.1, left: 0, right: 0.2 };
  actions.coverMatch(edges);
  expect(view.coverMatch!.mock.lastCall).toEqual([edges, 'blue']);
});

test('the browser asks before it closes the page in the middle of a match', () => {
  const closes = (): boolean =>
    window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  expect(closes()).toBe(true);
  startMatch();
  expect(closes()).toBe(true);
  actions.start('solo-match');
  answerReady();
  expect(closes()).toBe(false);
  // Whoever has stopped it means to leave.
  press(PAGE_KEYS.pause);
  expect(closes()).toBe(true);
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

describe('the strategy lab', () => {
  test('shows one of its matches from the chosen second, and is open again afterwards', () => {
    const physics = worker;
    compare();
    expect(ui.showLab!.mock.lastCall![0]).toMatchObject({ watchable: BUILDING_PLANS });
    actions.lab.watch('blocks-first', 90);
    expect(worker.sent.at(-1)).toEqual({ type: 'review', plan: 'blocks-first', from: 90 });
    worker.onmessage({ data: LAB_REVIEW });
    expect(view.load!.mock.lastCall![0]).toBe(SETUP);
    // Its first picture is the one of that second already.
    expect(view.show).toHaveBeenLastCalledWith(FIRST.scene, FIRST.status);
    expect(ui.openReplay).toHaveBeenCalledOnce();
    picture();
    expect(worker.sent.at(-1)).toEqual({ type: 'look', time: 90 });
    const scene = { is: 'the next' };
    const { status } = FIRST;
    worker.onmessage({ data: { type: 'scene', time: 90, scene, status } });
    expect(view.show!.mock.lastCall![0]).toBe(scene);

    view.showIdle!.mockClear();
    press(PAGE_KEYS.pause);
    expect(ui.returnToLab).toHaveBeenCalledOnce();
    expect(view.showIdle).toHaveBeenCalledOnce();
    // The worker of the match had nothing to do with it.
    expect(physics.sent).toEqual([]);
  });

  test('Escape while one of its matches opens leads back to it', async () => {
    let finish = (): void => {};
    view.firstPicture!.mockImplementation(() => new Promise<void>((good) => (finish = good)));
    compare();
    actions.lab.watch('blocks-first', 90);
    worker.onmessage({ data: LAB_REVIEW });
    press(PAGE_KEYS.pause);
    expect(ui.returnToLab).not.toHaveBeenCalled();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(ui.returnToLab).toHaveBeenCalledOnce();
  });

  test('stops at once when a match starts: the two never share the computer', () => {
    actions.lab.choose(CHOICE);
    actions.lab.compare();
    const lab = worker;
    expect(ui.showLab!.mock.lastCall![0]).toMatchObject({ isRunning: true });
    expect(lab.terminate).not.toHaveBeenCalled();
    actions.start('solo-match');
    expect(lab.terminate).toHaveBeenCalledOnce();
    expect(ui.showLab!.mock.lastCall![0]).toMatchObject({ isRunning: false });
  });

  test('stops for a match to judge as well: bots play that one, but it needs the computer', () => {
    actions.lab.choose(CHOICE);
    actions.lab.compare();
    const lab = worker;
    actions.start('judging');
    expect(lab.terminate).toHaveBeenCalledOnce();
  });

  test('a match that is asked for while another one starts does not open', () => {
    compare();
    actions.lab.watch('blocks-first', 90);
    const lab = worker;
    actions.start('solo-match');
    lab.onmessage({ data: LAB_REVIEW });
    expect(ui.openReplay).not.toHaveBeenCalled();
  });
});

describe('the replay', () => {
  const REVIEW = { data: { type: 'review', clips: [], start: 0, end: 9 } };
  const status = { ...STATUS, elapsed: 9, canRewind: true };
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
    worker.onmessage({ data: { type: 'scene', time: 4, scene: {}, status: STATUS } });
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

test('the key for five seconds back never leads to the page before', () => {
  const stays = (): boolean =>
    !window.dispatchEvent(
      Object.assign(new Event('keydown', { cancelable: true }), { code: PAGE_KEYS.back }),
    );
  expect(stays()).toBe(true);
  startMatch();
  expect(stays()).toBe(true);
});

test('Tab stays in a running match, and leads through the pages as always', () => {
  const stays = (): boolean =>
    !window.dispatchEvent(
      Object.assign(new Event('keydown', { cancelable: true }), { code: 'Tab' }),
    );
  expect(stays()).toBe(false);
  startMatch();
  expect(stays()).toBe(true);
  press(PAGE_KEYS.pause);
  expect(stays()).toBe(false);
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
  expect(view.turn).toHaveBeenCalledExactlyOnceWith(40, -10, undefined);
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
  // The half where the drag began stays in the hand, also when the pointer leaves it.
  view.playerAt!.mockImplementation((x) => ((x as number) < 320 ? 'blue' : 'red'));
  pointer('pointerdown', 300, 300);
  pointer('pointermove', 340, 290);
  pointer('pointermove', 350, 290);
  expect(view.turn!.mock.calls).toEqual([
    [40, -10, 'blue'],
    [10, 0, 'blue'],
  ]);
  pointer('dblclick', 350, 290);
  expect(view.letGo).toHaveBeenLastCalledWith('red');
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
  view.isFree!.mockReturnValue(true);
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
  startMatch();
  actions.pause();
  expect(view.pause).toHaveBeenLastCalledWith(true);
  actions.resume();
  expect(view.pause).toHaveBeenLastCalledWith(false);
});

describe('two people', () => {
  const key = (type: 'keydown' | 'keyup', code: string, more: object = {}): boolean =>
    window.dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), { code, key: code, ...more }),
    );
  const startTwo = (modeId = 'friend-match', crew = false): void => {
    actions.start(modeId, undefined, crew);
    answerReady();
  };
  const update = (change: object = {}): void => {
    const status = {
      elapsed: 9,
      rewinds: 0,
      canRewind: false,
      robot: { team: 'blue' },
      scores: {},
    };
    const news = { status, scene: {}, events: [], moments: [], result: null, ...change };
    worker.onmessage({ data: { type: 'update', update: news } });
  };
  const lastOf = (type: string): object | undefined =>
    worker.sent.filter((message) => message.type === type).at(-1);
  /** What both hold, as the worker hears it with the next picture. */
  const held = (): unknown => {
    update();
    vi.mocked(requestAnimationFrame).mock.lastCall![0](0);
    const { hands } = lastOf('input') as { hands: { held: string[] }[] };
    return hands.map((hand) => hand.held);
  };
  const friend = {
    robotId: second,
    level: 'hard',
    pace: null,
    camera: 'chase',
    facing: 'nursery',
  } as const;

  test('a friend brings a robot, a level, a speed, a camera and a start of their own', () => {
    choose({ friend, level: 'easy', camera: 'top' });
    startTwo();
    expect(lastOf('start')).toMatchObject({
      options: {
        robotId: first,
        level: 'easy',
        facing: 'containers',
        opponent: { robotId: second, level: 'hard', facing: 'nursery' },
      },
    });
    expect(view.load!.mock.lastCall![1]).toEqual(['blue', 'red']);
    expect(view.setOptions!.mock.lastCall![0]).toMatchObject({
      camera: 'top',
      aimGuide: true,
      friend: { camera: 'chase', aimGuide: false },
    });
    actions.quit();
    expect(view.setOptions!.mock.lastCall![0]).not.toHaveProperty('friend');
  });

  test('both drive at the same time, each a robot', () => {
    startTwo();
    for (const code of ['KeyW', 'ShiftLeft', 'ArrowUp', 'ArrowLeft']) {
      key('keydown', code, { shiftKey: true });
    }
    expect(held()).toEqual([
      ['forward', 'slow'],
      ['forward', 'left'],
    ]);
    key('keyup', 'ArrowUp', { shiftKey: true });
    // Shift went up without a word: Windows does that when the other Shift is down.
    key('keydown', 'Enter');
    expect(held()).toEqual([['forward'], ['left', 'grip']]);
  });

  test('a key like Ctrl or Alt that one holds by mistake stops nobody', () => {
    startTwo();
    expect(key('keydown', 'AltRight', { key: 'Alt', altKey: true, ctrlKey: true })).toBe(false);
    expect(key('keydown', 'KeyQ', { altKey: true, ctrlKey: true })).toBe(false);
    expect(key('keydown', 'ArrowUp', { altKey: true, ctrlKey: true })).toBe(false);
    expect(held()).toEqual([['arm-down'], ['forward']]);
    expect(key('keyup', 'AltRight', { key: 'Alt' })).toBe(false);
    actions.quit();
    // Alone, a shortcut of the browser stays one.
    startMatch();
    expect(key('keydown', 'KeyD', { ctrlKey: true })).toBe(true);
    expect(key('keydown', 'AltLeft', { key: 'Alt', altKey: true })).toBe(true);
  });

  test('camera and rescue are for the robot of whoever pressed the key', () => {
    choose({ friend, camera: 'top' });
    startTwo();
    const { left, right } = keySet('arrows').page;
    // Not by the press alone: it is a key that they hold, and the match counts for how long.
    key('keydown', right.rescue);
    expect(held()).toEqual([[], ['rescue']]);
    key('keyup', right.rescue);
    key('keydown', left.rescue);
    expect(held()).toEqual([['rescue'], []]);
    key('keyup', left.rescue);
    expect(lastOf('rescue')).toBeUndefined();
    key('keydown', right.camera);
    expect(view.letGo).toHaveBeenLastCalledWith('red');
    expect(loadSettings()).toMatchObject({ first: null, friend: { camera: 'top' } });
    key('keydown', left.camera);
    expect(loadSettings()).toMatchObject({ first: { camera: 'claw' }, friend: { camera: 'top' } });
    expect(view.setOptions!.mock.lastCall![0]).toMatchObject({
      camera: 'claw',
      friend: { camera: 'top' },
    });
  });

  test('Ctrl or Alt that one of them holds takes no key of the page from the other one', () => {
    startTwo();
    update();
    const { left, right } = keySet('arrows').page;
    const withCtrl = (code: string): boolean => key('keydown', code, { ctrlKey: true });
    // Nor does the browser do anything of its own.
    expect(withCtrl(right.rescue)).toBe(false);
    expect(key('keydown', left.rescue, { altKey: true })).toBe(false);
    expect(held()).toEqual([['rescue'], ['rescue']]);
    expect(withCtrl(keySet('arrows').both.penalties)).toBe(false);
    expect(ui.toggleLog).toHaveBeenCalledTimes(1);
    expect(withCtrl(right.camera)).toBe(false);
    expect(view.letGo).toHaveBeenLastCalledWith('red');
    expect(withCtrl(PAGE_KEYS.help)).toBe(false);
    expect(key('keydown', PAGE_KEYS.help, { ctrlKey: true, repeat: true })).toBe(false);
    expect(ui.showKeys).toHaveBeenCalledTimes(2);
    expect(withCtrl(PAGE_KEYS.pause)).toBe(false);
    expect(worker.sent.at(-1)).toEqual({ type: 'pause', paused: true });
    // In the pause nobody drives, and these are shortcuts again.
    expect(withCtrl(PAGE_KEYS.pause)).toBe(true);
    expect(withCtrl('KeyR')).toBe(true);
    expect(ui.hidePause).not.toHaveBeenCalled();
    actions.resume();
    expect(withCtrl('F5'), 'a key that nobody uses').toBe(true);
    expect(withCtrl(PAGE_KEYS.replay)).toBe(false);
    expect(lastOf('review')).toBeDefined();
  });

  test('the list of penalties has the key of the chosen set, and alone the usual one', () => {
    choose({ keySet: 'letters' });
    startTwo();
    key('keydown', PAGE_KEYS.penalties);
    expect(ui.toggleLog).not.toHaveBeenCalled();
    expect(held()).toEqual([[], ['right']]);
    key('keydown', keySet('letters').both.penalties);
    key('keydown', keySet('letters').both.penalties, { repeat: true });
    expect(ui.toggleLog).toHaveBeenCalledTimes(1);
    actions.quit();
    startMatch();
    key('keydown', PAGE_KEYS.penalties);
    expect(ui.toggleLog).toHaveBeenCalledTimes(2);
    expect(key('keydown', PAGE_KEYS.penalties, { ctrlKey: true })).toBe(true);
    expect(ui.toggleLog).toHaveBeenCalledTimes(2);
  });

  test('the sound has a key of its own, because one of them holds the usual one', () => {
    const { sound: forTwo } = keySet('arrows').both;
    const { volume } = DEFAULT_SETTINGS;
    startTwo();
    key('keydown', PAGE_KEYS.sound);
    expect(held()).toEqual([[], ['rescue']]);
    expect(loadSettings().volume).toBe(volume);
    key('keyup', PAGE_KEYS.sound);
    key('keydown', forTwo, { ctrlKey: true });
    expect(loadSettings().volume).toBe(0);
    // Nobody drives in the pause and on the home screen, so there the usual one works again.
    actions.pause();
    key('keydown', forTwo);
    key('keydown', PAGE_KEYS.sound);
    expect(loadSettings().volume).toBe(0);
    actions.quit();
    key('keydown', forTwo);
    expect(loadSettings().volume).toBe(0);
    key('keydown', PAGE_KEYS.sound);
    expect(loadSettings().volume).toBe(volume);
  });

  test('with the letters nobody holds the usual key of the sound, but a finger lies beside it', () => {
    choose({ keySet: 'letters' });
    startTwo();
    key('keydown', PAGE_KEYS.sound);
    expect(loadSettings().volume).toBe(DEFAULT_SETTINGS.volume);
    key('keydown', keySet('letters').both.sound);
    expect(loadSettings().volume).toBe(0);
  });

  test('what the two choose for each other changes nothing for a player alone', () => {
    choose({ robotId: third, level: 'medium', pace: 'full', camera: 'chase' });
    const mine = { robotId: third, level: 'medium', pace: 'full' };
    startTwo();
    expect(lastOf('start')).toMatchObject({ options: mine });
    actions.quit();
    choose({ first: { ...friend, robotId: first }, friend });
    startTwo();
    expect(lastOf('start')).toMatchObject({ options: { robotId: first, level: 'hard' } });
    key('keydown', 'KeyC');
    actions.quit();
    actions.start('solo-match');
    expect(lastOf('start')).toMatchObject({ options: mine });
    expect(loadSettings().camera).toBe('chase');
  });

  test('a crew goes back in time from the pause, and not by a slip beside the cone', () => {
    startTwo('solo-match', true);
    const status = { elapsed: 9, rewinds: 0, canRewind: true, robot: { team: 'blue' }, scores: {} };
    update({ status });
    key('keydown', PAGE_KEYS.back);
    expect(lastOf('rewind')).toBeUndefined();
    key('keydown', PAGE_KEYS.pause);
    key('keydown', PAGE_KEYS.back);
    expect(lastOf('rewind')).toBeDefined();
  });

  test('a new speed of one friend is for the robot of that friend', () => {
    choose({ friend });
    startTwo();
    worker.sent.length = 0;
    choose({ friend: { ...friend, pace: 'calm' } });
    choose({ first: { ...friend, pace: 'normal' } });
    expect(worker.sent).toEqual([
      { type: 'pace', pace: 'calm', team: 'red' },
      { type: 'pace', pace: 'normal', team: 'blue' },
    ]);
  });

  test('in the menu a new speed of a friend goes to nobody', () => {
    choose({ friend });
    startTwo();
    actions.quit();
    choose({ modeId: 'judging' });
    answerReady();
    worker.sent.length = 0;
    choose({ friend: { ...friend, pace: 'calm' } });
    expect(worker.sent).toEqual([]);
  });

  test('a pause and a lost window stop both', () => {
    startTwo();
    for (const stop of [
      () => key('keydown', 'Escape'),
      () => window.dispatchEvent(new Event('blur')),
    ]) {
      key('keydown', 'KeyW');
      key('keydown', 'ArrowUp');
      stop();
      expect(worker.sent.at(-1)).toEqual({ type: 'pause', paused: true });
      actions.resume();
      expect(held()).toEqual([[], []]);
    }
  });

  test('other keys that the two choose in the pause work at once', () => {
    startTwo();
    actions.pause();
    choose({ keySet: 'letters' });
    actions.resume();
    key('keydown', 'KeyI');
    expect(held()).toEqual([[], ['forward']]);
  });

  test('the mistakes of both can be seen again, or only those of one', () => {
    startTwo();
    update();
    const clip = (team: string, time: number) => ({
      ...{ kind: 'penalty', team, rule: 'P-LOOSE', points: -50, count: 1 },
      ...{ time, first: time, from: time - 3, to: time + 1, at: null, pieces: [] },
    });
    const clips = [clip('blue', 4), clip('red', 7)];
    const mistakesOf = (open: () => void): unknown => {
      open();
      worker.onmessage({ data: { type: 'review', clips, moments: [], start: 0, end: 9 } });
      vi.mocked(requestAnimationFrame).mock.lastCall![0](0);
      const state = ui.drawReplay!.mock.lastCall![0] as { clip: { team: string } | null };
      actions.closeReplay();
      return state.clip?.team;
    };
    expect(mistakesOf(() => key('keydown', PAGE_KEYS.replay))).toBe('red');
    expect(mistakesOf(() => actions.openReplay('blue'))).toBe('blue');
  });

  test('beside the result is the side of the winner', () => {
    const covered = { left: 0.4, bottom: 0 };
    const seenAfter = (blue: number, red: number): unknown => {
      startTwo();
      const opponent = { team: 'red', robotId: second, score: result(red).score, log: [] };
      update({ result: { ...result(blue), modeId: 'friend-match', opponent } });
      actions.coverResult(covered);
      return view.goRound!.mock.lastCall![2];
    };
    expect(seenAfter(20, 90)).toBe('red');
    expect(seenAfter(90, 20)).toBe('blue');
    expect(seenAfter(50, 50)).toBe('blue');
  });

  test('a crew is one pair of hands, also after a restart, and never for a step of the path', () => {
    choose({ driver: 'right' });
    startTwo('solo-match', true);
    const isCrew = (): unknown => (lastOf('start') as { options: { crew: boolean } }).options.crew;
    expect(isCrew()).toBe(true);
    expect(view.load!.mock.lastCall![1]).toEqual(['blue']);
    key('keydown', 'ArrowUp');
    key('keydown', 'Space');
    expect(held()).toEqual([['grip', 'forward']]);
    actions.restart();
    expect(isCrew()).toBe(true);
    actions.start('solo-match', 'first-tree', true);
    expect(isCrew()).toBe(false);
    actions.start('precision', undefined, true);
    expect(isCrew()).toBe(false);
  });

  test('a crew can swap its jobs and take other keys in the middle of a match', () => {
    startTwo('solo-match', true);
    key('keydown', 'KeyW');
    choose({ driver: 'right' });
    expect(held()).toEqual([[]]);
    key('keydown', 'KeyW');
    key('keydown', 'ArrowUp');
    expect(held()).toEqual([['arm-up', 'forward']]);
    choose({ keySet: 'letters' });
    key('keydown', 'KeyI');
    expect(held()).toEqual([['forward']]);
  });

  test('the keys for two are shown until two have played a whole match', () => {
    finishMatch(100, { seconds: 180 });
    startTwo('solo-match', true);
    expect(ui.showKeys).toHaveBeenLastCalledWith(true);
    update({ result: { ...result(50), crew: true } });
    startTwo();
    expect(ui.showKeys).toHaveBeenLastCalledWith(false);
  });

  test('what two people did is kept, but it is neither a best result nor a step', () => {
    startTwo('solo-match', true);
    update({ result: { ...result(900), crew: true } });
    finishMatch(100);
    const about = ui.showResult!.mock.lastCall![1] as About;
    expect(about.best).toBeNull();
    expect(loadResults().map(({ crew, total }) => [crew ?? false, total])).toEqual([
      [false, 100],
      [true, 900],
    ]);
  });
});

test('a field that comes too late belongs to nobody', () => {
  const field = (modeId: string): void => answerReady({ modeId });
  actions.start('solo-match');
  field('free-practice');
  field('judging');
  expect(ui.showMatch).not.toHaveBeenCalled();
  field('solo-match');
  expect(ui.showMatch).toHaveBeenCalledOnce();
  actions.quit();
  actions.start('judging');
  field('solo-match');
  expect(ui.openJudge).not.toHaveBeenCalled();
  field('judging');
  expect(ui.openJudge).toHaveBeenCalledOnce();
});

test('the next input goes out with the picture, or at once while the physics is behind', () => {
  const inputs = () => worker.sent.filter(({ type }) => type === 'input').length;
  const draw = () => vi.mocked(requestAnimationFrame).mock.lastCall![0](0);
  const answer = (isBehind: boolean) => {
    const update = { status: STATUS, scene: {}, events: [], moments: [], result: null };
    worker.onmessage({ data: { type: 'update', update, isBehind, isSlow: false } });
  };
  startMatch();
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
  /** What is heard in the hall can be seen there, too. */
  const hasCrowd = (): unknown => view.setOptions!.mock.lastCall![0].crowd;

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
    actions.pause();
    expect(sound.pause).toHaveBeenLastCalledWith(true);
    actions.resume();
    expect(sound.pause).toHaveBeenLastCalledWith(false);
    actions.quit();
    expect(sound.pause).toHaveBeenLastCalledWith(true);
  });

  test('knows who listens: both of two friends, and spectators where two robots play', () => {
    const listeners = (modeId: string, crew = false): unknown => {
      actions.start(modeId, undefined, crew);
      answerReady();
      return sound.load!.mock.lastCall![1];
    };
    expect(listeners('free-practice')).toEqual({ players: ['blue'], crowd: false });
    expect(listeners('nursery-rush')).toEqual({ players: ['blue'], crowd: false });
    expect(listeners('bot-match', true)).toEqual({ players: ['blue'], crowd: true });
    expect(listeners('friend-match')).toEqual({ players: ['blue', 'red'], crowd: true });
    expect(hasCrowd()).toBe(true);
    // Nobody drives here. So both robots are as near as one's own, and the hall is empty.
    expect(listeners('judging')).toEqual({ players: ['blue', 'red'] });
    expect(hasCrowd()).toBe(false);
  });

  test('is on in a match of the strategy lab as well, without spectators', () => {
    compare();
    actions.lab.watch('blocks-first', 90);
    worker.onmessage({ data: LAB_REVIEW });
    expect(sound.load!.mock.lastCall![1]).toEqual({ players: ['blue', 'red'] });
    expect(hasCrowd()).toBe(false);
    picture();
    const { scene, status } = FIRST;
    worker.onmessage({ data: { type: 'scene', time: 90, scene, status } });
    expect(sound.show).toHaveBeenCalledWith(scene, status, 90, 1);
  });

  test('goes off with its key while somebody judges a match', () => {
    actions.start('judging');
    answerReady();
    press(PAGE_KEYS.sound);
    expect(volumes()).toEqual([0]);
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

describe('the tournament', () => {
  const shownDay = (): Tournament => ui.showHome!.mock.lastCall![3] as Tournament;
  const asked = (): SessionOptions => {
    const starts = worker.sent.filter(({ type }) => type === 'start');
    return (starts.at(-1) as { options?: SessionOptions }).options!;
  };
  const update = (change: object): void =>
    worker.onmessage({
      data: {
        type: 'update',
        update: {
          ...{
            status: { robot: { team: 'blue' }, scores: {} },
            scene: {},
            events: [],
            moments: [],
          },
          ...{ result: null, ...change },
        },
      },
    });
  /** The match that has begun, played to its end. */
  const end = (points: number): void => {
    const day = shownDay();
    const seed = asked().seed;
    update({ result: { ...endingOf(day, { points }), seed } });
  };

  test('is no mode that simply starts: its page opens first', () => {
    actions.start('tournament');
    expect(worker.sent).toEqual([]);
    expect(ui.openTournament).toHaveBeenCalledTimes(1);
  });

  test('gives the match its rival, its pieces and a hall full of people', () => {
    const facing = 'nursery';
    choose({ level: 'medium', botSkill: 'champion', botRobot: third, treeValue: 90, facing });
    actions.changeSettings(loadSettings());
    const { rival, seed } = nextMatch(shownDay())!;
    actions.playTournament();
    expect(asked()).toMatchObject({
      ...{ modeId: 'tournament', robotId: first, level: 'medium', treeValue: 90, seed, facing },
      ...{ opponent: { robotId: rival.robotId, skill: rival.skill }, crew: false },
    });
    answerReady();
    expect(ui.showMatch!.mock.lastCall!.slice(2)).toEqual([
      ...[null, false],
      { index: 0, of: 5, rival, seed },
    ]);
    expect(sound.load!.mock.lastCall![1]).toMatchObject({ crowd: true });
    actions.quit();
    actions.start('bot-match');
    expect(asked()).toMatchObject({ opponent: { robotId: third, skill: 'champion' } });
    answerReady();
    expect(ui.showMatch!.mock.lastCall![4]).toBeNull();
  });

  test('puts a result into its table and leads back there', () => {
    actions.playTournament();
    answerReady();
    end(260);
    expect(ui.showResult!.mock.lastCall![1]).toMatchObject({ tournament: { counts: true } });
    actions.quit();
    expect(ui.openTournament).toHaveBeenCalledTimes(1);
    expect(shownDay().rounds[0]).toMatchObject({ starts: 1, result: { points: 260 } });
    expect(nextMatch(shownDay())!.index).toBe(1);
    expect(loadResults()).toMatchObject([{ modeId: 'tournament', total: 260 }]);
  });

  test('nothing of it is left in a match that only bots play', () => {
    actions.playTournament(true);
    answerReady();
    actions.quit();
    compare();
    actions.lab.watch('blocks-first', 90);
    worker.onmessage({ data: LAB_REVIEW });
    press(PAGE_KEYS.pause);
    expect(ui.returnToLab).toHaveBeenCalledOnce();
    actions.start('judging');
    actions.quit();
    // Only the match of the tournament led back to its page.
    expect(ui.openTournament).toHaveBeenCalledOnce();
  });

  test('a match that was left waits with other pieces', () => {
    actions.playTournament();
    const { seed } = asked();
    answerReady();
    actions.pause();
    actions.quit();
    expect(ui.openTournament).toHaveBeenCalledTimes(1);
    expect(shownDay().rounds[0]).toMatchObject({ starts: 1, result: null });
    actions.playTournament();
    expect(asked().seed).not.toBe(seed);
  });

  test('keeps the robot and the crew of the first match', () => {
    actions.playTournament(true);
    expect(asked().crew).toBe(true);
    answerReady();
    end(100);
    actions.quit();
    choose({ robotId: second });
    expect(shownDay().robotId).toBe(first);
    actions.playTournament(false);
    expect(asked()).toMatchObject({ robotId: first, crew: true });
    expect(loadSettings().robotId).toBe(first);
    actions.quit();
    choose({ robotId: second });
    actions.renewTournament();
    expect(shownDay()).toMatchObject({ robotId: second, crew: false });
    expect(shownDay().rounds.every(({ starts }) => starts === 0)).toBe(true);
  });

  test('its fifth match finishes the last step of the path, but not for a crew', () => {
    const play = (crew: boolean): readonly string[] => {
      actions.renewTournament();
      for (let match = 0; match < 5; match++) {
        actions.playTournament(crew);
        answerReady();
        end(10);
        actions.quit();
      }
      expect(nextMatch(shownDay())).toBeNull();
      return loadSteps();
    };
    expect(play(true)).toEqual([]);
    expect(play(false)).toEqual(['tournament']);
    // It stays done: with another robot, in a new tournament, and when the page is opened again.
    choose({ robotId: second });
    actions.renewTournament();
    expect(shownDay()).toMatchObject({ robotId: second });
    const opened = new Logbook(() => {}).known;
    for (const known of [ui.showHome!.mock.lastCall![1] as Evidence, opened]) {
      expect(pathOf(known).at(-1)).toMatchObject({ skill: { id: 'tournament' }, isDone: true });
    }
  });

  test('says so when another tab was faster', () => {
    actions.playTournament();
    answerReady();
    const mine = shownDay();
    const { seed } = asked();
    saveTournament(playNext(loadTournament()!, { points: 500 }));
    update({ result: { ...endingOf(mine, { points: 20 }), seed } });
    expect(ui.showResult!.mock.lastCall![1]).toMatchObject({ tournament: { counts: false } });
    actions.quit();
    expect(shownDay().rounds[0]).toMatchObject({ result: { points: 500 } });
  });

  test('goes with everything else that is known about the player', () => {
    actions.playTournament();
    actions.quit();
    actions.clearResults();
    expect(loadTournament()).toBeNull();
  });

  test('the robot of the next rival stands behind its page', () => {
    const covered = { left: 0.6, bottom: 0.3 };
    actions.cover(covered, { robotId: second, isRival: true });
    vi.runAllTimers();
    expect(shownRobots()).toEqual([first, second]);
    actions.cover(covered, null);
    vi.runAllTimers();
    expect(shownRobots()).toEqual([first, second, first]);
  });
});
