/** The worker with real matches, but without a page: every message goes in and out by hand. */
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { Action } from '../control/types';
import type { SessionOptions } from '../modes/types';
import type { FromWorker, Hands, ToWorker } from './protocol';

// In Node the physics finds its own file.
vi.mock('jolt-physics/jolt-physics.wasm.wasm?url', () => ({ default: undefined }));

const page = {
  answers: [] as FromWorker[],
  postMessage: (message: FromWorker): void => void page.answers.push(message),
  onmessage: (_event: { data: ToWorker }): void => {},
};
let clock = 0;
/** What the clock gains whenever somebody looks at it: a computer that is busy. */
let busy = 0;

const send = (data: ToWorker): void => page.onmessage({ data });
const taken = (): FromWorker[] => page.answers.splice(0);
const types = (): string[] => taken().map(({ type }) => type);

/** One picture later the page asks again. */
function ask(ms = 1000 / 60): FromWorker {
  clock += ms;
  send({ type: 'input', hands: [{ held: [], pressed: [] }] });
  const answers = taken();
  expect(answers).toHaveLength(1);
  return answers[0]!;
}
function update(ms?: number) {
  const answer = ask(ms);
  if (answer.type !== 'update') throw new Error(`The answer was ${answer.type}`);
  return answer;
}
const loaded = (): Promise<void> =>
  vi.waitFor(() => expect(page.answers.length).toBeGreaterThan(0), { timeout: 20_000 });
/** Long enough for a start that should not say anything any more. */
const later = (): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, 300));

const options = (change: Partial<SessionOptions> = {}): SessionOptions => ({
  modeId: 'free-practice',
  robotId: 'class-bot-plus',
  level: 'easy',
  treeValue: 140,
  team: 'blue',
  seed: 1,
  ...change,
});
async function start(change?: Partial<SessionOptions>): Promise<void> {
  send({ type: 'start', options: options(change) });
  await loaded();
  expect(types()).toEqual(['ready']);
}

beforeAll(async () => {
  vi.stubGlobal('self', page);
  vi.spyOn(performance, 'now').mockImplementation(() => (clock += busy));
  await import('./worker');
});
beforeEach(() => {
  busy = 0;
  send({ type: 'pause', paused: false });
  send({ type: 'stop' });
  taken();
});

test('without a match every input is answered with idle', async () => {
  expect(ask().type).toBe('idle');
  await start();
  expect(ask().type).toBe('update');
  send({ type: 'stop' });
  expect(ask().type).toBe('idle');
});

test('a match shows how it stands, and its clock waits for the first input', async () => {
  send({ type: 'start', options: options({ modeId: 'solo-match' }) });
  await loaded();
  const [ready] = taken();
  if (ready?.type !== 'ready') throw new Error('The match is not ready');
  expect(ready.first.scene.robots).toHaveLength(ready.setup.robots.length);
  const { status } = update(5000).update;
  expect(status).toEqual(ready.first.status);
});

test('the match runs as fast as the clock, and a pause does not count', async () => {
  await start();
  for (let picture = 0; picture <= 60; picture++) update();
  send({ type: 'pause', paused: true });
  expect(ask(5000).type).toBe('idle');
  send({ type: 'pause', paused: false });
  const { update: after, isSlow } = update(5000);
  expect(after.status.elapsed).toBeCloseTo(1, 1);
  expect(isSlow).toBe(false);
});

test('of two quick starts only the last one is played', async () => {
  send({ type: 'start', options: options({ seed: 1 }) });
  send({ type: 'start', options: options({ seed: 2 }) });
  await loaded();
  await later();
  expect(taken()).toMatchObject([{ type: 'ready', options: { seed: 2 } }]);
});

test('a start that is cancelled says nothing', async () => {
  send({ type: 'start', options: options() });
  send({ type: 'stop' });
  await later();
  expect(taken()).toEqual([]);
  expect(ask().type).toBe('idle');
});

