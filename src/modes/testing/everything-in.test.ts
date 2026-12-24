import { expect, test } from 'vitest';
import { everythingIn } from './everything-in';

class Watch {
  protected seconds = 0;
  constructor(private readonly dents = new Map<string, Float32Array>()) {}

  run(): this {
    this.seconds += 1;
    this.dents.get('cone')?.fill(this.seconds);
    return this;
  }
}

test('finds private values, however deep they are', () => {
  const watch = new Watch(new Map([['cone', new Float32Array(2)]]));
  const before = everythingIn({ watch, seen: new Set(['b', 'a']) }, {});
  expect([...before]).toEqual([
    ['Object.watch.dents<cone>', '0,0'],
    ['Object.watch.seconds', 0],
    ['Object.seen', '{a,b}'],
  ]);
  const after = everythingIn({ watch: watch.run(), seen: new Set(['a', 'b']) }, {});
  const changed = [...after].filter(([key, value]) => before.get(key) !== value);
  expect(changed.map(([key]) => key)).toEqual(['Object.watch.dents<cone>', 'Object.watch.seconds']);
});

test('a copy of plain data is the same, another object of a class is not', () => {
  const place = { x: 1 };
  const all = (now: object, watch: Watch) => [...everythingIn({ start: place, now, watch }, {})];
  const watch = new Watch();
  expect(all({ ...place }, watch)).toEqual(all(place, watch));
  const pair = (one: Watch, other: Watch) => [...everythingIn({ one, other }, {})];
  expect(pair(watch, watch)).not.toEqual(pair(watch, new Watch()));
});

test('follows a circle only once', () => {
  const ring: { next?: unknown } = {};
  ring.next = { next: ring };
  expect([...everythingIn(ring, {})]).toEqual([['Object.next.next', 'same as Object']]);
});

test('does not keep silent about what nobody can see', () => {
  const hides = (value: unknown) => () => everythingIn({ value }, {});
  for (const value of [() => 1, new WeakMap(), new WeakSet()])
    expect(hides(value)).toThrow('value');
  expect(everythingIn({ value: () => 1 }, { 'Object.value': 'never changes' }).size).toBe(0);
});
