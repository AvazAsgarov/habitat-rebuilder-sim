import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { FINGERPRINTS } from '../modes/judging';
import { loadMarks } from '../progress';
import { Logbook } from './logbook';

let stored: Map<string, string>;
beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

test('a better mark that found no room is not saved, although an older one is there', () => {
  const book = new Logbook(() => {});
  const [poor, good] = [
    { right: 1, wrong: 0, missed: 9 },
    { right: 10, wrong: 0, missed: 0 },
  ];
  expect(book.judge(1, poor)).toBe(true);
  localStorage.setItem = () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
  expect(book.judge(1, good)).toBe(false);
  expect(loadMarks(FINGERPRINTS)).toEqual({ 1: poor });
  // It lasts as long as the page is open.
  expect(book.judged).toEqual({ 1: good });
});