test('a start that fails is reported, and the next one works', async () => {
  send({ type: 'start', options: options({ robotId: 'gone' }) });
  await loaded();
  expect(taken()).toMatchObject([{ type: 'error', message: expect.stringContaining('gone') }]);
  expect(ask().type).toBe('idle');
  await start();
});

test('a start that fails late does not stop the one after it', async () => {
  send({ type: 'start', options: options({ robotId: 'gone' }) });
  send({ type: 'start', options: options({ seed: 7 }) });
  await loaded();
  await later();
  expect(taken()).toMatchObject([{ type: 'ready', options: { seed: 7 } }]);
  expect(ask().type).toBe('update');
});

test('a pause while the match is loading holds', async () => {
  send({ type: 'start', options: options() });
  send({ type: 'pause', paused: true });
  await loaded();
  expect(types()).toEqual(['ready']);
  expect(ask().type).toBe('idle');
  send({ type: 'pause', paused: false });
  expect(ask().type).toBe('update');
});

test('a match that is ended gives its result once', async () => {
  await start({
    modeId: 'bot-match',
    opponent: { robotId: 'class-bot-plus', skill: 'rookie' },
  });
  for (let picture = 0; picture < 4 * 60; picture++) update();
  send({ type: 'finish' });
  const results = [];
  for (let picture = 0; picture < 4 * 60 && results.length === 0; picture++) {
    const { result } = update().update;
    if (result) results.push(result);
  }
  expect(results).toMatchObject([{ modeId: 'bot-match', opponent: { skill: 'rookie' } }]);
  expect(ask().type).toBe('idle');
});

/** The one answer to a message that is no input. */
function answer(message: ToWorker): FromWorker {
  send(message);
  const answers = taken();
  expect(answers).toHaveLength(1);
  return answers[0]!;
}
const play = (seconds: number): void => {
  for (let picture = 0; picture <= seconds * 60; picture++) update();
};

test('going back is answered at once, also during a pause', async () => {
  await start();
  play(8);
  send({ type: 'pause', paused: true });
  const back = answer({ type: 'rewind' });
  if (back.type !== 'update') throw new Error(`The answer was ${back.type}`);
  expect(back.update.status).toMatchObject({ phase: 'countdown', elapsed: 3, rewinds: 1 });
  expect(back.update.scene).toEqual(shownAt(3).scene);
  expect(ask().type).toBe('idle');
  send({ type: 'pause', paused: false });
  play(2);
  expect(update().update.status.elapsed).toBeCloseTo(4, 1);
});

test('the time that going back takes is not caught up', async () => {
  await start();
  play(8);
  // The page and the physics were busy with it for a while.
  clock += 90;
  answer({ type: 'rewind' });
  const { status } = update(90).update;
  expect(status).toMatchObject({ phase: 'countdown', countdown: 1, elapsed: 3 });
});

test('two people drive two robots, and whoever holds the key gets a rescue', async () => {
  await start({
    modeId: 'friend-match',
    opponent: { robotId: 'tree-lifter', level: 'easy', pace: 'calm' },
  });
  const drive = (seconds: number, right: Hands = { held: [], pressed: [] }) => {
    let last!: FromWorker;
    for (let picture = 0; picture <= seconds * 60; picture++) {
      clock += 1000 / 60;
      last = answer({
        type: 'input',
        hands: [{ held: ['forward'], pressed: [] }, right],
      });
    }
    if (last.type !== 'update') throw new Error(`The answer was ${last.type}`);
    return last.update.status;
  };
  const { robot, friend } = drive(4);
  expect(robot.speed).toBeGreaterThan(0.1);
  expect(friend!.speed).toBeLessThan(0.01);
  const hold: Hands = { held: ['rescue'], pressed: [] };
  const early = drive(0.3, hold);
  expect(early.friend).toMatchObject({ rescueIn: null, isRescueAsked: true });
  const later = drive(0.3, hold);
  expect([later.robot.rescueIn, later.friend!.rescueIn]).toEqual([null, expect.any(Number)]);
});

/** What the worker shows of a moment that is over. */
function shownAt(time: number) {
  const seen = answer({ type: 'look', time });
  if (seen.type !== 'scene') throw new Error(`The answer was ${seen.type}`);
  return seen;
}

