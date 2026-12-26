import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from '../../robots';
import { toolPointIn } from '../../robots/placing';
import { CONE } from '../../spec/pieces';
import { aiming } from './aiming';

test('with help the ring shows the place and the keys find the height', () => {
  for (const robot of ROBOTS) {
    for (const level of ['easy', 'medium'] as const) {
      const { intro, steps } = aiming(robot, level);
      expect(intro).toContain('ring');
      expect(steps).toEqual([]);
    }
  }
});

test('on Hard a hand that swings forward has to stop early', () => {
  const places = (id: string) => aiming(getRobot(id), 'hard').steps.map(({ place }) => place);
  expect(places('class-bot-plus')[0]).toBe('Stop right above a block');
  expect(places('tree-lifter')[0]).toBe('Stop about 4 cm short of a cone');
  expect(places('roller-tube')[3]).toBe(
    'Stop about 4 cm short of the middle of one half of a container',
  );
  // A match starts higher than that, with every robot.
  for (const robot of ROBOTS) {
    expect(toolPointIn(robot, 'start')[1]).toBeGreaterThan(CONE.height + 0.05);
    expect(aiming(robot, 'hard').intro).toContain(
      'Hold Q first, until the hand is 3 cm higher than a cone',
    );
  }
});

test('on Hard every way down says what to look for', () => {
  const heights = (id: string) => aiming(getRobot(id), 'hard').steps.map(({ height }) => height);
  expect(heights('class-bot-plus').slice(0, 2)).toEqual([
    'Go down until the hand almost touches the floor',
    'Go down until the hand almost touches the bottom, later up until it is clear of your pieces',
  ]);
  expect(heights('class-bot-plus')[4]).toBe('Go down until the hand is 4 cm above the floor');
  expect(heights('tree-lifter')[1]).toBe(
    'Go down until the cone almost touches the block below, later down until the hand almost touches the floor',
  );
  for (const robot of ROBOTS)
    for (const text of heights(robot.id)) expect(text).toMatch(/^Go down/);
});
