import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../quality';
import { PARTS, partsFor } from './parts';

/** The hall may cost this many milliseconds in all, see docs/design/physics-notes.md. */
const LIMIT = 1.5;
const sum = (parts: readonly { readonly ms: number }[]): number =>
  parts.reduce((total, { ms }) => total + ms, 0);

describe('the parts of the hall', () => {
  it('each say what they cost, and stay under the limit together', () => {
    for (const { id, ms } of PARTS) expect(ms, id).toBeGreaterThan(0);
    expect(sum(PARTS)).toBeLessThanOrEqual(LIMIT);
    for (const { hall } of Object.values(LEVELS)) expect(hall).toBeLessThanOrEqual(LIMIT);
  });

  it('are all there for a match, and none of them on the lowest quality or in a practice', () => {
    expect(partsFor('event', LEVELS.high.hall)).toEqual(PARTS);
    expect(partsFor('event', LEVELS.balanced.hall)).toEqual(PARTS);
    expect(partsFor('event', LEVELS.fast.hall)).toEqual([]);
    expect(partsFor('quiet', LEVELS.high.hall)).toEqual([]);
  });

  it('go from the last one to the first when there is less time', () => {
    for (let budget = 0; budget <= LIMIT; budget += 0.01) {
      const parts = partsFor('event', budget);
      expect(parts).toEqual(PARTS.slice(0, parts.length));
      expect(sum(parts)).toBeLessThanOrEqual(budget + 1e-6);
      const next = PARTS[parts.length];
      if (next) expect(sum(parts) + next.ms).toBeGreaterThan(budget - 1e-6);
    }
  });

  it('cost twice as much in a window with two halves', () => {
    for (const { hall } of Object.values(LEVELS)) {
      expect(2 * sum(partsFor('event', hall, 2))).toBeLessThanOrEqual(hall + 1e-6);
    }
  });
});
