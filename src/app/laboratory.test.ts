import { beforeEach, expect, test, vi } from 'vitest';
import { BUILDING_PLANS } from '../control/bot';
import type { LabChoice, LabView, PlanRun } from '../modes/lab';
import type { FromLabWorker, ToLabWorker } from './lab-worker';
import { Laboratory } from './laboratory';

/** Workers that do nothing until the test tells them what to say. */
class FakeWorker {
  onmessage: ((event: { data: FromLabWorker }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  readonly asked: ToLabWorker[] = [];
  private finished = 0;
  isGone = false;
  constructor() {
    workers.push(this);
  }
  postMessage(message: ToLabWorker): void {
    this.asked.push(message);
  }
  terminate(): void {
    this.isGone = true;
  }
  say(data: FromLabWorker): void {
    this.onmessage?.({ data });
  }
  /** The matches that it still plays. */
  get jobs() {
    return this.asked.filter((message) => message.type === 'play').slice(this.finished);
  }
  /** Its oldest match is over after so many milliseconds. */
  finish(ms = 0, total = 0): void {
    clock += ms;
    const { plan, seed } = this.jobs[0]!;
    this.finished += 1;
    const result = { score: { total } };
    const run = { plan, seed, seconds: [], result } as unknown as PlanRun;
    this.say({ type: 'done', run });
  }
}

let workers: FakeWorker[];
let clock: number;
let view: LabView;
const audience = { show: (next: LabView) => (view = next), open: vi.fn(), see: vi.fn() };
const CHOICE: LabChoice = { robotId: 'tree-lifter', pace: 'full', treeValue: 140 };
const second = { total: 5, trees: 0, unfinished: 0, penalties: 0 };

const laboratory = (cores: number): Laboratory =>
  new Laboratory(audience, {
    makeWorker: () => new FakeWorker() as unknown as Worker,
    now: () => clock,
    cores,
  });
const busy = (): FakeWorker[] => workers.filter(({ isGone }) => !isGone);
const jobs = (): string[] => workers.flatMap(({ asked }) => asked).map(nameOf);
const nameOf = (message: ToLabWorker): string =>
  message.type === 'play' ? `${message.plan} ${message.seed}` : message.type;
const fieldsOf = (matches: LabView['matches']): number[] =>
  [...new Set(matches.map(({ seed }) => seed))].sort((a, b) => a - b);

beforeEach(() => {
  workers = [];
  clock = 0;
  vi.clearAllMocks();
});

test('leaves cores free for the page, and even the smallest computer has one worker', () => {
  for (const [cores, count] of [
    [1, 1],
    [2, 1],
    [4, 2],
    [8, 6],
    [32, 9],
  ] as const) {
    workers = [];
    const lab = laboratory(cores);
    lab.choose(CHOICE);
    expect(workers).toHaveLength(0);
    lab.compare();
    expect(workers, `${cores} cores`).toHaveLength(count);
  }
});

test('every field is played with all plans before the next one begins', () => {
  const lab = laboratory(6);
  lab.choose(CHOICE);
  lab.compare();
  expect(jobs()).toEqual([...BUILDING_PLANS.map((plan) => `${plan} 1`), `${BUILDING_PLANS[0]} 2`]);
  workers[0]!.finish(1000);
  expect(jobs()).toContain(`${BUILDING_PLANS[1]} 2`);
  expect(view.isRunning).toBe(true);
  expect(view.matches.filter(({ run }) => run)).toHaveLength(1);
});

test('on a small computer the three plans still grow side by side', () => {
  const lab = laboratory(3);
  lab.choose(CHOICE);
  lab.compare();
  const [worker] = workers as [FakeWorker];
  expect(worker.jobs.map(nameOf)).toEqual(BUILDING_PLANS.map((plan) => `${plan} 1`));
  for (const plan of BUILDING_PLANS) worker.say({ type: 'second', plan, seed: 1, second });
  worker.say({ type: 'second', plan: BUILDING_PLANS[1], seed: 1, second });
  expect(view.matches.map(({ seconds }) => seconds)).toEqual([
    [second],
    [second, second],
    [second],
  ]);
  // There is no time for a second field, but the worker has to finish the first one.
  worker.finish(100_000);
  expect(worker).toMatchObject({ isGone: false });
  expect(worker.jobs).toHaveLength(2);
  worker.finish();
  worker.finish();
  expect(view).toMatchObject({ isRunning: false, watchable: [...BUILDING_PLANS] });
});

test('a fast computer plays eight fields, a slow one as many as there is time for', () => {
  for (const [ms, fields] of [
    [2_000, 8],
    [20_000, 5],
    [90_000, 1],
  ] as const) {
    workers = [];
    clock = 0;
    const lab = laboratory(5);
    lab.choose(CHOICE);
    lab.compare();
    while (view.isRunning) {
      clock += ms;
      for (const worker of busy().filter(({ jobs }) => jobs.length > 0)) worker.finish();
    }
    expect(fieldsOf(view.matches), `${ms} ms`).toHaveLength(fields);
    expect(view.matches).toHaveLength(3 * fields);
  }
});

test('a stop ends every worker at once, and only whole matches count from then on', () => {
  const lab = laboratory(8);
  lab.choose(CHOICE);
  lab.compare();
  workers[0]!.finish(1000);
  workers[1]!.say({ type: 'second', plan: BUILDING_PLANS[1], seed: 1, second });
  lab.stop();
  expect(busy()).toEqual([]);
  expect(view).toMatchObject({ isRunning: false, watchable: [] });
  const over = (): number => view.matches.filter(({ run }) => run).length;
  expect(over()).toBe(1);
  // The chart keeps what it had, until somebody asks for something new.
  expect(view.matches).toContainEqual(
    expect.objectContaining({ plan: BUILDING_PLANS[1], seed: 1, seconds: [second], run: null }),
  );
  // What was on its way arrives too late.
  workers[1]!.finish();
  expect(over()).toBe(1);
  lab.compare();
  expect(view.matches.flatMap(({ seconds }) => seconds)).toEqual([]);
});

test('more matches go on where the last ones ended', () => {
  const lab = laboratory(3);
  lab.choose(CHOICE);
  lab.compare();
  workers[0]!.finish(1000);
  lab.stop();
  lab.compare();
  expect(workers[1]!.jobs.map(nameOf)).toEqual([
    `${BUILDING_PLANS[1]} 1`,
    `${BUILDING_PLANS[2]} 1`,
    `${BUILDING_PLANS[0]} 2`,
  ]);
});

test('another robot ends the comparison, and what was played comes back with the first one', () => {
  const lab = laboratory(3);
  lab.choose(CHOICE);
  lab.compare();
  workers[0]!.finish(1000);
  lab.choose({ ...CHOICE, robotId: 'roller-tube' });
  expect(busy()).toEqual([]);
  expect(view.matches).toEqual([]);
  lab.choose({ ...CHOICE });
  expect(view.matches).toHaveLength(1);
  expect(view.isRunning).toBe(false);
});

test('the same choice once more does not disturb a comparison', () => {
  const lab = laboratory(3);
  lab.choose(CHOICE);
  lab.compare();
  lab.choose({ ...CHOICE });
  expect(view.isRunning).toBe(true);
  expect(busy()).toHaveLength(1);
});

test('the match in the middle is played again when another one was kept', () => {
  const lab = laboratory(5);
  lab.choose(CHOICE);
  lab.compare();
  const [first, next, last] = workers as [FakeWorker, FakeWorker, FakeWorker];
  // Two fields. With the first plan the second match has fewer points, with the others the first.
  first.finish(45_000, 300);
  next.finish(0, 100);
  last.finish(0, 100);
  const rest = busy().filter(({ jobs }) => jobs.length > 0);
  expect(rest.flatMap(({ jobs }) => jobs.map(nameOf))).toEqual(
    BUILDING_PLANS.map((plan) => `${plan} 2`),
  );
  clock += 60_000;
  rest.forEach((worker, i) => worker.finish(0, i === 0 ? 200 : 400));
  expect(view.isRunning).toBe(false);
  expect(view).toMatchObject({
    watchable: [BUILDING_PLANS[1], BUILDING_PLANS[2]],
    coming: [BUILDING_PLANS[0]],
  });
  expect(first.asked.at(-1)).toEqual({
    ...{ type: 'play', choice: CHOICE, plan: BUILDING_PLANS[0], seed: 2, keep: true },
  });

  // Until it is there nobody can watch it, and it is no new match.
  const { length } = first.asked;
  lab.watch(BUILDING_PLANS[0], 90);
  expect(first.asked).toHaveLength(length);
  first.say({ type: 'second', plan: BUILDING_PLANS[0], seed: 2, second });
  first.finish(0, 200);
  expect(view).toMatchObject({
    watchable: expect.arrayContaining([...BUILDING_PLANS]),
    coming: [],
  });
  expect(view.matches).toHaveLength(6);
  lab.watch(BUILDING_PLANS[0], 90);
  expect(first.asked.at(-1)).toEqual({ type: 'review', plan: BUILDING_PLANS[0], from: 90 });
});

test('whoever leaves does not wait for it', () => {
  const lab = laboratory(3);
  lab.choose(CHOICE);
  lab.compare();
  const [worker] = workers as [FakeWorker];
  for (const total of [300, 300, 300]) worker.finish(10_000, total);
  clock += 100_000;
  for (const total of [200, 200, 200]) worker.finish(0, total);
  expect(view).toMatchObject({ isRunning: false, watchable: [], coming: [...BUILDING_PLANS] });
  // This worker has all three. As long as it plays one of them, it is too busy for a replay.
  worker.finish(0, 200);
  expect(view).toMatchObject({ watchable: [], coming: [...BUILDING_PLANS] });
  const { length } = worker.asked;
  lab.watch(BUILDING_PLANS[0], 90);
  expect(worker.asked).toHaveLength(length);
  lab.stop();
  expect(busy()).toEqual([]);
  expect(view).toMatchObject({ watchable: [], coming: [] });
  worker.finish(0, 200);
  expect(view.matches).toHaveLength(6);
});

test('when that fails, the result stays, and only nothing can be watched', () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  const lab = laboratory(3);
  lab.choose(CHOICE);
  lab.compare();
  const [worker] = workers as [FakeWorker];
  for (const total of [300, 300, 300]) worker.finish(10_000, total);
  clock += 100_000;
  for (const total of [200, 200, 200]) worker.finish(0, total);
  worker.say({ type: 'error', message: 'out of memory' });
  expect(view).toMatchObject({ hasFailed: false, watchable: [], coming: [] });
  expect(view.matches.filter(({ run }) => run)).toHaveLength(6);
  expect(busy()).toEqual([]);
  quiet.mockRestore();
});

test('one match with each plan stays to be watched', () => {
  const lab = laboratory(5);
  lab.choose(CHOICE);
  lab.compare();
  clock += 100_000;
  const [first, , last] = workers as [FakeWorker, FakeWorker, FakeWorker];
  workers.forEach((worker) => worker.finish());
  expect(view.isRunning).toBe(false);
  expect(view.watchable).toEqual([...BUILDING_PLANS]);
  expect(busy()).toHaveLength(3);

  lab.watch(BUILDING_PLANS[2], 90);
  expect(last.asked.at(-1)).toEqual({ type: 'review', plan: BUILDING_PLANS[2], from: 90 });
  last.say({
    ...{ type: 'review', clips: [], moments: [], start: 0, end: 181, from: 90 },
    ...{ setup: {} as never, first: {} as never },
  });
  expect(audience.open.mock.lastCall![0]).toMatchObject({ choice: CHOICE, from: 90, end: 181 });
  lab.look(91);
  expect(last.asked.at(-1)).toEqual({ type: 'look', time: 91 });
  expect(first.asked).toHaveLength(1);

  // Whoever leaves the page or starts a match of their own needs the memory.
  const { matches } = view;
  lab.stop();
  expect(busy()).toEqual([]);
  expect(view).toEqual({
    choice: CHOICE,
    matches,
    isRunning: false,
    hasFailed: false,
    watchable: [],
    coming: [],
  });
  lab.watch(BUILDING_PLANS[2], 90);
  lab.look(92);
  expect(last.asked.at(-1)).toEqual({ type: 'look', time: 91 });
});

test('what was stopped stays in the picture when the page is left as well', () => {
  const lab = laboratory(3);
  lab.choose(CHOICE);
  lab.compare();
  lab.stop();
  const { matches } = view;
  expect(matches).not.toEqual([]);
  lab.stop();
  expect(view.matches).toEqual(matches);
});

test('when the physics fails, the page says so and can try again', () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  const lab = laboratory(3);
  lab.choose(CHOICE);
  lab.compare();
  workers[0]!.say({ type: 'error', message: 'out of memory' });
  expect(view).toMatchObject({ isRunning: false, hasFailed: true });
  expect(busy()).toEqual([]);
  lab.compare();
  expect(view).toMatchObject({ isRunning: true, hasFailed: false });
  quiet.mockRestore();
});
