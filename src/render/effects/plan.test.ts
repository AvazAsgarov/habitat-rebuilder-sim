import { describe, expect, it } from 'vitest';
import { effectOf, sizeOf, textOf, weightOf } from './plan';
import { effect, moment } from './testing';

describe('what a moment shows', () => {
  it.each([
    ['a first block', { points: 10, rule: 'S-BLOCK1' }, 'gain', '+10'],
    ['a second block', { points: 30, rule: 'S-BLOCK2' }, 'gain', '+30'],
    ['a finished tree', { points: 100, rule: 'S-TREE' }, 'tree', '+100'],
    ['a fallen tree', { kind: 'loss', points: -140, rule: 'S-TREE' }, 'loss', '\u2212140'],
    ['a loose piece', { kind: 'loss', points: -50, rule: 'P-LOOSE' }, 'loss', '\u221250'],
    ['a penalty', { kind: 'penalty', points: -100, rule: 'P-HIT' }, 'penalty', '\u2212100'],
  ] as const)('%s', (_, change, kind, text) => {
    const shown = effectOf(moment(change), 'blue')!;
    expect(shown).toMatchObject({ kind, points: change.points, at: [-1, 0.1, -1.5] });
    expect(textOf(shown)).toBe(text);
  });

  it.each(['P-LOOSE', 'P-WALL', 'P-TREE'] as const)(
    'never a plus when %s is put right: nobody earns points that way',
    (rule) => {
      const shown = effectOf(moment({ points: 50, rule }), 'blue')!;
      expect(shown.kind).toBe('undone');
      expect(textOf(shown)).toBe('\u221250');
    },
  );

  it('nothing for the leader, the clock, and points without a place', () => {
    expect(effectOf(moment({ kind: 'lead', points: 0, rule: null, at: null }), 'blue')).toBeNull();
    expect(effectOf(moment({ kind: 'last-seconds', points: 0 }), 'blue')).toBeNull();
    expect(effectOf(moment({ at: null }), 'blue')).toBeNull();
  });

  it('whose points they are', () => {
    expect(effectOf(moment({ team: 'red' }), 'blue')).toMatchObject({ team: 'red', own: false });
    expect(effectOf(moment({ team: 'red' }), 'red')).toMatchObject({ team: 'red', own: true });
  });
});

describe('what matters more', () => {
  it('is larger, whether the points come or go', () => {
    const sizes = [10, 20, 30, 50, 100, 140, 300].map(sizeOf);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(new Set(sizes).size).toBe(sizes.length);
    expect(sizeOf(-140)).toBe(sizeOf(140));
    expect(sizeOf(-140)).toBeGreaterThan(1.7 * sizeOf(10));
  });

  it('own losses go before small gains, and everything own before the opponent', () => {
    const order = [
      effect(-300, 0, { kind: 'penalty' }),
      effect(-140),
      effect(140, 0, { kind: 'tree' }),
      effect(-20),
      effect(30),
      effect(50, 0, { kind: 'undone' }),
      effect(10),
      effect(-300, 0, { kind: 'penalty', own: false }),
      effect(140, 0, { kind: 'tree', own: false }),
    ];
    const weights = order.map(weightOf);
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
  });
});
