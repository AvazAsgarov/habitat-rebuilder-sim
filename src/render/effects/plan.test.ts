import { describe, expect, it } from 'vitest';
import type { Moment } from '../../modes/types';
import type { Vec3 } from '../../shared/math';
import { effectOf, EffectQueue, LASTS, MOST_SHOWN, type Effect } from './plan';

const moment = (change: Partial<Moment>): Moment => ({
  kind: 'gain',
  team: 'blue',
  points: 10,
  rule: 'S-BLOCK1',
  at: [-1, 0.1, -1.5],
  time: 20,
  ...change,
});

/** Far enough from each other that none has to make room. */
const effect = (number: number, change: Partial<Effect> = {}): Effect => ({
  kind: 'gain',
  team: 'blue',
  own: true,
  text: `+${number}`,
  at: [number, 0, 0],
  ...change,
});
const texts = (queue: EffectQueue): string[] => queue.running.map(({ text }) => text);

describe('effectOf', () => {
  it.each([
    ['a first block', { points: 10, rule: 'S-BLOCK1' }, 'gain', '+10'],
    ['a second block', { points: 30, rule: 'S-BLOCK2' }, 'gain', '+30'],
    ['a finished tree', { points: 100, rule: 'S-TREE' }, 'tree', '+100'],
    ['a tidied up piece', { points: 50, rule: 'P-LOOSE' }, 'back', '+50'],
    ['a fallen tree', { kind: 'loss', points: -140, rule: 'S-TREE' }, 'loss', '\u2212140'],
    ['a loose piece', { kind: 'loss', points: -50, rule: 'P-LOOSE' }, 'loss', '\u221250'],
    ['a penalty', { kind: 'penalty', points: -100, rule: 'P-HIT' }, 'penalty', '\u2212100'],
  ] as const)('shows %s in its own way', (_, change, kind, text) => {
    expect(effectOf(moment(change), 'blue')).toMatchObject({ kind, text, at: [-1, 0.1, -1.5] });
  });

  it('leaves the leader and the clock to the screens', () => {
    expect(effectOf(moment({ kind: 'lead', points: 0, rule: null, at: null }), 'blue')).toBeNull();
    expect(effectOf(moment({ kind: 'last-seconds', points: 0, at: null }), 'blue')).toBeNull();
  });

  it('shows nothing for points without a place', () => {
    expect(effectOf(moment({ at: null }), 'blue')).toBeNull();
  });

  it('knows whose points they are', () => {
    expect(effectOf(moment({ team: 'red' }), 'blue')).toMatchObject({ team: 'red', own: false });
    expect(effectOf(moment({ team: 'red' }), 'red')).toMatchObject({ team: 'red', own: true });
  });
});

describe('EffectQueue', () => {
  it('starts at once and is over in a second', () => {
    expect(Math.max(...Object.values(LASTS))).toBeLessThanOrEqual(1);
    const queue = new EffectQueue();
    queue.add([effect(1)]);
    expect(texts(queue)).toEqual(['+1']);
    queue.update(LASTS.gain - 0.01);
    expect(texts(queue)).toEqual(['+1']);
    queue.update(0.02);
    expect(queue.isEmpty).toBe(true);
  });

  it('never shows more than a few, the important ones first', () => {
    const queue = new EffectQueue();
    queue.add([
      effect(1, { own: false }),
      effect(2, { kind: 'back' }),
      effect(3, { kind: 'loss' }),
      effect(4),
      effect(5, { kind: 'penalty' }),
      effect(6, { kind: 'tree' }),
    ]);
    expect(texts(queue)).toEqual(['+6', '+5', '+4', '+3']);
    expect(queue.running).toHaveLength(MOST_SHOWN);
  });

  it('shows the next one as soon as there is room, but no old news', () => {
    const queue = new EffectQueue();
    queue.add([1, 2, 3, 4].map((number) => effect(number)));
    queue.update(0.5);
    queue.add([effect(5)]);
    expect(texts(queue)).not.toContain('+5');
    queue.update(0.45);
    expect(texts(queue)).toEqual(['+5']);

    queue.add([6, 7, 8, 9].map((number) => effect(number)));
    for (let i = 0; i < 100; i++) queue.update(0.02);
    expect(queue.isEmpty).toBe(true);
  });

  it('drops what waited too long', () => {
    const queue = new EffectQueue();
    queue.add([1, 2, 3, 4, 5].map((number) => effect(number)));
    const seen = new Set<string>();
    while (!queue.isEmpty) {
      for (const text of texts(queue)) seen.add(text);
      queue.update(0.02);
    }
    expect([...seen]).toEqual(['+1', '+2', '+3', '+4']);
  });

  it('gives everything on screen a number of its own', () => {
    const queue = new EffectQueue();
    for (let i = 0; i < 60; i++) {
      queue.add([effect(i, { kind: i % 3 ? 'gain' : 'loss' })]);
      queue.update(0.13);
      const slots = queue.running.map(({ slot }) => slot);
      expect(new Set(slots).size).toBe(slots.length);
      expect(Math.max(...slots)).toBeLessThan(MOST_SHOWN);
    }
  });

  it('puts effects at one place on top of each other', () => {
    const queue = new EffectQueue();
    const [here, beside, away]: Vec3[] = [
      [0, 0, 0],
      [0.1, 0.2, 0],
      [1, 0, 0],
    ];
    queue.add([effect(1, { at: here! }), effect(2, { at: beside! }), effect(3, { at: away! })]);
    expect(queue.running.map(({ level }) => level)).toEqual([0, 1, 0]);
  });

  it('forgets everything for a new match', () => {
    const queue = new EffectQueue();
    queue.add([1, 2, 3, 4, 5].map((number) => effect(number)));
    queue.clear();
    expect(queue.isEmpty).toBe(true);
  });
});
