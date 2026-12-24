/** Walking through a round list by swiping. */

/** A finger moves at least this far, in pixels, or quickly. */
const FAR = 48;
const QUICK = 0.4;
const LEAST = 14;

/** What a drag asks for: 1 is the next one, because pulling to the left brings in what is on the right. */
export function swipeStep(distance: number, milliseconds: number): 1 | -1 | 0 {
  const speed = Math.abs(distance) / Math.max(1, milliseconds);
  const meant = Math.abs(distance) >= FAR || (Math.abs(distance) >= LEAST && speed >= QUICK);
  if (!meant) return 0;
  return distance < 0 ? 1 : -1;
}

/** The place after `by` steps; behind the last one comes the first. */
export const walk = (at: number, by: number, count: number): number => (at + by + count) % count;

/** The shorter way round from one place to another: 1 is forward. */
export const wayTo = (from: number, to: number, count: number): 1 | -1 =>
  (to - from + count) % count <= count / 2 ? 1 : -1;
