/** A short name for what there is to call in a match. The mark of a student belongs to it. */
import type { Violation } from './calls';

/**
 * It stays the same as long as there is the same to call at the same moments. The names of the rules
 * and the robots are not in it: whoever renames one of them has not changed the match.
 */
export function fingerprintOf(log: readonly Violation[]): string {
  const moments = log.map(
    ({ team, time, isOpen }) => `${team} ${time.toFixed(3)}${isOpen ? '?' : ''}`,
  );
  let hash = 2166136261;
  for (const letter of moments.join()) {
    hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  }
  return (hash >>> 0).toString(36);
}
