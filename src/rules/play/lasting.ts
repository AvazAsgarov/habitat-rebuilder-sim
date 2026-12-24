/** Forgives rounding when times are compared. */
const SMALL = 1e-6;

/** What has to be remembered about a condition that has to last. */
export type Lasting = {
  /** The condition has lasted long enough, and has not been gone for just as long since. */
  settled: boolean;
  /** Since when the condition has been different from `settled`. */
  since: number | null;
};

export const notYet = (): Lasting => ({ settled: false, since: null });

/**
 * Follows a condition that has to last. Answers true at the one moment when the condition has held
 * for `seconds`. It starts over only after the condition has been gone for just as long, so that a
 * piece which rattles in the claw is not counted again and again.
 *
 * `stays` is for a condition that is harder to end than to start: once counted, it goes on as long
 * as `stays` is true.
 */
export function hasLasted(
  memory: Lasting,
  seconds: number,
  time: number,
  starts: boolean,
  stays = starts,
): boolean {
  const condition = memory.settled ? stays : starts;
  if (condition === memory.settled) {
    memory.since = null;
    return false;
  }
  memory.since ??= time;
  if (time - memory.since < seconds - SMALL) return false;
  memory.settled = condition;
  memory.since = null;
  return condition;
}
