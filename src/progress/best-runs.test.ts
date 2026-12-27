import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { version } from '../../package.json';
import { EDITION } from '../replay/edition';
import {
  bestResult,
  bestRun,
  clearBestRuns,
  drillRecord,
  isOutdated,
  isSaved,
  keepBestRun,
  loadBestRuns,
  loadResults,
  mostStars,
  saveResult,
  type BestRun,
  type FinishedMatch,
} from './index';
import type { FinishedDrill } from './best-runs';

/** Takes no more letters than a real one would, all values together. */
class FakeStorage {
  readonly items = new Map<string, string>();
  room = 5_000_000;
  getItem = (key: string): string | null => this.items.get(key) ?? null;
  removeItem = (key: string): void => void this.items.delete(key);
  setItem = (key: string, value: string): void => {
    const others = [...this.items].filter(([name]) => name !== key);
    const used = others.reduce((sum, [, text]) => sum + text.length, 0);
    if (used + value.length > this.room) throw new Error('QuotaExceededError');
    this.items.set(key, value);
  };
}

let storage: FakeStorage;
beforeEach(() => {
  storage = new FakeStorage();
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => vi.unstubAllGlobals());

type Drill = NonNullable<FinishedDrill['drill']>;

const RAMP = { modeId: 'ramp-run', robotId: 'tree-lifter', pace: 'calm' } as const;
const ghost = (length = 100) => ({
  robotId: RAMP.robotId,
  seconds: 10,
  edition: EDITION,
  samples: 'x'.repeat(length),
});
const run = (value: number | null, change: Partial<Drill> = {}, course = {}): FinishedDrill => ({
  ...RAMP,
  level: 'easy',
  drill: { value, stars: 1, ...change },
  ...course,
});
const at = (minute: number): Date => new Date(Date.UTC(2026, 11, 24, 12, minute));

/** Changes the stored best runs behind the back of the game, like an older version would have. */
const editStored = (edit: (runs: Record<string, unknown>[]) => unknown): void => {
  for (const [key, text] of storage.items) {
    const stored = JSON.parse(text) as { data: Record<string, unknown>[] };
    storage.items.set(key, JSON.stringify({ ...stored, data: edit(stored.data) }));
  }
};
/** The stored runs come from an older release, with or without another physics since then. */
const fromVersion = (old: string, edition = EDITION - 1): void =>
  editStored((runs) => runs.map((stored) => ({ ...stored, version: old, edition })));

describe('the best run', () => {
  test('is kept with stars, date, version, steps and track', () => {
    const drill = { stars: 2, steps: [3, 4, 9, 14], track: ghost() } as const;
    keepBestRun(run(10, drill), 'lower', at(5));
    expect(loadBestRuns()).toEqual([
      {
        ...RAMP,
        level: 'easy',
        value: 10,
        better: 'lower',
        mostStars: 2,
        date: at(5).toISOString(),
        version,
        edition: EDITION,
        ...drill,
      },
    ]);
  });

  test('gives way to a better one only', () => {
    keepBestRun(run(10), 'lower');
    keepBestRun(run(11), 'lower');
    expect(bestRun(loadBestRuns(), RAMP)!.value).toBe(10);
    keepBestRun(run(9), 'lower');
    expect(bestRun(loadBestRuns(), RAMP)!.value).toBe(9);

    const precision = { ...RAMP, modeId: 'precision' };
    keepBestRun(run(20, {}, precision), 'higher');
    keepBestRun(run(19, {}, precision), 'higher');
    expect(bestRun(loadBestRuns(), precision)!.value).toBe(20);
    expect(loadBestRuns()).toHaveLength(2);
  });

  test('of two equal ones the first stays', () => {
    keepBestRun(run(10), 'lower', at(1));
    keepBestRun(run(10), 'lower', at(2));
    expect(loadBestRuns()[0]!.date).toBe(at(1).toISOString());
  });

  test('is another one for every drill, robot and speed', () => {
    keepBestRun(run(10), 'lower', at(1));
    for (const other of [{ modeId: 'x' }, { robotId: 'x' }, { pace: 'full' }] as const) {
      expect(bestRun(loadBestRuns(), { ...RAMP, ...other })).toBeNull();
      keepBestRun(run(12, {}, other), 'lower', at(2));
    }
    expect(loadBestRuns().map(({ value }) => value)).toEqual([12, 12, 12, 10]);
  });

  test('is another one for every situation of a drill', () => {
    keepBestRun(run(100, { situation: 'cone' }), 'higher', at(1));
    keepBestRun(run(80, { situation: 'block' }), 'higher', at(2));
    keepBestRun(run(60, { situation: 'cone' }), 'higher', at(3));
    const best = (situation?: string) => bestRun(loadBestRuns(), { ...RAMP, situation })?.value;
    expect([best('cone'), best('block'), best('other'), best()]).toEqual([
      100,
      80,
      undefined,
      undefined,
    ]);
  });

  test('a run that does not count, no room at all and a match change nothing', () => {
    keepBestRun(run(null), 'lower');
    keepBestRun(run(0), 'higher');
    keepBestRun({ ...RAMP, level: 'easy' }, 'lower');
    expect(loadBestRuns()).toEqual([]);
  });

  test('can be deleted', () => {
    keepBestRun(run(10), 'lower');
    clearBestRuns();
    expect(loadBestRuns()).toEqual([]);
  });
});

describe('a best run of another version', () => {
  test('in which the robots drove as today has to be beaten, and keeps its ghost', () => {
    keepBestRun(run(10, { track: ghost() }), 'lower', at(1));
    fromVersion('0.1.0', EDITION);
    expect(isOutdated(loadBestRuns()[0]!)).toBe(false);
    keepBestRun(run(11), 'lower', at(2));
    expect(loadBestRuns()).toMatchObject([{ value: 10, version: '0.1.0', track: ghost() }]);
    keepBestRun(run(9), 'lower', at(3));
    expect(loadBestRuns()).toMatchObject([{ value: 9, version }]);
  });

  test('stays visible and says so', () => {
    keepBestRun(run(10, { stars: 3 }), 'lower');
    expect(isOutdated(loadBestRuns()[0]!)).toBe(false);
    fromVersion('0.1.0');
    const [old] = loadBestRuns();
    expect(old).toMatchObject({ value: 10, stars: 3, version: '0.1.0' });
    expect(isOutdated(old!)).toBe(true);
  });

  test('gives way to the first run that counts, however slow, but its stars stay', () => {
    keepBestRun(run(10, { stars: 3 }), 'lower', at(1));
    fromVersion('0.1.0');
    keepBestRun(run(null), 'lower', at(2));
    expect(loadBestRuns()[0]).toMatchObject({ value: 10, version: '0.1.0' });
    keepBestRun(run(30, { stars: 0 }), 'lower', at(3));
    expect(loadBestRuns()).toMatchObject([{ value: 30, stars: 0, mostStars: 3, version }]);
    expect(mostStars(loadBestRuns(), RAMP.modeId)).toBe(3);
  });
});

test('the most stars of a drill count every robot and every speed', () => {
  expect(mostStars([], RAMP.modeId)).toBe(0);
  keepBestRun(run(10, { stars: 1 }), 'lower');
  keepBestRun(run(9, { stars: 2 }, { robotId: 'roller-tube', pace: 'full' }), 'lower');
  keepBestRun(run(20, { stars: 3 }, { modeId: 'precision' }), 'higher');
  expect(mostStars(loadBestRuns(), RAMP.modeId)).toBe(2);
});

describe('the best of all speeds', () => {
  const best = (value: number, change: Partial<BestRun> = {}): BestRun => ({
    ...{ ...RAMP, level: 'easy', value, better: 'lower', stars: 1, mostStars: 1 },
    ...{ date: at(0).toISOString(), version, edition: EDITION },
    ...change,
  });
  const record = (...runs: BestRun[]) => drillRecord(runs, RAMP.modeId, RAMP.robotId)?.value;

  test('is the best one, whichever way the drill counts', () => {
    expect(record(best(11), best(9, { pace: 'full' }), best(12, { pace: 'normal' }))).toBe(9);
    const longer = { better: 'higher' } as const;
    expect(record(best(11, longer), best(9, { ...longer, pace: 'full' }))).toBe(11);
  });

  test('is not of another robot, another drill or from before the physics changed', () => {
    expect(record(best(11), best(5, { robotId: 'roller-tube' }), best(5, { modeId: 'x' }))).toBe(
      11,
    );
    expect(record(best(11), best(5, { pace: 'full', edition: EDITION - 1 }))).toBe(11);
    expect(record()).toBeUndefined();
  });

  test('is from before the physics changed when there is no other', () => {
    expect(record(best(5, { edition: EDITION - 1 }))).toBe(5);
  });
});

describe('a storage that does not play along', () => {
  test('broken runs are left out and the others stay', () => {
    keepBestRun(run(10), 'lower');
    editStored((runs) => [
      null,
      7,
      {},
      { ...runs[0], modeId: 'a', value: 'fast' },
      { ...runs[0], modeId: 'b', stars: 4 },
      { ...runs[0], modeId: 'c', pace: 'wild' },
      { ...runs[0], modeId: 'd', date: 'yesterday' },
      { ...runs[0], modeId: 'e', better: 'other' },
      { ...runs[0], modeId: 'f', edition: 'new' },
      { ...runs[0], modeId: 'g', situation: 7 },
      ...runs,
    ]);
    expect(loadBestRuns()).toMatchObject([{ value: 10 }]);
    editStored(() => 'nothing');
    expect(loadBestRuns()).toEqual([]);
    expect(keepBestRun(run(11), 'lower')).toHaveLength(1);
  });

  test('a run from before there were editions stays as an outdated one', () => {
    keepBestRun(run(10, { stars: 3, track: ghost() }), 'lower');
    editStored((runs) => runs.map(({ edition: _, ...old }) => old));
    const [old] = loadBestRuns();
    expect(old).toMatchObject({ value: 10, stars: 3, edition: 0 });
    expect(isOutdated(old!)).toBe(true);
    expect(old).not.toHaveProperty('track');
    keepBestRun(run(12, { stars: 1 }), 'lower');
    expect(loadBestRuns()).toMatchObject([{ value: 12, mostStars: 3, edition: EDITION }]);
  });

  test('a broken track costs the ghost and broken steps the comparison, never the record', () => {
    const broken: [string, unknown][] = [
      ['track', 7],
      ['track', { ...ghost(), samples: null }],
      ['track', { ...ghost(), robotId: 'roller-tube' }],
      ['track', { ...ghost(), edition: EDITION - 1 }],
      ['steps', 'four'],
      ['steps', [1, null]],
      ['steps', []],
    ];
    for (const [name, value] of broken) {
      keepBestRun(run(10, { steps: [1], track: ghost() }), 'lower');
      editStored((runs) => [{ ...runs[0], [name]: value }]);
      expect(loadBestRuns()).toMatchObject([{ value: 10 }]);
      expect(loadBestRuns()[0]).not.toHaveProperty(name);
      clearBestRuns();
    }
  });

  test('with little room the oldest track goes first, and no number is lost', () => {
    storage.room = 2500;
    const robots = ['tree-lifter', 'roller-tube', 'class-bot-plus'];
    robots.forEach((robotId, i) =>
      keepBestRun(run(10 + i, { track: { ...ghost(1000), robotId } }, { robotId }), 'lower', at(i)),
    );
    const runs = loadBestRuns();
    expect(runs.map(({ value }) => value)).toEqual([12, 11, 10]);
    expect(runs.map(({ track }) => track !== undefined)).toEqual([true, false, false]);
  });

  test('without any room the runs last as long as the page, and are saved when there is room', () => {
    storage.room = 0;
    let known: BestRun[] = keepBestRun(run(10), 'lower');
    expect(loadBestRuns()).toEqual([]);
    known = keepBestRun(run(12), 'lower', new Date(), known);
    expect(known).toMatchObject([{ value: 10 }]);
    storage.room = 5000;
    keepBestRun(run(null), 'lower', new Date(), known);
    expect(loadBestRuns()).toMatchObject([{ value: 10 }]);
  });

  test('a better run from another tab is not overwritten', () => {
    const here = keepBestRun(run(10), 'lower');
    keepBestRun(run(8), 'lower');
    expect(keepBestRun(run(9), 'lower', new Date(), here)).toMatchObject([{ value: 8 }]);
    expect(loadBestRuns()).toMatchObject([{ value: 8 }]);
  });

  test('a browser without storage stops nothing', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadBestRuns()).toEqual([]);
    expect(keepBestRun(run(10), 'lower')).toMatchObject([{ value: 10 }]);
    expect(() => clearBestRuns()).not.toThrow();
  });
});

