import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { clearTournament, followTournament, loadTournament, saveTournament } from './index';
import type { Tournament } from './types';

const KEY = 'habitat-rebuilder:tournament';
const DAY: Tournament = {
  ...{ seed: 7, robotId: 'tree-lifter', crew: false, treeValue: 140 },
  rounds: [
    {
      rival: 'birch',
      others: [
        [
          { team: 'pine', points: 420 },
          { team: 'oak', points: -50 },
        ],
      ],
      starts: 2,
      result: { points: -90, trees: 0, rivalPoints: 150, costs: { 'P-LOOSE': -100 } },
    },
    { rival: 'oak', others: [], starts: 0, result: null },
  ],
};
const [FIRST] = DAY.rounds;

let items: Map<string, string>;
beforeEach(() => {
  items = new Map();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

const store = (data: unknown, version = 1): void =>
  void items.set(KEY, JSON.stringify({ version, data }));

test('comes back as it was saved, until it is deleted', () => {
  expect(loadTournament()).toBeNull();
  expect(saveTournament(DAY)).toBe(true);
  expect(loadTournament()).toEqual(DAY);
  clearTournament();
  expect(loadTournament()).toBeNull();
});

test('says so when the browser does not take it', () => {
  localStorage.setItem = () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
  expect(saveTournament(DAY)).toBe(false);
});

test('another tab plays on or deletes it, and this one hears about it', () => {
  const changed = vi.fn();
  followTournament(changed);
  const tell = (key: string): boolean =>
    window.dispatchEvent(Object.assign(new Event('storage'), { key }));
  store(DAY);
  tell(KEY);
  items.clear();
  tell(KEY);
  tell('habitat-rebuilder:results');
  expect(changed.mock.calls).toEqual([[DAY], [null]]);
});

describe('what cannot go on counts as none', () => {
  test('text that is no data, and data of another version', () => {
    items.set(KEY, '{"version": 1, "data": {"seed"');
    expect(loadTournament()).toBeNull();
    store(DAY, 2);
    expect(loadTournament()).toBeNull();
  });

  test('its robot does not exist any more', () => {
    store({ ...DAY, robotId: 'old-robot' });
    expect(loadTournament()).toBeNull();
  });

  const round = (change: object) => ({ rounds: [{ ...FIRST, ...change }] });
  test.each<[string, object]>([
    ['no seed', { seed: 'x' }],
    ['no crew', { crew: undefined }],
    ['a strange tree', { treeValue: 100 }],
    ['no matches', { rounds: [] }],
    ['a match that is nothing', { rounds: [null] }],
    ['no rival', round({ rival: 3 })],
    ['half a match of the others', round({ others: [[{ team: 'pine', points: 420 }]] })],
    ['others without points', round({ others: [[{ team: 'pine' }, { team: 'oak', points: 1 }]] })],
    ['no count of the starts', round({ starts: null })],
    ['a result that is forgotten', round({ result: undefined })],
    ['a result without a rival', round({ result: { ...FIRST!.result, rivalPoints: null } })],
    ['a rule that nobody knows', round({ result: { ...FIRST!.result, costs: { 'P-X': -5 } } })],
  ])('%s', (_, change) => {
    store({ ...DAY, ...change });
    expect(loadTournament()).toBeNull();
  });
});
