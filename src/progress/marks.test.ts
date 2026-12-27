import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { keepMark, loadMarks, nextToJudge, shareOf, type Mark } from './marks';

const mark = (right: number, wrong = 0, missed = 0): Mark => ({ right, wrong, missed });
let stored: Map<string, string>;

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

test('a wrong call costs as much as one that is missing', () => {
  expect(shareOf(mark(6, 2, 0))).toBe(0.75);
  expect(shareOf(mark(6, 0, 2))).toBe(0.75);
  expect(shareOf(mark(0))).toBeNull();
});

test('keeps the better mark of each match', () => {
  keepMark(1, mark(5, 5));
  expect(keepMark(1, mark(8, 2))).toEqual({ marks: { 1: mark(8, 2) }, isSaved: true });
  expect(keepMark(1, mark(3, 7))).toEqual({ marks: { 1: mark(8, 2) }, isSaved: true });
  keepMark(4, mark(1));
  expect(loadMarks()).toEqual({ 1: mark(8, 2), 4: mark(1) });
});

test('without storage a mark lasts as long as the page', () => {
  vi.stubGlobal('localStorage', undefined);
  const marks = { 1: mark(3), 2: mark(4) };
  expect(keepMark(2, mark(4), { 1: mark(3) })).toEqual({ marks, isSaved: false });
});

test('ignores what it does not understand', () => {
  const data = { 1: mark(2), 2: { right: -1, wrong: 0, missed: 0 }, 3: 'all', x: mark(1) };
  stored.set('habitat-rebuilder:marks', JSON.stringify({ version: 1, data }));
  expect(loadMarks()).toEqual({ 1: mark(2) });
});

test('next comes the first match without a mark, and after all of them the worst one', () => {
  expect(nextToJudge({}, 3)).toBe(1);
  expect(nextToJudge({ 1: mark(1, 9) }, 3)).toBe(2);
  expect(nextToJudge({ 1: mark(9, 1), 2: mark(5, 5), 3: mark(7, 3) }, 3)).toBe(2);
});
