import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../robots';
import { needsSlowKey } from './slow-bumper';

test('only a whole tree in the claw of Tree Lifter needs the slow key, and not at calm speed', () => {
  const treeLifter = getRobot('tree-lifter');
  expect(needsSlowKey(treeLifter, 3, 'full')).toBe(true);
  expect(needsSlowKey(treeLifter, 3, 'normal')).toBe(true);
  expect(needsSlowKey(treeLifter, 3, 'calm')).toBe(false);
  expect(needsSlowKey(treeLifter, 2, 'full')).toBe(false);
  for (const robot of ROBOTS.filter(({ id }) => id !== 'tree-lifter')) {
    expect(needsSlowKey(robot, robot.capacity, 'full'), robot.name).toBe(false);
  }
});
