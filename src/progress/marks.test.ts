import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { clearMarks, keepMark, loadMarks, nextToJudge, shareOf, type Mark } from './marks';

const mark = (right: number, wrong = 0, missed = 0): Mark => ({ right, wrong, missed });
const MATCHES = ['a', 'b', 'c', 'd'];
let stored: Map<string, string>;
const store = (name: string, data: object): void =>
  void stored.set(`habitat-rebuilder:${name}`, JSON.stringify({ version: 1, data }));

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

test('a wrong call costs as much as one that is missing', () => {
  expect(shareOf(mark(6, 2, 0))).toBe(0.75);
  expect(shareOf(mark(6, 0, 2))).toBe(0.75);
  expect(shareOf(mark(0))).toBeNull();
});

test('keeps the better mark of each match', () => {
  const keep = (number: number, one: Mark) => keepMark(MATCHES, number, one);
  keep(1, mark(5, 5));
  expect(keep(1, mark(8, 2))).toEqual({ marks: { 1: mark(8, 2) }, isSaved: true });
  expect(keep(1, mark(3, 7))).toEqual({ marks: { 1: mark(8, 2) }, isSaved: true });
  keep(4, mark(1));
  expect(loadMarks(MATCHES)).toEqual({ 1: mark(8, 2), 4: mark(1) });
});

test('a mark stays with the match that was judged', () => {
  keepMark(MATCHES, 1, mark(9, 1));
  keepMark(MATCHES, 2, mark(8, 2));
  // The first match is another one now, and the second one has moved to the fourth place.
  const changed = ['x', 'c', 'd', 'b'];
  expect(loadMarks(changed)).toEqual({ 4: mark(8, 2) });
  // Also a poor mark counts for a match that has none.
  expect(keepMark(changed, 1, mark(1, 9)).marks).toEqual({ 1: mark(1, 9), 4: mark(8, 2) });
  expect(loadMarks(MATCHES)).toEqual({ 1: mark(9, 1), 2: mark(8, 2) });
});

describe('what version 0.7.0 has saved, by the number alone', () => {
  const data = { 1: mark(12, 1, 3), 2: mark(19), 10: mark(4, 0, 15) };
  /** Its first match. */
  const FIRST = '1n8ivwq';

  beforeEach(() => store('marks', data));

  test('counts for its first match as long as that is the same', () => {
    expect(loadMarks([FIRST, 'b', 'c'])).toEqual({ 1: data[1] });
    expect(loadMarks(MATCHES)).toEqual({});
  });

  test('a better mark takes its place, and a poor one does not', () => {
    const matches = [FIRST, 'b'];
    expect(keepMark(matches, 1, mark(1, 9)).marks).toEqual({ 1: data[1] });
    expect(keepMark(matches, 2, mark(1, 9)).marks).toEqual({ 1: data[1], 2: mark(1, 9) });
    expect(keepMark(matches, 1, mark(16)).marks[1]).toEqual(mark(16));
    expect(loadMarks(matches)).toEqual({ 1: mark(16), 2: mark(1, 9) });
  });

  test('stays as it is until the player clears everything', () => {
    const before = stored.get('habitat-rebuilder:marks');
    keepMark([FIRST, 'b'], 2, mark(3));
    expect(stored.get('habitat-rebuilder:marks')).toBe(before);
    clearMarks();
    expect(stored.size).toBe(0);
  });
});

test('without storage a mark lasts as long as the page', () => {
  vi.stubGlobal('localStorage', undefined);
  const marks = { 1: mark(3), 2: mark(4) };
  expect(keepMark(MATCHES, 2, mark(4), { 1: mark(3) })).toEqual({ marks, isSaved: false });
});

test('ignores what it does not understand', () => {
  store('judged', { a: mark(2), b: { right: -1, wrong: 0, missed: 0 }, c: 'all', x: mark(1) });
  expect(loadMarks(MATCHES)).toEqual({ 1: mark(2) });
  store('judged', ['a']);
  store('marks', ['a']);
  expect(loadMarks(MATCHES)).toEqual({});
});

test('next comes the first match without a mark, and after all of them the worst one', () => {
  expect(nextToJudge({}, 3)).toBe(1);
  expect(nextToJudge({ 1: mark(1, 9) }, 3)).toBe(2);
  expect(nextToJudge({ 1: mark(9, 1), 2: mark(5, 5), 3: mark(7, 3) }, 3)).toBe(2);
});
