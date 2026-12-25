/**
 * Lets the line about the next move change only once the new one has lasted. A block that has just
 * been let go leans on the hand for a moment, and the old line would come back for as long.
 */
import type { GoalLine } from './goal';

/** Milliseconds. Every line stands for at least this long. */
export const STEADY_MS = 300;

const isSame = (one: GoalLine, other: GoalLine): boolean =>
  one.text === other.text && one.keys.join() === other.keys.join();

/** One for each match. The first line shows at once. */
export function createSteadyLine(): (line: GoalLine, now: number) => GoalLine {
  let shown: GoalLine | null = null;
  let next: { readonly line: GoalLine; readonly since: number } | null = null;
  return (line, now) => {
    shown ??= line;
    if (isSame(line, shown)) next = null;
    else if (!next || !isSame(line, next.line)) next = { line, since: now };
    if (next && now - next.since >= STEADY_MS) {
      shown = next.line;
      next = null;
    }
    return shown;
  };
}
