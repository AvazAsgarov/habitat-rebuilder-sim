/** The robots next to each other, one row per question. It marks the best value, never a winner. */
import type { RobotMeasurement } from '../../robots/measured';
import type { RobotDefinition } from '../../robots/types';
import { MAX_CARRIED } from '../../spec/rules';
import { formatCount, formatPoints } from './format';

export interface ComparisonCell {
  readonly text: string;
  /** A second number that belongs to the first one. */
  readonly detail: string | null;
  /** Length of the bar, 0 to 1. */
  readonly share: number;
  readonly best: boolean;
}

export interface ComparisonRow {
  readonly title: string;
  /** What the number means, in one or two short sentences. */
  readonly text: string;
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
  readonly text: string;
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
const points = ({ points, trees }: RobotMeasurement['expert']): Amount => {
  const value = Math.round(points);
  return { value, text: formatPoints(value), detail: formatCount(tenths(trees), 'tree') };
};

const MATCHES: readonly Question<RobotMeasurement>[] = [
  {
    title: 'Points with an expert',
    text: 'Aims exactly and never waits: the most this robot can do.',
    better: 'more',
    read: ({ expert }) => points(expert),
  },
  {
    title: 'Points with a learner',
    text: 'Aims up to 1 cm off and thinks before each key. Close to the expert means: this robot forgives mistakes.',
    better: 'more',
    read: ({ learner }) => points(learner),
  },
];

const ONE_TREE: readonly Question<RobotMeasurement>[] = [
  {
    title: 'Time for a tree',
    text: 'From leaving the containers to the tree. Less is better.',
    better: 'less',
    read: ({ secondsPerTree }) => amount(Math.round(secondsPerTree), (text) => `${text} s`),
  },
  {
    title: 'Trips for a tree',
    text: 'Every trip crosses the bumper twice. Less is better.',
    better: 'less',
    read: ({ tripsPerTree }) => amount(tenths(tripsPerTree), (text) => text),
  },
  {
    title: 'Key presses for a tree',
    text: 'Without driving. Less is better.',
    better: 'less',
    read: ({ keysPerTree }) => whole(keysPerTree),
  },
  {
    title: 'Room for error',
    text: 'How far off it may come down over a block. More is better.',
    better: 'more',
    read: ({ allowedMissMm }) => amount(Math.round(allowedMissMm), (text) => `${text} mm`),
  },
];

const DESIGN: readonly Question<RobotDefinition>[] = [
  {
    title: 'Pieces in one trip',
    text: `The rules allow ${MAX_CARRIED}. More is better.`,
    better: 'more',
    read: ({ capacity }) => whole(capacity),
  },
  {
    title: 'Motors and servos',
    text: 'Each one must be mounted, wired and programmed. Less is better.',
    better: 'less',
    read: ({ motors, servos }) => ({ ...whole(motors + servos), detail: `${motors} + ${servos}` }),
  },
];

export interface Comparison {
  /** Played by the automatic driver. */
  readonly measured: readonly ComparisonRow[];
  /** Known from the design alone. */
  readonly design: readonly ComparisonRow[];
}

export function compareRobots(
  robots: readonly RobotDefinition[],
  measurements: readonly RobotMeasurement[],
): Comparison {
  const known = robots.map((robot) => measurements.find((entry) => entry.robotId === robot.id));
  return {
    // Both drivers on one scale, so that the gap between them can be seen.
    measured: [...rows(MATCHES, known, 'together'), ...rows(ONE_TREE, known, 'each')],
    design: rows(DESIGN, robots, 'each'),
  };
}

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
      text: question.text,
      cells: amounts.map(
        (entry) =>
          entry && {
            text: entry.text,
            detail: entry.detail ?? null,
            share: longest > 0 ? Math.max(0, entry.value) / longest : 0,
            // Where all are the same, nobody is better.
            best: least !== most && entry.value === best,
          },
      ),
    };
  });
}
