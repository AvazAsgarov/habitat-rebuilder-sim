import { expect, test } from 'vitest';
import { CallBook } from './call-book';
import { markOf, REACTION, type Violation } from './calls';

const END = 182;
const hit: Violation = { rule: 'P-HIT', team: 'blue', time: 20, until: 20 };
const loose: Violation = { rule: 'P-LOOSE', team: 'blue', time: END, until: END };
const wall: Violation = { rule: 'P-WALL', team: 'red', time: END, until: END };
const close: Violation = { rule: 'P-TREE', team: 'red', time: END, until: END, isOpen: true };

const bookOf = (...log: readonly Violation[]): CallBook => {
  const book = new CallBook();
  book.learn(log);
  return book;
};

test('knows nothing of what the student has not seen yet', () => {
  const book = bookOf(hit, loose);
  book.watchTo(10);
  expect(book.violations).toEqual([]);
  book.watchTo(20 + REACTION + 1);
  expect(book.violations).toEqual([hit]);
  expect(book.judgement.missed).toEqual([hit]);
});

test('a hit by both robots is there once for whoever called one of them', () => {
  const other: Violation = { ...hit, team: 'red' };
  const book = bookOf(hit, other);
  book.watchTo(21);
  book.call({ rule: 'P-HIT', team: 'red', time: 21 });
  book.watchTo(60);
  expect(book.violations).toEqual([other]);
  expect(book.judgement.missed).toEqual([]);
});

test('gives the same object as long as nothing new was judged', () => {
  const book = bookOf(hit);
  book.watchTo(1);
  const { judgement } = book;
  book.watchTo(2);
  expect(book.judgement).toBe(judgement);
  book.watchTo(60);
  expect(book.judgement).not.toBe(judgement);
});

test('still knows what was missed after the log has come once more', () => {
  const book = bookOf(hit);
  book.watchTo(60);
  book.learn([{ ...hit }, loose]);
  expect(book.judgement.missed).toHaveLength(1);
  expect(book.violations).toContain(book.judgement.missed[0]);
});

test('says that a rescue was free, and counts the call as a wrong one', () => {
  const book = new CallBook();
  book.learn([hit], [{ rule: 'P-TOUCH', team: 'red', time: 30, until: 35 }]);
  book.watchTo(31);
  expect(book.call({ rule: 'P-TOUCH', team: 'red', time: 31 })).toEqual({ kind: 'free' });
  expect(markOf(book.judgement)).toMatchObject({ right: 0, wrong: 1 });
  expect(book.violations).toEqual([hit]);
});

test('judges the picture of the end one side after the other', () => {
  const book = bookOf(loose, wall, close);
  book.watchTo(END);
  expect(book.judgeSide('blue', new Set(['P-LOOSE', 'P-WALL']), END)).toMatchObject([
    { rule: 'P-LOOSE', isMarked: true, kind: 'right', violation: loose },
    { rule: 'P-HELD', isMarked: false, kind: 'fine', violation: null },
    { rule: 'P-WALL', isMarked: true, kind: 'wrong', violation: null },
    { rule: 'P-TREE', isMarked: false, kind: 'fine', violation: null },
  ]);
  // The other side was not asked yet, so nothing there is missed.
  expect(markOf(book.judgement)).toEqual({ right: 1, wrong: 1, missed: 0 });
  expect(book.judgeSide('red', new Set(), END)).toMatchObject([
    { rule: 'P-LOOSE', kind: 'fine' },
    { rule: 'P-HELD', kind: 'fine' },
    { rule: 'P-WALL', kind: 'missed', violation: wall },
    { rule: 'P-TREE', kind: 'open' },
  ]);
  expect(markOf(book.judgement)).toEqual({ right: 1, wrong: 1, missed: 1 });
  expect(book.violations).toEqual([loose, wall]);
});
