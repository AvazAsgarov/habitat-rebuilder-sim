import { expect, test } from 'vitest';
import { MODES } from '../../modes';
import { ROBOTS } from '../../robots';
import { modeOf, modeTitle, robotName, robotOf } from './catalogue';

const data = { robots: ROBOTS, modes: MODES };

test.each(ROBOTS)('finds $name', (robot) => {
  expect(robotOf(data, robot.id)).toBe(robot);
  expect(robotName(data, robot.id)).toBe(robot.name);
});

test.each(MODES)('finds $title', (mode) => {
  expect(modeOf(data, mode.id)).toBe(mode);
  expect(modeTitle(data, mode.id)).toBe(mode.title);
});

test('an id of another version leads to the first one', () => {
  expect(robotOf(data, 'gone')).toBe(ROBOTS[0]);
  expect(modeOf(data, 'gone')).toBe(MODES[0]);
});

test('what was played with an unknown robot or mode does not get another name', () => {
  expect(robotName(data, 'gone')).toBe('Retired robot');
  expect(modeTitle(data, 'gone')).toBe('gone');
});
