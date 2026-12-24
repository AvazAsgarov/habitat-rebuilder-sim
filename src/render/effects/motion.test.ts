import { describe, expect, it } from 'vitest';
import { stanceAt } from './motion';
import { LASTS, type EffectKind } from './plan';

const KINDS = Object.keys(LASTS) as EffectKind[];
const course = (kind: EffectKind, calm: boolean) =>
  Array.from({ length: 51 }, (_, i) => stanceAt(kind, (i / 50) * LASTS[kind], calm));

describe('motion of the points', () => {
  it.each(KINDS)('lets %s appear and disappear without a jump', (kind) => {
    for (const calm of [false, true]) {
      const strengths = course(kind, calm).map(({ strength }) => strength);
      expect(strengths[0]).toBe(0);
      expect(strengths.at(-1)).toBeCloseTo(0, 5);
      expect(Math.max(...strengths)).toBe(1);
    }
  });

  it('sends points up, lets a loss sink and keeps a penalty where it happened', () => {
    const end = (kind: EffectKind): number => course(kind, false).at(-1)!.rise;
    for (const kind of ['gain', 'tree', 'back'] as const) expect(end(kind)).toBeGreaterThan(0.5);
    expect(end('loss')).toBeLessThan(-0.5);
    expect(end('penalty')).toBe(0);
  });

  it('reaches its full size early, so that there is time to read', () => {
    for (const kind of KINDS) expect(stanceAt(kind, 0.2, false).scale).toBeCloseTo(1, 5);
  });

  it.each(KINDS)('does not move or grow %s for players who asked for less motion', (kind) => {
    for (const { rise, scale } of course(kind, true)) expect([rise, scale]).toEqual([0, 1]);
  });
});
