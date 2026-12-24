/** The time line of a replay: a tape measure with the numbers of the clock that the player saw. */
import type { Span } from '../../modes/clips';
import { formatClock, formatPlayed } from './format';

/** Seconds from one number to the next, and from one line to the next. */
const SCALES = [
  [1, 0.5],
  [2, 1],
  [5, 1],
  [10, 2],
  [15, 5],
  [30, 5],
  [60, 10],
] as const;
/** More numbers would touch each other in a small window. */
const MOST_NUMBERS = 7;
/** Forgives rounding when times are compared. */
const SMALL = 1e-6;

export interface TimeMark {
  /** Share of the line from its start. */
  readonly at: number;
  /** Null for a short line without a number. */
  readonly label: string | null;
}

/** Where a time is on the line, from 0 to 1. */
export const shareOf = (time: number, { start, end }: Span): number =>
  end > start ? Math.min(1, Math.max(0, (time - start) / (end - start))) : 0;

/** The tallest flag is the one of 300 points. Small ones stay big enough to see and to click. */
export const flagHeight = (points: number): number =>
  Number((0.6 + 0.5 * Math.sqrt(Math.min(1, Math.abs(points) / 300))).toFixed(2));

/** The clock at a time of the recording: time left, or time played when there is no clock. */
export const clockAt = (time: number, matchSeconds: number | null): string =>
  matchSeconds === null ? formatPlayed(time) : formatClock(matchSeconds - time);

/**
 * Lines at round numbers of the clock. After the end the clock stands at 0:00 while the pieces come
 * to rest, so there are none.
 */
export function marksOf(recorded: Span, matchSeconds: number | null): TimeMark[] {
  const { start, end } = recorded;
  const last = matchSeconds === null ? end : Math.min(end, matchSeconds);
  const [big, small] =
    SCALES.find(([step]) => (last - start) / step <= MOST_NUMBERS) ?? SCALES.at(-1)!;
  // A clock that runs down has its round numbers counted from its end.
  const zero = matchSeconds === null ? 0 : matchSeconds % small;
  const marks: TimeMark[] = [];
  for (let n = Math.ceil((start - zero) / small - SMALL); zero + n * small <= last + SMALL; n++) {
    const time = zero + n * small;
    const clock = matchSeconds === null ? time : matchSeconds - time;
    const isRound = Math.abs(clock / big - Math.round(clock / big)) < SMALL;
    marks.push({
      at: shareOf(time, recorded),
      label: isRound ? clockAt(time, matchSeconds) : null,
    });
  }
  return marks;
}
