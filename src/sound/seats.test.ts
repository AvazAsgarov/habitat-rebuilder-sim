import { expect, test } from 'vitest';
import { FIELD_SIZE, TEAMS } from '../spec/field';
import { fromDb } from './make/dsp';
import { Seats } from './seats';

const EDGE = FIELD_SIZE / 2;
const everywhere = [-EDGE, -EDGE / 2, 0, EDGE / 2, EDGE];

test('two players: the robot on the left is heard on the left, wherever it drives', () => {
  const seats = new Seats(['blue', 'red']);
  for (const x of everywhere) {
    expect(seats.robotAt('blue', x)).toBeLessThan(-0.2);
    expect(seats.robotAt('red', x)).toBeGreaterThan(0.2);
    // A little to the side: with headphones nobody has a robot in one ear.
    expect(Math.abs(seats.robotAt('blue', x))).toBeLessThan(0.5);
    expect(Math.abs(seats.robotAt('red', x))).toBeLessThan(0.5);
  }
  expect(Math.sign(seats.sideOf('blue'))).toBe(-1);
  expect(Math.sign(seats.sideOf('red'))).toBe(1);
  expect(seats.sideOf(null)).toBe(0);
});

test('two robots together are not louder than the robot of one player', () => {
  const powerOf = (seats: Seats): number =>
    TEAMS.filter((team) => !seats.isFar(team)).reduce(
      (sum, team) => sum + fromDb(seats.robotDb(team)) ** 2,
      0,
    );
  const alone = powerOf(new Seats(['blue']));
  expect(powerOf(new Seats(['blue', 'red']))).toBeLessThan(alone * 1.01);
  expect(powerOf(new Seats(['blue', 'red']))).toBeGreaterThan(alone * 0.9);
});

test('with one player the own robot stays near the middle, and the other one is quieter', () => {
  const seats = new Seats(['blue']);
  for (const x of everywhere) {
    expect(Math.abs(seats.robotAt('blue', x))).toBeLessThanOrEqual(0.2);
    expect(Math.abs(seats.robotAt('red', x))).toBeGreaterThanOrEqual(
      Math.abs(seats.robotAt('blue', x)),
    );
  }
  expect(seats.robotDb('red')).toBeLessThan(seats.robotDb('blue') - 5);
  expect(seats.sideOf('blue')).toBe(0);
});
