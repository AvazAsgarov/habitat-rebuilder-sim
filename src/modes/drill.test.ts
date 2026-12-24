import { expect, test } from 'vitest';
import {
  starsFor,
  type DrillDefinition,
  type Driven,
  type Measure,
  type StarTargets,
} from './drill';

const ANY: Driven = { robotId: 'any', pace: 'calm' };
const drill = (better: Measure['better'], targets: StarTargets): DrillDefinition => ({
  measure: { label: 'Something', unit: 'mm', better },
  targets: () => targets,
  createJudge: () => {
    throw new Error('not needed');
  },
});

test.each([
  [null, 0],
  [4.9, 0],
  [5, 1],
  [9.9, 1],
  [10, 2],
  [15, 3],
  [40, 3],
])('more room is better: %s mm earns %i stars', (value, stars) => {
  expect(starsFor(drill('higher', [5, 10, 15]), ANY, value)).toBe(stars);
});

test.each([
  [null, 0],
  [30.1, 0],
  [30, 1],
  [20, 2],
  [12.1, 2],
  [12, 3],
  [1, 3],
])('less time is better: %s s earns %i stars', (value, stars) => {
  expect(starsFor(drill('lower', [30, 20, 12]), ANY, value)).toBe(stars);
});