test('a match can be watched again, also after its result and until it is left', async () => {
  await start();
  play(4);
  expect(answer({ type: 'review' })).toMatchObject({ type: 'review', start: 0 });
  expect(shownAt(2)).toMatchObject({ time: 2, status: { phase: 'running', elapsed: 2 } });
  send({ type: 'finish' });
  while (!update().update.result);
  expect(ask().type).toBe('idle');
  const review = answer({ type: 'review' });
  if (review.type !== 'review') throw new Error(`The answer was ${review.type}`);
  // The recording runs on while the pieces come to rest.
  expect(review.end).toBeGreaterThan(4);
  expect(shownAt(99)).toMatchObject({ time: review.end, status: { phase: 'settling' } });
  // The result is out: nobody can change it any more.
  expect(answer({ type: 'rewind' })).toMatchObject({ update: { result: null } });
  expect(answer({ type: 'review' })).toEqual(review);
  send({ type: 'stop' });
  for (const type of ['review', 'rewind'] as const) expect(answer({ type }).type).toBe('idle');
  expect(answer({ type: 'look', time: 1 }).type).toBe('idle');
});

/** One look before the steps and one after them: every step costs at least ten milliseconds. */
const BUSY = 40;

test('a computer that is too slow says so, and does not wait for the page', async () => {
  await start();
  busy = BUSY;
  const last = Array.from({ length: 60 }, () => update()).at(-1)!;
  expect(last.isSlow).toBe(true);
  await later();
  expect(update().update.status.elapsed).toBeGreaterThan(last.update.status.elapsed + 0.2);
  send({ type: 'pause', paused: true });
  const before = answer({ type: 'review' });
  await later();
  expect(answer({ type: 'review' })).toEqual(before);
});

test('a match that ends while the page is busy gives its result once', async () => {
  await start({ modeId: 'solo-match' });
  play(4);
  busy = BUSY;
  for (let picture = 0; picture < 30; picture++) {
    answer({ type: 'input', hands: [{ held: ['forward'], pressed: [] }] });
  }
  send({ type: 'finish' });
  // The robot comes to rest without another word from the page.
  expect(update().update.result).toBeNull();
  await later();
  expect(update().update.result).not.toBeNull();
  expect(ask().type).toBe('idle');
});

test('a slow computer plays the same match, only later', async () => {
  const match = (): Promise<void> =>
    start({ modeId: 'bot-match', opponent: { robotId: 'class-bot-plus', skill: 'champion' } });
  await match();
  play(9);
  const quick = shownAt(5);
  await match();
  busy = BUSY;
  const later = () => expect(update().update.status.elapsed).toBeGreaterThan(5);
  await vi.waitFor(later, { timeout: 20_000 });
  expect(shownAt(5)).toEqual(quick);
});

test('a tap counts once, however many steps the worker takes by itself', async () => {
  /** The hand three seconds after these taps. One that counts in every step opens it again. */
  const handAfter = async (pressed: Action[], cost = 0): Promise<Float32Array> => {
    busy = 0;
    await start();
    play(1);
    busy = cost;
    const end = () => (answer({ type: 'review' }) as { end: number }).end;
    answer({ type: 'input', hands: [{ held: [], pressed }] });
    const told = end();
    await later();
    // The slow one has taken many more steps without another message.
    expect(end() > told + 0.05).toBe(cost > 0);
    const elapsed = () => update().update.status.elapsed;
    await vi.waitFor(() => expect(elapsed()).toBeGreaterThan(4), { timeout: 20_000, interval: 0 });
    return shownAt(4).scene.robots[0]!;
  };
  const [open, quick, slow] = [
    await handAfter([]),
    await handAfter(['grip']),
    await handAfter(['grip'], BUSY),
  ];
  const apart = (one: Float32Array): number =>
    Math.max(...one.map((value, i) => Math.abs(value - quick[i]!)));
  expect(apart(open)).toBeGreaterThan(0.01);
  expect(apart(slow)).toBeLessThan(0.001);
});
