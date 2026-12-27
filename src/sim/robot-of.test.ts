import { expect, test } from 'vitest';
import type { Team } from '../spec/field';
import { robotOf } from './robot-of';
import type { RobotState } from './types';

const robot = (team: Team): RobotState => ({ team }) as RobotState;
const [blue, red] = [robot('blue'), robot('red')];

test('finds the robot of a team, wherever it stands in the list', () => {
  expect(robotOf({ robots: [blue, red] }, 'red')).toBe(red);
  expect(robotOf({ robots: [red, blue] }, 'red')).toBe(red);
});

test('says whose robot is missing', () => {
  expect(() => robotOf({ robots: [blue] }, 'red')).toThrow('no robot of the red team');
});