describe('a drill among the results', () => {
  const drill = (value: number | null, change: Partial<FinishedMatch> = {}): FinishedMatch => ({
    modeId: 'nursery-rush',
    robotId: 'tree-lifter',
    level: 'easy',
    pace: 'calm',
    treeValue: 140,
    seconds: 30,
    score: { total: 90, earned: 140, endPenalties: -50, playPenalties: 0, trees: 1 },
    drill: { value, stars: 1 },
    ...change,
  });
  const contest = { modeId: 'nursery-rush', robotId: 'tree-lifter', treeValue: 140 } as const;

  test('keeps its value and stars, and no points', () => {
    saveResult(drill(28.5));
    expect(loadResults()).toMatchObject([
      { total: 0, earned: 0, penalties: 0, trees: 0, drill: { value: 28.5, stars: 1 } },
    ]);
    saveResult({ ...drill(null), drill: { value: null, stars: 0 } });
    expect(loadResults()[0]!.drill).toEqual({ value: null, stars: 0 });
    expect(bestResult(loadResults(), contest)).toBeNull();
  });

  test('does not carry the track into the list', () => {
    const [saved] = saveResult({
      ...drill(9),
      drill: { value: 9, stars: 1, track: ghost() } as Drill,
    });
    expect(saved!.drill).toEqual({ value: 9, stars: 1 });
  });

  test('a broken drill is left out', () => {
    saveResult(drill(9));
    editStored((results) => [{ ...results[0], drill: { value: 'x', stars: 9 } }]);
    expect(loadResults()).toEqual([]);
  });

  test('keeps the situation it was about', () => {
    const about = { value: 100, stars: 3, situation: 'missing-cone' } as const;
    saveResult({ ...drill(100), drill: about });
    expect(loadResults()[0]!.drill).toEqual(about);
    editStored((results) => [{ ...results[0], drill: { ...about, situation: 7 } }]);
    expect(loadResults()).toEqual([]);
  });

  test('many drills do not push out the matches', () => {
    let known = saveResult({ ...drill(1), modeId: 'solo-match', drill: undefined }, at(0));
    known = saveResult({ ...drill(1), modeId: 'free-practice', drill: undefined }, at(1), known);
    for (let i = 0; i < 150; i++) known = saveResult(drill(i), at(2 + i), known);
    expect(known.filter((result) => result.drill)).toHaveLength(100);
    expect(known.filter((result) => !result.drill)).toHaveLength(2);
    expect(isSaved(known[0]!)).toBe(true);
  });
});
