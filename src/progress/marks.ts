/** How well the player has judged each of the matches in "Be the referee". */
import { isRecord, onOtherTab, read, remove, write } from './storage';

const NAME = 'marks';

/** Right calls, and everything that they are compared with. */
export interface Mark {
  readonly right: number;
  readonly wrong: number;
  readonly missed: number;
}

/** The best mark of each match, by its number from 1. */
export type Marks = Readonly<Record<number, Mark>>;

/** From 0 to 1: a wrong call costs as much as one that is missing. Null with nothing to judge. */
export function shareOf({ right, wrong, missed }: Mark): number | null {
  const all = right + wrong + missed;
  return all === 0 ? null : right / all;
}

export function loadMarks(): Marks {
  const stored = read(NAME);
  if (!isRecord(stored)) return {};
  return Object.fromEntries(
    Object.entries(stored).filter(([number, mark]) => Number(number) >= 1 && isMark(mark)),
  ) as Marks;
}

/**
 * Keeps the better one and returns them all. What the browser cannot keep comes in as `known`, and
 * then `isSaved` is false.
 */
export function keepMark(
  number: number,
  mark: Mark,
  known: Marks = {},
): { readonly marks: Marks; readonly isSaved: boolean } {
  const marks = better(known, better(loadMarks(), { [number]: mark }));
  return { marks, isSaved: write(NAME, marks) };
}

export const clearMarks = (): void => remove(NAME);

export const followMarks = (changed: (marks: Marks) => void): void =>
  onOtherTab(NAME, () => changed(loadMarks()));

/** The first match without a mark. When all have one, the one that went worst. */
export function nextToJudge(marks: Marks, count: number): number {
  const numbers = Array.from({ length: count }, (_, i) => i + 1);
  const shareAt = (number: number): number => {
    const mark = marks[number];
    return mark ? (shareOf(mark) ?? 1) : -1;
  };
  return numbers.reduce((worst, number) => (shareAt(number) < shareAt(worst) ? number : worst));
}

function better(some: Marks, others: Marks): Marks {
  const all: Record<number, Mark> = { ...some };
  for (const [key, mark] of Object.entries(others)) {
    const known = all[Number(key)];
    if (!known || (shareOf(mark) ?? 0) > (shareOf(known) ?? 0)) all[Number(key)] = mark;
  }
  return all;
}

const isCount = (value: unknown): boolean => Number.isInteger(value) && (value as number) >= 0;
const isMark = (value: unknown): value is Mark =>
  isRecord(value) && [value.right, value.wrong, value.missed].every(isCount);
