import { beforeEach, describe, expect, test, vi } from 'vitest';
import { REPLAY_KEYS, SPOT_KEYS } from '../control';
import type { Clip } from '../modes/clips';
import { getMode } from '../modes/list';
import type { GameView } from '../render/types';
import type { GameUi, ReplayState } from '../ui/types';
import type { ToWorker } from './protocol';
import { ReplayRoom } from './replay-room';

const clip = (time: number, change: Partial<Clip> = {}): Clip => ({
  kind: 'penalty',
  team: 'blue',
  rule: 'P-LOOSE',
  points: -50,
  count: 1,
  time,
  first: time,
  from: time - 3,
  to: time + 2,
  at: null,
  pieces: [],
  ...change,
});
const early = clip(20);
const late = clip(60);
const tree = clip(40, { kind: 'tree', rule: 'S-TREE', points: 140 });
const CLIPS = [early, tree, late];

const ui = { openReplay: vi.fn(), drawReplay: vi.fn<(state: ReplayState) => void>() };
const view = {
  show: vi.fn(),
  lookAt: vi.fn(),
  lookFrom: vi.fn(),
  walk: vi.fn(),
  mark: vi.fn(),
  letGo: vi.fn(() => false),
};
const send = vi.fn<(message: ToWorker) => void>();
const sound = { show: vi.fn(), pause: vi.fn() };
let room: ReplayRoom;
let nowMs = 0;

beforeEach(() => {
  vi.clearAllMocks();
  nowMs = 0;
  room = new ReplayRoom(ui as unknown as GameUi, () => view as unknown as GameView, send, sound);
});

const open = (clips: readonly Clip[], modeId = 'solo-match'): void =>
  room.open(
    { type: 'review', clips, moments: [], start: 0, end: 100 },
    {
      ...{ mode: getMode(modeId), team: 'blue', mistakeOf: 'blue' },
      cameraOf: () => 'top',
    },
  );
const draw = (seconds = 0): ReplayState => {
  for (let ms = 0; ms <= seconds * 1000; ms += 20) room.draw((nowMs += 20));
  return ui.drawReplay.mock.lastCall![0];
};
const answer = (): void =>
  room.receive({ type: 'scene', time: 0, scene: {} as never, status: { scores: {} } as never });
const press = (code: string, isRepeat = false): boolean => room.press(code, isRepeat);

test('begins with the last mistake and stops at the step in which it counted', () => {
  open(CLIPS);
  expect(draw()).toMatchObject({ clip: late, isPlaying: true });
  expect(draw(3)).toMatchObject({ clip: late, isPlaying: false, time: 60 });
});

test('a match of bots begins at the second that was asked for, and nobody in it is "you"', () => {
  room.open(
    { type: 'review', clips: CLIPS, moments: [], start: 0, end: 100 },
    {
      mode: getMode('solo-match'),
      team: 'blue',
      mistakeOf: null,
      cameraOf: () => 'top',
      watchFrom: 30,
    },
  );
  expect(ui.openReplay.mock.lastCall![0]).toMatchObject({ isDuel: false, isFriends: true });
  const { time, clip: shown, isPlaying } = draw();
  expect(time).toBeCloseTo(30, 1);
  expect({ shown, isPlaying }).toEqual({ shown: null, isPlaying: true });
});

test('the hall shows the points of a decision together with the replay, not a little later', () => {
  const points = { kind: 'gain', team: 'blue', points: 140, rule: 'S-TREE', at: null } as const;
  const moments = [{ ...points, pieces: [], since: 40, time: 40.25 }];
  room.open(
    { type: 'review', clips: [tree], moments, start: 0, end: 100 },
    { mode: getMode('bot-match'), team: 'blue', mistakeOf: 'blue', cameraOf: () => 'top' },
  );
  const scoresIn = (seconds: number): unknown => {
    draw();
    room.seek(seconds);
    answer();
    draw();
    const scores = { blue: { total: 0, trees: 1 }, red: { total: 0, trees: 0 } };
    const status = { elapsed: seconds, scores } as never;
    room.receive({ type: 'scene', time: seconds, scene: {} as never, status });
    return view.show.mock.lastCall![1];
  };
  expect(scoresIn(39.9)).toMatchObject({ scores: { blue: { total: 0 }, red: { total: 0 } } });
  expect(scoresIn(40)).toEqual({
    elapsed: 40,
    scores: { blue: { total: 140, trees: 1 }, red: { total: 0, trees: 0 } },
  });
});

test('without a mistake it begins with what counted most, without anything with the last seconds', () => {
  open([clip(10, { kind: 'lead', rule: 'S-BLOCK2', points: 30 }), tree, clip(50, { team: 'red' })]);
  expect(draw().clip).toBe(tree);
  open([]);
  const { time, clip: shown, isPlaying } = draw();
  expect(time).toBeCloseTo(95, 1);
  expect({ shown, isPlaying }).toEqual({ shown: null, isPlaying: true });
});

