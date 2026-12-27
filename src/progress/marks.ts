/** How well the player has judged each of the matches in "Be the referee". */
import { isRecord, onOtherTab, read, remove, write } from './storage';

/** The marks by the fingerprint of the match that was judged. */
const NAME = 'judged';
/** Version 0.7.0 kept them here, by the number of the match alone. Nobody writes into that any more. */
const OLD_NAME = 'marks';
/** Its first match. The other nine have changed since then. */
const OLD_FIRST = '1n8ivwq';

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

/** `matches`: the fingerprints of the matches as they are now. A mark of any other one does not count. */
export function loadMarks(matches: readonly string[]): Marks {
  const stored = everyMark();
  return Object.fromEntries(
    matches.flatMap((match, i) => (isMark(stored[match]) ? [[i + 1, stored[match]]] : [])),
  );
}

/**
 * Keeps the better one and returns them all. What the browser cannot keep comes in as `known`, and
 * then `isSaved` is false.
 */
export function keepMark(
  matches: readonly string[],
  number: number,
  mark: Mark,
  known: Marks = {},
): { readonly marks: Marks; readonly isSaved: boolean } {
  const marks = better(known, better(loadMarks(matches), { [number]: mark }));
  const named = matches.flatMap((match, i) => (marks[i + 1] ? [[match, marks[i + 1]]] : []));
  return { marks, isSaved: write(NAME, { ...everyMark(), ...Object.fromEntries(named) }) };
}

export function clearMarks(): void {
  remove(NAME);
  remove(OLD_NAME);
}

export function followMarks(matches: readonly string[], changed: (marks: Marks) => void): void {
  for (const name of [NAME, OLD_NAME]) onOtherTab(name, () => changed(loadMarks(matches)));
}

/** The first match without a mark. When all have one, the one that went worst. */
export function nextToJudge(marks: Marks, count: number): number {
  const numbers = Array.from({ length: count }, (_, i) => i + 1);
  const shareAt = (number: number): number => {
    const mark = marks[number];
    return mark ? (shareOf(mark) ?? 1) : -1;
  };
  return numbers.reduce((worst, number) => (shareAt(number) < shareAt(worst) ? number : worst));
}

/** What the browser has, also of matches that are not there any more. */
function everyMark(): Record<string, unknown> {
  const [now, old] = [read(NAME), read(OLD_NAME)];
  return { ...(isRecord(old) && { [OLD_FIRST]: old[1] }), ...(isRecord(now) && now) };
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
