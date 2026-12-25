import { describe, expect, it } from 'vitest';
import { stanceAt } from './motion';
import type { EffectKind } from './plan';
import { LASTS } from './stories';

const KINDS = Object.keys(LASTS) as EffectKind[];
const at = (kind: EffectKind, age: number, calm = false, changed = 0, end = LASTS[kind]) =>
  stanceAt({ kind, age, end, changed }, calm);
const course = (kind: EffectKind, calm = false) =>
  Array.from({ length: 51 }, (_, i) => at(kind, (i / 50) * LASTS[kind], calm));

describe('motion of the signs', () => {
  it.each(KINDS)('lets %s appear and disappear without a jump', (kind) => {
    for (const calm of [false, true]) {
      const strengths = course(kind, calm).map(({ strength }) => strength);
      expect(strengths[0]).toBe(0);
      expect(strengths.at(-1)).toBeCloseTo(0, 5);
      expect(Math.max(...strengths)).toBe(1);
    }
  });

  it('sends points up, lets a loss sink and keeps a penalty where it happened', () => {
    const end = (kind: EffectKind): number => course(kind).at(-1)!.rise;
    for (const kind of ['gain', 'tree'] as const) expect(end(kind)).toBeGreaterThan(0.5);
    expect(end('loss')).toBeLessThan(-0.5);
    expect(end('penalty')).toBe(0);
  });

  it('reaches its full size early, so that there is time to read', () => {
    for (const kind of KINDS) expect(at(kind, 0.2).scale).toBeCloseTo(1, 5);
  });

  it('nudges a number that changes, and does not start it again', () => {
    const [before, after, later] = [0.5, 0.5, 0.75].map((age, i) =>
      at('loss', age, false, i === 0 ? 0 : 0.5, 1.25),
    );
    expect(after!.scale).toBeGreaterThan(before!.scale * 1.1);
    expect([after!.rise, after!.strength]).toEqual([before!.rise, before!.strength]);
    expect(later!.scale).toBeCloseTo(1, 5);
  });

  it.each(KINDS)('does not move or grow %s for players who asked for less motion', (kind) => {
    for (const { rise, scale } of course(kind, true)) expect([rise, scale]).toEqual([0, 1]);
    expect(at(kind, 0.5, true, 0.5).scale).toBe(1);
  });
});
