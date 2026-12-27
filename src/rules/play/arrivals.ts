/** Which of too many pieces was the one too many? The one that came last. */
import { RATTLE_SECONDS } from '../limits';

/** Pieces in the order in which they came, and when each of them was seen last. */
export type Arrivals = { id: number; seen: number }[];

/**
 * Notes which pieces are there now, and returns them in the order in which they came. So the last one is the
 * one that was too many. A piece that rattles for a moment keeps its place.
 */
export function inOrder(arrivals: Arrivals, now: Iterable<number>, time: number): number[] {
  const here = new Set(now);
  for (const id of here) {
    const known = arrivals.find((arrival) => arrival.id === id);
    if (known) known.seen = time;
    else arrivals.push({ id, seen: time });
  }
  const left = arrivals.filter(({ seen }) => time - seen < RATTLE_SECONDS);
  arrivals.splice(0, arrivals.length, ...left);
  return arrivals.flatMap(({ id }) => (here.has(id) ? [id] : []));
}
