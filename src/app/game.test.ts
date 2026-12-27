import { describe, expect, test, vi } from 'vitest';
import { PAGE_KEYS } from '../control';
import { BUILDING_PLANS } from '../control/bot';
import { nextMatch, type Tournament } from '../modes/tournament';
import { endingOf, playNext } from '../modes/tournament/testing';
import type { SessionOptions } from '../modes/types';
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
import { Logbook } from './logbook';
import {
  actions,
  answerReady,
  canvas,
  CHOICE,
  choose,
  compare,
  finishMatch,
  first,
  FIRST,
  LAB_REVIEW,
  picture,
  pointer,
  press,
  result,
  second,
  SETUP,
  sound,
  startMatch,
  STATUS,
  stored,
  third,
  ui,
  update,
  view,
  worker,
} from './testing';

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

/** One picture of a match that goes on. */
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
    // Its answer may be on the way already, and nobody listens any more.
    expect(lab.onmessage).toBeNull();
    expect(lab.terminate).toHaveBeenCalledOnce();
  });
});

describe('the replay', () => {
  const REVIEW = { data: { type: 'review', clips: [], start: 0, end: 9 } };
  const status = { ...STATUS, canRewind: true };
  const say = (change: object = {}, scene: object = {}): void =>
    update({ status: { ...status, ...change }, scene });
  const sent = (): string[] => worker.sent.map(({ type }) => type);

  test('opens with one key during play, without the pause menu in between', () => {
    startMatch();
    say();
    press(PAGE_KEYS.replay);
    expect(worker.sent.slice(-2)).toEqual([{ type: 'pause', paused: true }, { type: 'review' }]);
    worker.onmessage(REVIEW);
    expect(ui.openReplay).toHaveBeenCalledOnce();
    expect(ui.showPause).not.toHaveBeenCalled();
  });

  test('gives back the picture and the menu that were there before', () => {
    startMatch();
    const scene = { robots: [], pieces: [] };
    say({}, scene);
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
    say();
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
    say({ elapsed: 0 });
    press(PAGE_KEYS.replay);
    expect(sent()).not.toContain('review');
    expect(ui.showPause).not.toHaveBeenCalled();
  });

  test('does not open any more when the player goes on before it is there', () => {
    startMatch();
    say();
    press(PAGE_KEYS.replay);
    press(PAGE_KEYS.pause);
    worker.onmessage(REVIEW);
    expect(ui.openReplay).not.toHaveBeenCalled();
  });

  test('keeps the keys of the robot away from the match', () => {
    startMatch();
    say();
    press(PAGE_KEYS.replay);
    worker.onmessage(REVIEW);
    worker.sent.length = 0;
    for (const code of ['KeyW', 'Space', PAGE_KEYS.rescue, PAGE_KEYS.back]) press(code);
    expect(worker.sent).toEqual([]);
  });

  test('five seconds back is asked for where it is allowed, and the display forgets them', () => {
    startMatch();
    say({ canRewind: false });
    press(PAGE_KEYS.back);
    expect(sent()).not.toContain('rewind');
    say();
    press(PAGE_KEYS.back);
    expect(worker.sent.at(-1)).toEqual({ type: 'rewind' });
    for (const forget of [ui.forgetAfter, view.forget]) expect(forget).not.toHaveBeenCalled();
    say({ elapsed: 4, rewinds: 1 });
    expect(ui.forgetAfter).toHaveBeenCalledWith(4);
    expect(view.forget).toHaveBeenCalledOnce();
    // In the pause as well, and the pause stays.
    press(PAGE_KEYS.pause);
    actions.rewind();
    expect(sent().at(-1)).toBe('rewind');
    expect(ui.resumeMatch).not.toHaveBeenCalled();
  });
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

test('the next input goes out with the picture, once the last one is answered', () => {
  const inputs = () => worker.sent.filter(({ type }) => type === 'input').length;
  startMatch();
  picture();
  picture();
  expect(inputs()).toBe(1);
  update();
  expect(inputs()).toBe(1);
  picture();
  expect(inputs()).toBe(2);
  actions.pause();
  update();
  picture();
  expect(inputs()).toBe(2);
});

test('a match that stays late draws every second picture only, until it is on time again', () => {
  /** How many of the next ten pictures are drawn. */
  const drawn = (): number => {
    view.render!.mockClear();
    for (let i = 0; i < 10; i++) picture(performance.now() + (i * 1000) / 60);
    return view.render!.mock.calls.length;
  };
  startMatch();
  expect(drawn()).toBe(10);
  const beLate = (seconds: number): void => {
    for (let second = 0; second < seconds; second++) {
      update({}, { isSlow: true });
      vi.advanceTimersByTime(1000);
    }
  };
  const takeABreak = (): void => {
    actions.pause();
    // What was on its way may still come. It says nothing about the computer, and neither does the break.
    update();
    vi.advanceTimersByTime(60_000);
    actions.resume();
  };
  beLate(3);
  takeABreak();
  expect(drawn()).toBe(10);
  beLate(3);
  expect(drawn()).toBe(5);
  expect(view.leaveOut).toHaveBeenCalledTimes(5);
  update();
  takeABreak();
  update();
  expect(drawn()).toBe(5);
  for (let second = 0; second < 17; second++) {
    update();
    vi.advanceTimersByTime(1000);
  }
  expect(drawn()).toBe(10);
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
      update({ moments });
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
});
