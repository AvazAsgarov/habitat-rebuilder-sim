/** The conclusions on the page about the robots have to stay true after the next measurement. */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { getRobot } from '../../src/robots';
import { MEASURED, type RobotMeasurement } from '../../src/robots/measured';
import { END_MARK, markdownTable, START_MARK } from './table';

const page = readFileSync('docs/robots/robots.md', 'utf8').replaceAll('\r\n', '\n');
const conclusions = page.split('### What came out\n')[1]!.split('\n## ')[0]!;

type Read = (numbers: RobotMeasurement) => number;

const of = (id: string): RobotMeasurement => MEASURED.find(({ robotId }) => robotId === id)!;
const [arm, lifter, tube] = ['class-bot-plus', 'tree-lifter', 'roller-tube'].map(of) as [
  RobotMeasurement,
  RobotMeasurement,
  RobotMeasurement,
];
const hasMost = (one: RobotMeasurement, read: Read): boolean =>
  MEASURED.every((other) => other === one || read(other) < read(one));
const hasLeast = (one: RobotMeasurement, read: Read): boolean => hasMost(one, (n) => -read(n));

const lostByLearner: Read = ({ expert, learner }) => expert.points - learner.points;

test.each<[string, boolean]>([
  [
    'It needs the most trips and the most time for a tree, and it gets the fewest points.',
    hasMost(arm, (n) => n.tripsPerTree) &&
      hasMost(arm, (n) => n.secondsPerTree) &&
      hasLeast(arm, (n) => n.expert.points) &&
      hasLeast(arm, (n) => n.learner.points),
  ],
  [
    'with both drivers its matches differ the least.',
    hasLeast(arm, ({ expert }) => expert.highest - expert.lowest) &&
      hasLeast(arm, ({ learner }) => learner.highest - learner.lowest),
  ],
  [
    'It needs a single trip for a tree, and the exact driver gets the most points with it.',
    lifter.tripsPerTree === 1 && hasMost(lifter, (n) => n.expert.points),
  ],
  [
    'no other robot loses so many points in the hands of the learner.',
    hasMost(lifter, lostByLearner),
  ],
  [
    'its hand may miss a piece by no less than the hand of Class Bot Plus.',
    lifter.allowedMissMm >= arm.allowedMissMm,
  ],
  ['Tree Lifter is faster.', lifter.secondsPerTree < tube.secondsPerTree],
  ['Roller Tube needs the fewest keys.', hasLeast(tube, (n) => n.keysPerTree)],
  ['the loaded tube forgives the smallest miss.', hasLeast(tube, (n) => n.allowedMissMm)],
])('the page says it, and the numbers agree: %s', (sentence, isTrue) => {
  expect(conclusions).toContain(sentence);
  expect(isTrue).toBe(true);
});

test('numbers stand in the table only, where the measurement writes them', () => {
  expect(conclusions).not.toMatch(/\d/);
});

test.each(['README.md', 'docs/robots/robots.md'])(
  'the table in %s shows the last numbers',
  (file) => {
    const table = markdownTable(MEASURED, (id) => getRobot(id).name);
    const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    expect(text).toContain(`${START_MARK}\n\n${table}\n\n${END_MARK}`);
  },
);
