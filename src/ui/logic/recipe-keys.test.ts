import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../../robots';
import { recipeKeys } from './recipe-keys';

const keys = (robotId: string, level: 'easy' | 'hard'): string[] =>
  recipeKeys(getRobot(robotId), level).map((step) => step.join(' '));

test('with ready positions the number keys do the work', () => {
  expect(keys('class-bot-plus', 'easy').slice(0, 2)).toEqual(['1 Space 3', '4 Space 3']);
  expect(keys('tree-lifter', 'easy')[1]).toBe('6 Space 1 Space 3');
});

test('by hand the arm goes up and down, and the rollers are turned after they close', () => {
  expect(keys('class-bot-plus', 'hard')[0]).toBe('Q Space E');
  expect(keys('tree-lifter', 'hard')[1]).toBe('Q Space Q Space E');
  expect(keys('roller-tube', 'hard')).toEqual(['Q Space R E', 'Q R E', 'Q R E', 'Q Space E']);
});

test.each(ROBOTS)('$name ends every step with an empty or full hand held high', (robot) => {
  for (const level of ['easy', 'hard'] as const) {
    const steps = recipeKeys(robot, level);
    expect(steps).toHaveLength(robot.recipe.length);
    for (const step of steps) expect(step.at(-1)).toBe(level === 'hard' ? 'E' : '3');
  }
});
