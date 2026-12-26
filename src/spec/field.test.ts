import { expect, test } from 'vitest';
import {
  CONTAINER,
  CONTAINER_SPOTS,
  FACINGS,
  FIELD_SIZE,
  PLAN,
  START_POSES,
  startPose,
  ownerOf,
  toWorld,
} from './field';
import { inches } from './units';

test('the plan adds up to 141 inches in both directions', () => {
  const { bluePlot, nursery, redPlot, bumper, bluePlanting, redPlanting } = PLAN;
  expect(bluePlot.x1 + 16.5).toBe(nursery.x0);
  expect(nursery.x1 + 16.5).toBe(redPlot.x0);
  expect(redPlot.x1).toBe(141);
  expect(bluePlanting.x1 + 6).toBe(redPlanting.x0);
  expect(bumper.y1 + 60).toBe(141);
});

test('four containers per team, evenly spread and inside the planting areas', () => {
  expect(CONTAINER_SPOTS).toHaveLength(8);
  const blue = CONTAINER_SPOTS.filter((spot) => spot.team === 'blue').map((s) => s.position[0]);
  const step = inches(9.5 + 5.9);
  for (let i = 1; i < blue.length; i++) expect(blue[i]! - blue[i - 1]!).toBeCloseTo(step, 6);
  expect(blue[0]! - inches(9.5) / 2 + FIELD_SIZE / 2).toBeCloseTo(inches(5.9), 6);
  for (const { team, position } of CONTAINER_SPOTS) {
    expect(ownerOf(position[0], position[2])).toBe(team);
    expect(position[2] - CONTAINER.topWidth / 2).toBeGreaterThan(-FIELD_SIZE / 2);
  }
});

test('the two halves mirror each other', () => {
  const x = CONTAINER_SPOTS.map((spot) => spot.position[0]);
  for (let i = 0; i < 4; i++) expect(x[i]!).toBeCloseTo(-x[7 - i]!, 6);
  expect(START_POSES.blue.x).toBeCloseTo(-START_POSES.red.x, 6);
  for (const facing of FACINGS) {
    const [blue, red] = [startPose('blue', facing).heading, startPose('red', facing).heading];
    expect(Math.cos(blue)).toBeCloseTo(-Math.cos(red), 6);
    expect(Math.sin(blue)).toBeCloseTo(Math.sin(red), 6);
  }
});

test('the nursery belongs to nobody, everything else to the nearer team', () => {
  const at = (x: number, y: number) => ownerOf(...toWorld(x, y));
  expect(at(70, 100)).toBeNull();
  expect(at(41, 82)).toBeNull();
  expect(at(39, 100)).toBe('blue');
  expect(at(102, 100)).toBe('red');
  expect(at(70, 76)).toBe('blue');
  expect(at(71, 76)).toBe('red');
  expect(at(12, 129)).toBe('blue');
});
