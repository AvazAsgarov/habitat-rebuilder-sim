import { expect, test } from 'vitest';
import { getRobot, ROBOTS } from './index';
import type { RobotDefinition } from './types';

const joints = (robot: RobotDefinition): number => robot.joints.length;
const drives = ({ motors, servos }: RobotDefinition): number => motors + servos;
const keys = ({ recipe }: RobotDefinition): number => recipe.flatMap(({ press }) => press).length;
const trips = ({ recipe }: RobotDefinition): number =>
  recipe.filter(({ over }) => over === 'container').length;

/** The only robot with the least, or the most, of something. */
const alone = (
  robot: RobotDefinition,
  count: (robot: RobotDefinition) => number,
  most: 1 | -1,
): boolean => ROBOTS.every((other) => other === robot || (count(robot) - count(other)) * most > 0);

const classBot = getRobot('class-bot-plus');

/** What the menu praises or warns of, and why it is true. A new claim needs a line here. */
const CLAIMS: Record<string, (robot: RobotDefinition) => boolean> = {
  'Fewest moving parts to build': (robot) => alone(robot, joints, -1),
  'More moving parts than Class Bot Plus': (robot) => joints(robot) > joints(classBot),
  'No more motors and servos than Class Bot Plus': (robot) => drives(robot) <= drives(classBot),
  'Most motors to buy and to wire': (robot) => alone(robot, ({ motors }) => motors, 1),
  'Fewest keys for one tree': (robot) => alone(robot, keys, -1),
  'One piece in one trip': ({ capacity }) => capacity === 1,
  'If it drops its load, only one piece is lost': ({ capacity }) => capacity === 1,
  'Three trips over the bumper for one tree': (robot) => trips(robot) === 3,
  'A whole tree in one trip': (robot) => robot.capacity === 3 && trips(robot) === 1,
  'Order matters: the cone goes in first': ({ recipe }) =>
    recipe[0]!.over === 'cone' && recipe[1]!.over !== 'container',
};

test.each(ROBOTS)('every strength and weakness of $name is true', (robot) => {
  for (const claim of [...robot.strengths, ...robot.weaknesses]) {
    expect(CLAIMS[claim]?.(robot), claim).toBe(true);
  }
});

test('a warning about one robot is not kept quiet about another', () => {
  const warnings = ROBOTS.flatMap(({ weaknesses }) => weaknesses);
  for (const robot of ROBOTS) {
    const due = warnings.filter((claim) => CLAIMS[claim]!(robot));
    expect(robot.weaknesses, robot.name).toEqual(expect.arrayContaining(due));
  }
});
