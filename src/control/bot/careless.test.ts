import { describe, expect, test } from 'vitest';
import { CONTAINER, CONTAINER_SPOTS, TEAMS } from '../../spec/field';
import { BLOCK } from '../../spec/pieces';
import { treePlaces } from '../autopilot/places';
import { carelessPlaces } from './careless';

describe.each(TEAMS)('the trees of a careless %s', (team) => {
  test('stand where they always do when it is careful with them', () => {
    expect(carelessPlaces(team, ['P-CROSS', 'P-LOOSE'])).toEqual(treePlaces(team));
  });

  test('touch each other in the first container only', () => {
    const [one, other, ...others] = carelessPlaces(team, ['P-TREE']);
    expect(Math.abs(one!.x - other!.x)).toBeCloseTo(2 * BLOCK.radius, 6);
    expect(others).toEqual(treePlaces(team).slice(2));
  });

  test('lean on a wall in the second container only', () => {
    const places = carelessPlaces(team, ['P-WALL']);
    const { x } = places[2]!;
    const [middle] = CONTAINER_SPOTS.map(({ position }) => position[0]).sort(
      (a, b) => Math.abs(a - x) - Math.abs(b - x),
    );
    const room = CONTAINER.bottomLength / 2 - BLOCK.radius - Math.abs(x - middle!);
    expect(room).toBeLessThan(0);
    expect(room).toBeGreaterThan(-0.005);
    expect(places.filter((_, i) => i !== 2)).toEqual(treePlaces(team).filter((_, i) => i !== 2));
  });
});