test('in a drill only penalties count', () => {
  open(CLIPS, 'precision');
  expect(ui.openReplay.mock.lastCall![0]).toMatchObject({ clips: [early, late], isDrill: true });
});

test('asks for one picture at a time, and for none twice', () => {
  open(CLIPS);
  draw(0.5);
  expect(send).toHaveBeenCalledOnce();
  answer();
  draw();
  expect(send).toHaveBeenCalledTimes(2);
  draw(4);
  answer();
  draw();
  expect(send.mock.lastCall![0]).toEqual({ type: 'look', time: 60 });
  answer();
  send.mockClear();
  draw(1);
  expect(send).not.toHaveBeenCalled();
});

test('can be heard at the speed that is seen, and only while the picture moves', () => {
  open(CLIPS);
  room.setSpeed(0.25);
  draw(0.1);
  expect(sound.pause).toHaveBeenLastCalledWith(false);
  answer();
  const [asked] = send.mock.lastCall! as [{ time: number }];
  expect(sound.show.mock.lastCall!.slice(2)).toEqual([asked.time, 0.25]);
  press(REPLAY_KEYS.play);
  draw();
  expect(sound.pause).toHaveBeenLastCalledWith(true);
});

test('a picture that arrives after closing does not cover the match', () => {
  open(CLIPS);
  draw();
  room.close();
  answer();
  expect(view.show).not.toHaveBeenCalled();
});

test('the arrows walk through the list, round and round', () => {
  open(CLIPS);
  press(REPLAY_KEYS.next);
  expect(draw().clip).toBe(early);
  press(REPLAY_KEYS.previous);
  expect(draw().clip).toBe(late);
  press(REPLAY_KEYS.previous);
  expect(draw().clip).toBe(tree);
});

test('whoever watches on gets every ruling as it is made', () => {
  open(CLIPS);
  room.seek(38);
  expect(draw()).toMatchObject({ clip: null, isPlaying: false });
  press(REPLAY_KEYS.play);
  expect(draw(1).clip).toBeNull();
  expect(draw(1.5).clip).toBe(tree);
  expect(draw(2).clip).toBeNull();
});

test('a held key steps on, but does not choose or stop again and again', () => {
  open(CLIPS);
  draw(3);
  const before = draw().time;
  for (let n = 0; n < 5; n++) expect(press(REPLAY_KEYS.earlier, true)).toBe(true);
  expect(draw().time).toBeLessThan(before);
  expect(press(REPLAY_KEYS.next, true)).toBe(true);
  expect(press(REPLAY_KEYS.play, true)).toBe(true);
  expect(draw()).toMatchObject({ clip: late, isPlaying: false });
  expect(press('KeyW', false)).toBe(false);
});

test('of two friends each can walk through their own scenes', () => {
  const theirs = clip(80, { team: 'red' });
  room.open(
    { type: 'review', clips: [...CLIPS, theirs], moments: [], start: 0, end: 100 },
    {
      ...{ mode: getMode('friend-match'), team: 'blue', mistakeOf: null },
      cameraOf: (team) => (team === 'red' ? 'chase' : 'top'),
    },
  );
  expect(ui.openReplay.mock.lastCall![0]).toMatchObject({ isDuel: true, isFriends: true });
  // Of all mistakes the last one, whoever made it.
  expect(draw()).toMatchObject({ clip: theirs, only: null });
  // Nothing of it can be seen from close up, so each scene is seen as its own player saw it.
  expect(view.lookFrom.mock.lastCall).toEqual(['chase', 'red']);
  room.only('blue');
  expect(draw()).toMatchObject({ clip: late, only: 'blue' });
  expect(view.lookFrom.mock.lastCall).toEqual(['top', 'blue']);
  press(REPLAY_KEYS.next);
  expect(draw().clip).toBe(early);
  press(REPLAY_KEYS.previous);
  expect(draw().clip).toBe(late);
  // It shows one of these already, so it goes on.
  room.only(null);
  expect(draw()).toMatchObject({ clip: late, only: null });
  room.only('red');
  press(REPLAY_KEYS.next);
  expect(draw().clip).toBe(theirs);
});

test('Enter plays and stops as well, for whoever sits on the right', () => {
  open(CLIPS);
  draw();
  expect(press(REPLAY_KEYS.playRight)).toBe(true);
  expect(draw().isPlaying).toBe(false);
});

test('the speed stays for the next replay', () => {
  open(CLIPS);
  press('Digit8');
  room.close();
  open(CLIPS);
  expect(draw().speed).toBe(0.125);
});

