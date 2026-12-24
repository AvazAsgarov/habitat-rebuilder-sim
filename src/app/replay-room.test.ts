import { beforeEach, expect, test, vi } from 'vitest';
import { REPLAY_KEYS } from '../control';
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
  told: time,
  from: time - 3,
  to: time + 2,
  at: null,
  pieces: [],
  ...change,
});
const early = clip(20);
const late = clip(60);
const tree = clip(40, { kind: 'tree', rule: 'S-TREE', points: 140 });
const CLIPS = [tree, early, late];

const ui = { openReplay: vi.fn(), drawReplay: vi.fn<(state: ReplayState) => void>() };
const view = { push: vi.fn() };
const send = vi.fn<(message: ToWorker) => void>();
let room: ReplayRoom;
let nowMs = 0;

beforeEach(() => {
  vi.clearAllMocks();
  nowMs = 0;
  room = new ReplayRoom(ui as unknown as GameUi, view as unknown as GameView, send);
});

const open = (clips: readonly Clip[], modeId = 'solo-match'): void =>
  room.open({ type: 'review', clips, start: 0, end: 100 }, 'blue', getMode(modeId));
const draw = (seconds = 0): ReplayState => {
  for (let ms = 0; ms <= seconds * 1000; ms += 20) room.draw((nowMs += 20));
  return ui.drawReplay.mock.lastCall![0];
};
const answer = (): void =>
  room.receive({ type: 'scene', time: 0, scene: {} as never, status: {} as never });
const press = (code: string, isRepeat = false): boolean => room.press(code, isRepeat);

test('begins with the last mistake and stops at the step in which it counted', () => {
  open(CLIPS);
  expect(draw()).toMatchObject({ clip: late, isPlaying: true });
  expect(draw(3)).toMatchObject({ clip: late, isPlaying: false, time: 60 });
});

test('without a mistake it begins with what counted most, without anything with the last seconds', () => {
  open([tree, clip(50, { team: 'red' })]);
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

test('a picture that arrives after closing does not cover the match', () => {
  open(CLIPS);
  draw();
  room.close();
  answer();
  expect(view.push).not.toHaveBeenCalled();
});

test('the arrows walk through the list, round and round', () => {
  open(CLIPS);
  press(REPLAY_KEYS.next);
  expect(draw().clip).toBe(tree);
  press(REPLAY_KEYS.previous);
  expect(draw().clip).toBe(late);
  press(REPLAY_KEYS.previous);
  expect(draw().clip).toBe(early);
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

test('the speed stays for the next replay', () => {
  open(CLIPS);
  press('Digit8');
  room.close();
  open(CLIPS);
  expect(draw().speed).toBe(0.125);
});
