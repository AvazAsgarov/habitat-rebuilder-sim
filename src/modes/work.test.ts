import { expect, test } from 'vitest';
import { scene } from '../rules/testing/scene';
import { BUMPER } from '../spec/field';
import { Crossings, WorkWatch } from './work';

const NURSERY = BUMPER.centerZ + 0.5;
const CONTAINERS = BUMPER.centerZ - 0.5;

/** Shows a hand with so many pieces at each place, one after the other. */
function cross(...seen: [carrying: number, z: number][]): Crossings {
  const crossings = new Crossings();
  for (const [carrying, z] of seen) crossings.see(carrying, z);
  return crossings;
}

test('a trip is a load that was in the hand on both sides of the bumper', () => {
  expect(cross([3, NURSERY], [3, CONTAINERS])).toMatchObject({ trips: 1, pieces: 3 });
  expect(cross([0, NURSERY], [0, CONTAINERS]).trips).toBe(0);
  // Picked up over there, or carried back.
  expect(cross([0, NURSERY], [1, CONTAINERS]).trips).toBe(0);
  expect(cross([1, CONTAINERS], [1, NURSERY]).trips).toBe(0);
  // Lost on the way and picked up again behind the bumper.
  expect(cross([1, NURSERY], [0, NURSERY], [1, CONTAINERS]).trips).toBe(0);
});

test('one load counts once, also when it moves on behind the bumper', () => {
  const once = cross([1, NURSERY], [1, CONTAINERS], [1, CONTAINERS - 0.2], [1, CONTAINERS]);
  expect(once.trips).toBe(1);
  // The next one is another trip.
  const seen: [number, number][] = [
    [1, NURSERY],
    [1, CONTAINERS],
    [0, NURSERY],
    [1, NURSERY],
    [1, CONTAINERS],
  ];
  expect(cross(...seen)).toMatchObject({ trips: 2, pieces: 2 });
});

test('a load that goes home again and comes back counts once', () => {
  const turned = cross([3, NURSERY], [3, CONTAINERS], [3, NURSERY]);
  expect(turned).toMatchObject({ trips: 0, pieces: 0 });
  turned.see(3, CONTAINERS);
  expect(turned).toMatchObject({ trips: 1, pieces: 3 });
  // Two of the three stay at the containers.
  const rest = cross([3, NURSERY], [3, CONTAINERS], [1, CONTAINERS], [1, NURSERY]);
  expect(rest).toMatchObject({ trips: 1, pieces: 2 });
});

test('the time of the last trip and the seconds without driving are kept', () => {
  const watch = new WorkWatch(0.5);
  const at = (z: number, velocity: number) =>
    scene()
      .robot('blue', 20, 100, { velocity: [0, 0, velocity], toolPoint: [-1, 0.2, z] })
      .state().robots[0]!;
  watch.see(at(NURSERY, 0), 0, 0.5);
  watch.see(at(NURSERY, 0), 1, 1);
  watch.see(at(CONTAINERS, -0.5), 1, 1.5);
  watch.see(at(NURSERY, 0.5), 0, 2);
  expect(watch.work).toEqual({ trips: 1, pieces: 1, lastTripAt: 1.5, stood: 1 });
});
