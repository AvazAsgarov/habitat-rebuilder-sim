/** Numbers and times as the player reads them. */
import type { Measure } from '../../modes';

const MINUS = '\u2212';

const minutesAndSeconds = (whole: number): string =>
  `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;

/** Time left. Rounded up, so that 0:00 appears only when the time is really over. */
export const formatClock = (seconds: number): string =>
  minutesAndSeconds(Math.max(0, Math.ceil(seconds)));

/** Points with a real minus sign: -50 becomes "\u221250", and minus zero becomes "0". */
export const formatPoints = (points: number): string =>
  points < 0 ? `${MINUS}${-points}` : `${points === 0 ? 0 : points}`;

/**
 * The number of a drill. Rounded to the worse side, so that it never seems to reach a star that it
 * just missed.
 */
export function formatMeasure(value: number, unit: Measure['unit']): string {
  if (unit === 'points') return formatChange(value);
  return unit === 'mm' ? `${Math.floor(value)}` : (Math.ceil(value * 100 - 1e-6) / 100).toFixed(2);
}

/** A change of points, always with its sign. */
export const formatChange = (points: number): string =>
  points > 0 ? `+${points}` : formatPoints(points);

/** Time played. Only whole seconds count. */
export const formatPlayed = (seconds: number): string =>
  minutesAndSeconds(Math.max(0, Math.floor(seconds + 1e-6)));

/**
 * When something happened, in the words of the clock the player saw: "1:48 left". Without a clock it
 * is the time played: "after 1:12".
 */
export const formatMoment = (time: number, matchSeconds: number | null): string =>
  matchSeconds === null
    ? `after ${formatPlayed(time)}`
    : `${formatClock(matchSeconds - time)} left`;

/** The same as a point in time: "at 1:48" or "after 1:12". */
export const formatInstant = (time: number, matchSeconds: number | null): string =>
  matchSeconds === null ? formatMoment(time, null) : `at ${formatClock(matchSeconds - time)}`;

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/** "24 Dec, 14:05" in the player's own time zone; an unreadable date gives an empty text. */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const clock = [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, '0'));
  return `${date.getDate()} ${MONTHS[date.getMonth()]}, ${clock.join(':')}`;
}

/** "1 block", "2 blocks". */
export const formatCount = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

export const capital = (words: string): string => words[0]!.toUpperCase() + words.slice(1);
