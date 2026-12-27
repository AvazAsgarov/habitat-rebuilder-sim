import { beforeEach, describe, expect, test, vi } from 'vitest';
import { JUDGE_KEYS, RULE_KEYS } from '../control';
import type { Clip } from '../modes/clips';
import { END_RULES, judgedOptions, PLAY_RULES, type Violation } from '../modes/judging';
import type { Mark } from '../progress';
import type { GameView } from '../render/types';
import type { WorldSetup } from '../sim/types';
import type { PlayPenaltyId } from '../spec/rules';
import type { GameUi, JudgedResult, JudgeState } from '../ui/types';
import { JudgeRoom } from './judge-room';
import type { Logbook } from './logbook';
import type { ToWorker } from './protocol';

const END = 182;
const hit: Violation = { rule: 'P-HIT', team: 'red', time: 20, until: 20 };
const cross: Violation = { rule: 'P-CROSS', team: 'blue', time: 40, until: 42 };
const wall: Violation = { rule: 'P-WALL', team: 'blue', time: END, until: END };
const LOG = [hit, cross, wall];
const FIELD: WorldSetup = { pieces: [], robots: [] };
const fieldOf = (number: number) =>
  ({
    type: 'ready',
    ...{ setup: FIELD, first: {} as never },
    options: structuredClone(judgedOptions(number)),
  }) as const;

const clipOf = ({ rule, team, time }: Violation): Clip => ({
  ...{ kind: 'penalty', team, rule, points: -50, count: 1 },
  ...{ time, first: time, from: time - 3, to: time + 2, at: [0, 0, 0], pieces: [] },
});

const ui = {
  openJudge: vi.fn(),
  drawJudge: vi.fn<(state: JudgeState) => void>(),
  showJudged: vi.fn<(result: JudgedResult) => void>(),
};
const view = {
  show: vi.fn(),
  lookAt: vi.fn(),
  lookOver: vi.fn(),
  walk: vi.fn(),
  mark: vi.fn(),
  letGo: vi.fn(() => false),
};
const send = vi.fn<(message: ToWorker) => void>();
const sound = { show: vi.fn(), pause: vi.fn() };
let marks: Record<number, Mark>;
const logbook = {
  get judged() {
    return marks;
  },
  judge: (number: number, mark: Mark) => ((marks[number] = mark), true),
};
let room: JudgeRoom;
let nowMs = 0;

beforeEach(() => {
  vi.clearAllMocks();
  nowMs = 0;
  marks = {};
  room = new JudgeRoom(
    ui as unknown as GameUi,
    () => view as unknown as GameView,
    send,
    sound,
    logbook as unknown as Logbook,
  );
  room.prepare(3);
  room.meet(fieldOf(3));
  room.open();
});

/** The worker has played the match up to here. */
const play = (known = Infinity, end: number | null = END, log = LOG): void =>
  room.learn({ type: 'truth', log, free: [], known, end });
/** It answers whatever was asked for last. */
function answer(): void {
  const asked = send.mock.lastCall?.[0];
  send.mockClear();
  if (asked?.type === 'review') {
    room.review({ type: 'review', clips: LOG.map(clipOf), moments: [], start: 0, end: END });
  }
  if (asked?.type === 'look') {
    room.receive({ type: 'scene', time: asked.time, scene: {} as never, status: {} as never });
  }
}
/** Lets time pass, with an answer from the worker for every picture. */
function draw(seconds = 0.02): JudgeState {
  for (let ms = 0; ms < seconds * 1000; ms += 20) {
    room.draw((nowMs += 20));
    answer();
  }
  return ui.drawJudge.mock.lastCall![0];
}
const press = (code: string, isRepeat = false): boolean => room.press(code, isRepeat);
const call = (team: 'blue' | 'red', rule: PlayPenaltyId): JudgeState => {
  press(JUDGE_KEYS[team]);
  press(RULE_KEYS[PLAY_RULES.indexOf(rule)]!);
  return draw();
};

