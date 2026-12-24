/** The robots next to each other, one row per question. It marks the best value, never a winner. */
import type { RobotMeasurement } from '../../robots/measured';
import type { RobotDefinition } from '../../robots/types';
import { MAX_CARRIED } from '../../spec/rules';
import { formatCount, formatPoints } from './format';

export interface ComparisonCell {
  readonly text: string;
  /** A second number that belongs to the first one. */
  readonly detail: string | null;
  /** Length of the bar, 0 to 1. A longer one is always better, also where less is better. */
  readonly share: number;
  readonly best: boolean;
}

export interface ComparisonRow {
  readonly title: string;
  /** What the number means, where the title does not say it. */
  readonly text: string | null;
  /** In the order of the robots; null where nothing has been measured yet. */
  readonly cells: readonly (ComparisonCell | null)[];
}

interface Amount {
  readonly value: number;
  readonly text: string;
  readonly detail?: string;
}

interface Question<T> {
  readonly title: string;
  readonly text?: string;
  readonly better: 'more' | 'less';
  read(from: T): Amount;
}

/** One digit after the point where it says something: 3.97 trees are 4, 1.84 are 1.8. */
const tenths = (value: number): number => Math.round(value * 10) / 10;
const whole = (value: number): Amount => amount(Math.round(value), (text) => text);
const amount = (value: number, words: (text: string) => string): Amount => ({
  value,
  text: words(String(value)),
});
/** The spread tells how sure the average is: two robots whose spreads overlap are about as good. */
const points = ({ points, trees, lowest, highest }: RobotMeasurement['expert']): Amount => {
  const value = Math.round(points);
  const spread = [lowest, highest].map((total) => formatPoints(Math.round(total)));
  const detail = [formatCount(tenths(trees), 'tree')];
  if (spread[0] !== spread[1]) detail.push(`${spread[0]} to ${spread[1]}`);
  return { value, text: formatPoints(value), detail: detail.join(', ') };
};

const MATCHES: readonly Question<RobotMeasurement>[] = [
  {
    title: 'Points with an expert',
    text: 'Perfect aim, no waiting.',
    better: 'more',
    read: ({ expert }) => points(expert),
  },
  {
    title: 'Points with a learner',
    text: 'Aims up to 1 cm off, thinks before each key.',
    better: 'more',
    read: ({ learner }) => points(learner),
  },
];

const TIME: Question<RobotMeasurement> = {
  title: 'Time for a tree',
  better: 'less',
  read: ({ secondsPerTree }) => amount(Math.round(secondsPerTree), (text) => `${text} s`),
};
const TRIPS: Question<RobotMeasurement> = {
  title: 'Trips for a tree',
  better: 'less',
  read: ({ tripsPerTree }) => amount(tenths(tripsPerTree), (text) => text),
};
const PRESSES: Question<RobotMeasurement> = {
  title: 'Keys for a tree',
  better: 'less',
  read: ({ keysPerTree }) => whole(keysPerTree),
};
const ROOM: Question<RobotMeasurement> = {
  title: 'Room for error',
  text: 'How far off it can still grip a block.',
  better: 'more',
  read: ({ allowedMissMm }) => amount(Math.round(allowedMissMm), (text) => `${text} mm`),
};

const LOAD: Question<RobotDefinition> = {
  title: 'Pieces in one trip',
  text: `The rules allow ${MAX_CARRIED}.`,
  better: 'more',
  read: ({ capacity }) => whole(capacity),
};

const DRIVES: Question<RobotDefinition> = {
  title: 'Motors and servos',
  better: 'less',
  read: ({ motors, servos }) => ({ ...whole(motors + servos), detail: `${motors} + ${servos}` }),
};

export interface Comparison {
  /** Every row. As long as nothing is measured, only what the designs say. */
  readonly table: readonly ComparisonRow[];
  /** The few rows that describe one robot. */
  readonly profile: readonly ComparisonRow[];
}

export function compareRobots(
  robots: readonly RobotDefinition[],
  measurements: readonly RobotMeasurement[],
): Comparison {
  const known = robots.map((robot) => measurements.find((entry) => entry.robotId === robot.id));
  const load = rows([LOAD], robots, 'each');
  const design = rows([DRIVES], robots, 'each');
  const isMeasured = measurements.length > 0;
  return {
    table: [
      // Both drivers on one scale, so that the gap between them can be seen.
      ...(isMeasured ? rows(MATCHES, known, 'together') : []),
      ...load,
      ...(isMeasured ? rows([TIME, TRIPS, PRESSES, ROOM], known, 'each') : []),
      ...design,
    ],
    profile: [
      ...load,
      ...(isMeasured ? rows([TIME, PRESSES, ROOM], known, 'each') : []),
      ...design,
    ],
  };
}

const ofMost = (value: number, most: number): number => (most > 0 ? Math.max(0, value) / most : 0);
/** Half as much of something bad gives twice the bar. */
const ofLeast = (value: number, least: number): number => (value > 0 ? least / value : 1);

function rows<T>(
  questions: readonly Question<T>[],
  robots: readonly (T | undefined)[],
  scale: 'together' | 'each',
): ComparisonRow[] {
  const answers = questions.map((question) => ({
    question,
    amounts: robots.map((robot) => (robot === undefined ? null : question.read(robot))),
  }));
  const valuesOf = (amounts: readonly (Amount | null)[]): number[] =>
    amounts.flatMap((entry) => entry?.value ?? []);
  const overall = Math.max(...answers.flatMap(({ amounts }) => valuesOf(amounts)));
  return answers.map(({ question, amounts }) => {
    const values = valuesOf(amounts);
    const [least, most] = [Math.min(...values), Math.max(...values)];
    const longest = scale === 'together' ? overall : most;
    const best = question.better === 'more' ? most : least;
    return {
      title: question.title,
      text: question.text ?? null,
      cells: amounts.map(
        (entry) =>
          entry && {
            text: entry.text,
            detail: entry.detail ?? null,
            share:
              question.better === 'more'
                ? ofMost(entry.value, longest)
                : ofLeast(entry.value, least),
            // Where all are the same, nobody is better.
            best: least !== most && entry.value === best,
          },
      ),
    };
  });
}
