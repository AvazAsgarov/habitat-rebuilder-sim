/** Forgives rounding when times are compared. */
const SMALL = 1e-6;

/**
 * Follows a condition that has to last. The returned function answers true at the one moment when
 * the condition has held for `seconds`. It starts over only after the condition has been gone for
 * just as long, so that a piece which rattles in the claw is not counted again and again.
 *
 * `stays` is for a condition that is harder to end than to start: once counted, it goes on as long
 * as `stays` is true.
 */
export function lasting(
  seconds: number,
): (starts: boolean, time: number, stays?: boolean) => boolean {
  let settled = false;
  let since: number | null = null;
  return (starts, time, stays = starts) => {
    const condition = settled ? stays : starts;
    if (condition === settled) {
      since = null;
      return false;
    }
    since ??= time;
    if (time - since < seconds - SMALL) return false;
    settled = condition;
    since = null;
    return settled;
  };
}