test('the match waits until the computer is far enough ahead', () => {
  expect(draw(1)).toMatchObject({ stage: 'watch', time: 0, isWaiting: true });
  play(4, null);
  expect(draw(1)).toMatchObject({ time: 0, isWaiting: true });
  play(10, null);
  expect(draw(2).time).toBeCloseTo(2, 1);
  // It never runs past what is known, and then it waits again, for longer.
  expect(draw(20)).toMatchObject({ time: 9, isWaiting: true });
  play(16, null);
  expect(draw(1)).toMatchObject({ time: 9, isWaiting: true });
  play(22, null);
  expect(draw(1).time).toBeCloseTo(10, 1);
});

describe('a match that was played ahead', () => {
  beforeEach(() => send.mockClear());

  test('starts at once, and the same one is not played again', () => {
    play();
    room.close();
    room.prepare(3);
    expect(send).not.toHaveBeenCalled();
    room.open();
    expect(draw(1)).toMatchObject({ stage: 'watch', isWaiting: false });
  });

  test('makes room for another one, and stops when nobody wants it', () => {
    room.prepare(4);
    expect(send.mock.lastCall![0]).toEqual({ type: 'start', options: judgedOptions(4) });
    expect(room.field).toBeNull();
    room.prepare(null);
    expect(send.mock.lastCall![0]).toEqual({ type: 'stop' });
    send.mockClear();
    room.prepare(null);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('faster', () => {
  const isFaster = (): boolean => draw().isFaster;
  /** Seconds of the match that go by in one second. */
  const speed = (): number => {
    const { time } = draw();
    return draw(1).time - time;
  };

  test('goes on with one tap and off with the next, also when the key is held for long', () => {
    play();
    press(JUDGE_KEYS.faster);
    for (let n = 0; n < 5; n++) expect(press(JUDGE_KEYS.faster, true)).toBe(true);
    room.release(JUDGE_KEYS.faster);
    expect(isFaster()).toBe(true);
    expect(speed()).toBeCloseTo(4, 0);
    press(JUDGE_KEYS.faster);
    expect(isFaster()).toBe(false);
    expect(speed()).toBeCloseTo(1, 0);
  });

  test('stays on through a stop, a call and its scene, and through a break', () => {
    play();
    draw(20.5);
    room.toggleFaster();
    press(JUDGE_KEYS.whistle);
    // Here the same key means Red. It is no tap on "Faster".
    expect(call('red', 'P-HIT')).toMatchObject({ stage: 'ruled', isFaster: true });
    // Neither a scene nor a stop runs faster.
    const { time, shown } = draw(0.1);
    expect(draw(0.5)).toMatchObject({ time });
    expect(draw().shown - shown).toBeLessThan(0.7);
    press(JUDGE_KEYS.whistle);
    expect(speed()).toBeCloseTo(4, 0);
    room.setPaused(true);
    press(JUDGE_KEYS.faster);
    room.toggleFaster();
    room.setPaused(false);
    expect(speed()).toBeCloseTo(4, 0);
  });

  test('is over with the match, and the next one begins as usual', () => {
    play();
    press(JUDGE_KEYS.faster);
    expect(draw(END / 4 + 1)).toMatchObject({ stage: 'end-picture', isFaster: false });
    room.toggleFaster();
    expect(isFaster()).toBe(false);
    room.open();
    press(JUDGE_KEYS.faster);
    room.open();
    expect(isFaster()).toBe(false);
  });
});

test('faster never stops a match that the computer plays three times as fast as it is', () => {
  press(JUDGE_KEYS.faster);
  play(8, null);
  const states: JudgeState[] = [];
  for (let known = 8; known < 170; known += 0.3) {
    play(known, null);
    states.push(draw(0.1));
  }
  expect(states.some(({ isWaiting }) => isWaiting)).toBe(false);
  // It goes as fast as the computer lets it.
  expect(states.at(-1)!.time).toBeGreaterThan(150);
});

test('a right call shows the scene, and then the match goes on where it was', () => {
  play();
  draw(21);
  press(JUDGE_KEYS.whistle);
  const { time } = draw(1);
  expect(call('red', 'P-HIT')).toMatchObject({
    stage: 'ruled',
    ruling: { kind: 'right', violation: hit, doBothPay: false },
  });
  draw(0.1);
  expect(view.lookAt).toHaveBeenCalledOnce();
  draw(3);
  expect(view.mark.mock.lastCall![0]).toMatchObject({ rule: 'P-HIT', team: 'red' });
  press(JUDGE_KEYS.whistle);
  expect(draw()).toMatchObject({ stage: 'watch', ruling: null });
  expect(draw().time).toBeCloseTo(time, 1);
  expect(view.lookOver.mock.lastCall).toEqual(['field']);
});

test('a hit by both robots is told as one, also when it was missed', () => {
  play(Infinity, END, [...LOG, { ...hit, team: 'blue' }]);
  draw(21);
  press(JUDGE_KEYS.whistle);
  expect(call('red', 'P-HIT').ruling).toMatchObject({ kind: 'right', doBothPay: true });
  room.open();
  draw(24);
  press(JUDGE_KEYS.again);
  expect(draw().ruling).toMatchObject({ kind: 'missed', doBothPay: true });
});

test('after a wrong call the match stays, says no more than that, and takes another one', () => {
  play();
  draw(21);
  press(JUDGE_KEYS.whistle);
  expect(call('blue', 'P-HIT')).toMatchObject({
    stage: 'call',
    ruling: { kind: 'wrong-team', violation: null },
    ...{ team: null, rule: null },
  });
  expect(call('red', 'P-HIT')).toMatchObject({ stage: 'ruled', ruling: { kind: 'right' } });
});

test('rule and team can come in any order', () => {
  play();
  draw(21);
  press(JUDGE_KEYS.whistle);
  press(RULE_KEYS[PLAY_RULES.indexOf('P-HIT')]!);
  expect(draw()).toMatchObject({ stage: 'call', rule: 'P-HIT' });
  press(JUDGE_KEYS.red);
  expect(draw().ruling?.kind).toBe('right');
});

test('what was missed can be watched while the match waits', () => {
  play();
  draw(24);
  press(JUDGE_KEYS.again);
  expect(draw()).toMatchObject({ stage: 'ruled', ruling: { kind: 'missed', violation: hit } });
  // The clock belongs to the picture, and the scene begins before the hit.
  expect(draw().shown).toBeLessThan(hit.time);
  press(JUDGE_KEYS.whistle);
  expect(draw().time).toBeCloseTo(24, 0);
  expect(draw().shown).toBeCloseTo(24, 0);
});

describe('when time is up', () => {
  const finish = (log = LOG): JudgeState => {
    play(Infinity, END, log);
    press(JUDGE_KEYS.faster);
    return draw(END / 4 + 1);
  };

  test('one side after the other is judged from the still picture', () => {
    expect(finish()).toMatchObject({ stage: 'end-picture', time: END, picture: { team: 'blue' } });
    press(RULE_KEYS[END_RULES.indexOf('P-WALL')]!);
    expect([...draw().picture!.marked]).toEqual(['P-WALL']);
    press(JUDGE_KEYS.whistle);
    expect(draw().picture!.answers).toMatchObject([
      { kind: 'fine' },
      { kind: 'fine' },
      { kind: 'right', violation: wall },
      { kind: 'fine' },
    ]);
    press(JUDGE_KEYS.done);
    expect(draw().picture).toMatchObject({ team: 'red', answers: null });
    press(JUDGE_KEYS.done);
    press(JUDGE_KEYS.done);
    expect(draw().stage).toBe('over');
  });

  test('the light of a scene does not stay in the picture of the other side', () => {
    finish();
    press(JUDGE_KEYS.done);
    draw(4);
    expect(view.mark).toHaveBeenLastCalledWith(expect.objectContaining({ rule: wall.rule }));
    press(JUDGE_KEYS.done);
    expect(draw()).toMatchObject({ stage: 'end-picture', time: END, ruling: null });
    expect(view.mark).toHaveBeenLastCalledWith(null);
  });

  test('what only we count costs nobody anything, and its scene is shown', () => {
    const held: Violation = {
      ...{ rule: 'P-HELD', team: 'blue', time: END, until: END },
      ...{ isOpen: true, isOurs: true },
    };
    finish([held]);
    send.mockClear();
    press(JUDGE_KEYS.done);
    expect(send).toHaveBeenCalledWith({ type: 'review' });
    expect(draw()).toMatchObject({ ruling: { kind: 'open', violation: held } });
    for (let i = 0; i < 3; i++) press(JUDGE_KEYS.done);
    expect(marks).toEqual({ 3: { right: 0, wrong: 0, missed: 0 } });
  });

  test('of what nobody has decided there is no scene', () => {
    const { rule, team, time, until } = wall;
    finish([{ rule, team, time, until, isOpen: true }]);
    send.mockClear();
    press(JUDGE_KEYS.done);
    press(RULE_KEYS[END_RULES.indexOf('P-WALL')]!);
    expect(send).not.toHaveBeenCalledWith({ type: 'review' });
    expect(draw().ruling).toBeNull();
  });

  test('the mark is kept under the number of the match, and the next one is offered', () => {
    finish();
    for (let i = 0; i < 4; i++) press(JUDGE_KEYS.done);
    expect(marks).toEqual({ 3: { right: 0, wrong: 0, missed: 3 } });
    expect(ui.showJudged.mock.lastCall![0]).toMatchObject({
      ...{ best: null, next: 1, saved: true },
      violations: LOG,
    });
  });

  test('every scene can be watched from the result, and it leads back there', () => {
    finish();
    for (let i = 0; i < 4; i++) press(JUDGE_KEYS.done);
    room.watch(cross);
    expect(draw()).toMatchObject({ stage: 'ruled', ruling: { kind: 'missed', violation: cross } });
    press(JUDGE_KEYS.whistle);
    expect(draw().stage).toBe('over');
  });

  test('the scene of a right call says so again', () => {
    play();
    draw(21);
    press(JUDGE_KEYS.whistle);
    call('red', 'P-HIT');
    press(JUDGE_KEYS.whistle);
    room.watch(hit);
    expect(draw()).toMatchObject({ stage: 'ruled', ruling: { kind: 'right', violation: hit } });
  });
});

test('the robots can be heard only while they move', () => {
  play();
  const isHeard = (): boolean => !sound.pause.mock.lastCall![0];
  draw(21);
  expect(isHeard()).toBe(true);
  expect(sound.show.mock.lastCall!.slice(2)).toEqual([expect.closeTo(21, 1), 1]);
  press(JUDGE_KEYS.whistle);
  draw();
  expect(isHeard()).toBe(false);
  call('red', 'P-HIT');
  draw(1);
  expect(isHeard()).toBe(true);
  draw(20);
  expect(isHeard()).toBe(false);
  press(JUDGE_KEYS.whistle);
  draw();
  expect(isHeard()).toBe(true);
  room.setPaused(true);
  draw();
  expect(isHeard()).toBe(false);
});

test('in a pause time stands still and no key does anything', () => {
  play();
  draw(5);
  room.setPaused(true);
  const { time } = draw(2);
  expect(press(JUDGE_KEYS.whistle)).toBe(false);
  expect(draw()).toMatchObject({ stage: 'watch', time, isPaused: true });
  room.togglePause();
  expect(draw(1).time).toBeGreaterThan(time);
});

test('a new match knows nothing of the last one', () => {
  play();
  draw(21);
  press(JUDGE_KEYS.whistle);
  call('red', 'P-HIT');
  room.prepare(4);
  // This was still on its way.
  play();
  room.meet(fieldOf(3));
  expect(room.field).toBeNull();
  room.meet(fieldOf(4));
  room.open();
  expect(draw()).toMatchObject({
    ...{ stage: 'watch', time: 0, isWaiting: true, ruling: null, calls: [] },
  });
});