describe('at the spot', () => {
  const wall = clip(60, { rule: 'P-WALL', at: [-1, 0.1, -1.5], pieces: [3] });
  const crossing = clip(30, { rule: 'P-CROSS', at: [0, 0, 0] });
  /** The worker answers every question. */
  const watch = (seconds = 0): ReplayState => {
    for (let ms = 0; ms <= seconds * 1000; ms += 20) {
      draw();
      answer();
    }
    return draw();
  };

  test('the camera knows the decision before the first picture of the scene', () => {
    open([wall]);
    draw(0.2);
    expect(send.mock.calls).toEqual([[{ type: 'look', time: 60 }]]);
    answer();
    expect(view.lookAt).toHaveBeenCalledWith(wall, expect.anything());
    expect(view.show).not.toHaveBeenCalled();
    expect(watch()).toMatchObject({ camera: 'spot' });
    expect(view.show).toHaveBeenCalled();
    const { time } = send.mock.calls[1]![0] as { time: number };
    expect(time).toBeCloseTo(58, 1);
  });

  test('marks the picture in which it was decided, and no other', () => {
    open([wall]);
    watch(1);
    expect(view.mark.mock.lastCall).toEqual([null]);
    watch(2);
    expect(view.mark.mock.lastCall).toEqual([wall]);
    press(REPLAY_KEYS.later);
    watch();
    expect(view.mark.mock.lastCall).toEqual([null]);
  });

  test('whoever leaves a scene before its spot is known gets the next one', () => {
    open([wall, crossing]);
    draw();
    press(REPLAY_KEYS.next);
    answer();
    expect(view.lookAt).not.toHaveBeenCalled();
    watch();
    expect(view.lookAt.mock.calls.map(([shown]) => shown)).toEqual([crossing]);
  });

  test('C goes on to the cameras of the match, and the next scene begins at its spot again', () => {
    open([wall, crossing]);
    watch();
    const cameras = Array.from({ length: 5 }, () => {
      room.nextCamera();
      return draw().camera;
    });
    expect(cameras).toEqual(['driver', 'chase', 'top', 'claw', 'spot']);
    room.nextCamera();
    press(REPLAY_KEYS.next);
    expect(watch(0.1).camera).toBe('spot');
  });

  test('no camera changes the speed that the viewer chose', () => {
    for (const code of ['Digit1', 'Digit4'] as const) {
      open([wall, crossing]);
      press(code);
      watch();
      const speeds = Array.from({ length: 6 }, () => {
        room.nextCamera();
        return draw().speed;
      });
      expect(speeds).toEqual(Array(6).fill(1 / Number(code.at(-1))));
    }
  });

  test('far from its scene it goes back to the camera of the match', () => {
    open([wall]);
    watch();
    room.seek(10);
    expect(watch().camera).toBe('top');
    room.nextCamera();
    expect(draw().camera).toBe('claw');
  });

  test('a lead that the other team gave away has no spot', () => {
    open([clip(60, { kind: 'lead', rule: null, points: 0, at: [0, 0, 0] })]);
    expect(watch(3).camera).toBe('top');
    expect(view.lookAt).not.toHaveBeenCalled();
    expect(view.mark).not.toHaveBeenCalledWith(expect.anything());
  });

  test('held keys walk round the spot until they are let go', () => {
    open([wall]);
    watch();
    expect(press(SPOT_KEYS.right)).toBe(true);
    press(SPOT_KEYS.nearer);
    expect(view.walk.mock.lastCall).toEqual([{ right: 1, up: 0, nearer: 1 }]);
    room.release(SPOT_KEYS.right);
    expect(view.walk.mock.lastCall).toEqual([{ right: 0, up: 0, nearer: 1 }]);
    room.letGo();
    expect(view.walk.mock.lastCall).toEqual([{ right: 0, up: 0, nearer: 0 }]);
    room.nextCamera();
    expect(press(SPOT_KEYS.right)).toBe(false);
  });
});

test('without a scene the picture is seen as the chosen one of two friends has seen it', () => {
  const at = [0, 0, 0] as const;
  const theirs = clip(60, { team: 'red', at });
  const openFor = (clips: readonly Clip[]): void =>
    room.open(
      { type: 'review', clips, moments: [], start: 0, end: 100 },
      {
        ...{ mode: getMode('friend-match'), team: 'blue', mistakeOf: 'red' },
        cameraOf: (team) => (team === 'red' ? 'chase' : 'top'),
      },
    );
  openFor([clip(20, { at }), theirs]);
  room.only('red');
  draw();
  answer();
  expect(draw()).toMatchObject({ clip: theirs, camera: 'spot' });
  room.seek(90);
  expect(draw().clip).toBeNull();
  expect(draw()).toMatchObject({ camera: 'chase', only: 'red' });
  expect(view.lookFrom.mock.lastCall).toEqual(['chase', 'red']);
  // Also when there is no scene at all.
  openFor([]);
  expect(view.lookFrom.mock.lastCall).toEqual(['top', 'blue']);
  room.only('red');
  expect(view.lookFrom.mock.lastCall).toEqual(['chase', 'red']);
});
