import { describe, expect, test, vi } from 'vitest';
import { keySet, PAGE_KEYS } from '../control';
import { version } from '../../package.json';
import { getMode } from '../modes';
import type { DrillResult } from '../modes/types';
import { DEFAULT_SETTINGS, loadResults, loadSettings } from '../progress';
import { EDITION } from '../replay';
import type { AboutResult as About, UiActions } from '../ui/types';
import {
  actions,
  answerReady,
  choose,
  finishMatch,
  first,
  held,
  key,
  lastOf,
  picture,
  press,
  result,
  second,
  startMatch,
  startTwo,
  STATUS,
  stored,
  third,
  ui,
  update,
  view,
  worker,
} from './testing';

test('a new player starts on blue', () => {
  actions.start('bot-match');
  expect(worker.sent.at(-1)).toMatchObject({ options: { team: 'blue' } });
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

test('a drill with situations brings another one only when the player asks for it', () => {
  const { situations } = getMode('last-seconds').drill!;
  const [one, two, three] = situations!.prepared.map(({ seed }) => seed);
  const seed = (): unknown =>
    (worker.sent.at(-1) as unknown as { options: { seed: number } }).options.seed;
  actions.start('last-seconds');
  answerReady();
  expect(seed()).toBe(one);
  actions.restart();
  expect(seed()).toBe(one);
  actions.playSituation();
  expect(seed()).toBe(two);
  actions.playSituation(three);
  expect(seed()).toBe(three);
  actions.playSituation();
  expect(seed()).toBe(one);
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
  const say = (change: object): void => update({ status: { ...STATUS, ...change } });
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
    update({ result: result(0) });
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
    update({ status, scene });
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

test('only a penalty shows points on the field of a drill', () => {
  const moments = [{ kind: 'gain' }, { kind: 'penalty' }];
  const shownIn = (modeId: string): unknown => {
    actions.start(modeId);
    answerReady();
    update({ moments });
    return view.celebrate!.mock.lastCall![0];
  };
  expect(shownIn('precision')).toEqual([{ kind: 'penalty' }]);
  expect(shownIn('solo-match')).toEqual(moments);
});

test('a slow picture brings one line of help, and none in the pause menu', () => {
  startMatch();
  view.stats!.mockReturnValue({ fps: 20, quality: 'fast' });
  for (let second = 0; second < 9; second++) {
    update();
    vi.advanceTimersByTime(1000);
  }
  expect(ui.showSpeedHelp!.mock.lastCall).toEqual(['slow-at-lowest']);
  actions.pause();
  update();
  expect(ui.showSpeedHelp!.mock.lastCall).toEqual([null]);
});

test('a match that runs in slow motion says so, also when the picture is quick', () => {
  startMatch();
  for (let second = 0; second < 9; second++) {
    expect(ui.showSpeedHelp!.mock.lastCall).toEqual([null]);
    update({}, { isSlow: true });
    vi.advanceTimersByTime(1000);
  }
  expect(ui.showSpeedHelp!.mock.lastCall).toEqual(['slow-motion']);
  // The words stay while somebody reads them, also when the match is on time for a moment.
  view.stats!.mockReturnValue({ fps: 30, quality: 'fast' });
  update();
  expect(ui.showSpeedHelp!.mock.lastCall).toEqual(['slow-motion']);
});

test('when fewer pictures are enough for the match, the line says so', () => {
  startMatch();
  for (let second = 0; second < 5; second++) {
    update({}, { isSlow: true });
    vi.advanceTimersByTime(1000);
  }
  view.stats!.mockReturnValue({ fps: 30, quality: 'balanced' });
  for (let second = 0; second < 4; second++) {
    update();
    vi.advanceTimersByTime(1000);
  }
  expect(ui.showSpeedHelp!.mock.lastCall).toEqual(['fewer-pictures']);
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

describe('two people', () => {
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
    expect(loadSettings()).toMatchObject({ first: { camera: 'top' }, friend: { camera: 'top' } });
    key('keydown', left.camera);
    expect(loadSettings()).toMatchObject({ first: { camera: 'claw' }, friend: { camera: 'top' } });
    expect(view.setOptions!.mock.lastCall![0]).toMatchObject({
      camera: 'claw',
      friend: { camera: 'top' },
    });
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
      picture();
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
