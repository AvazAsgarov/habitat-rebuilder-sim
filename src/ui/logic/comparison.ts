/**
 * The robots next to each other, one row per question. It marks the best value, never a winner, and
 * only where it was measured and the difference is clear.
 */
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
  readonly mark: 'Best' | 'Best if allowed' | null;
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
  /** Lowest and highest value of all matches, if they differ from match to match. */
  readonly spread?: readonly [lowest: number, highest: number];
}

interface Question<T> {
  readonly title: string;
  readonly text?: string;
  readonly better: 'more' | 'less';
  /** What a team can read off the design is no contest, so nobody is the best in it. */
  readonly isMeasured: boolean;
  read(from: T): Amount;
}

/** One digit after the point where it says something: 3.97 trees are 4, 1.84 are 1.8. */
const tenths = (value: number): number => Math.round(value * 10) / 10;
const whole = (value: number): Amount => amount(Math.round(value), (text) => text);
const amount = (value: number, words: (text: string) => string): Amount => ({
  value,
  text: words(String(value)),
});
const points = ({ points, trees, lowest, highest }: RobotMeasurement['expert']): Amount => {
  const value = Math.round(points);
  const ends = [lowest, highest].map((total) => formatPoints(Math.round(total)));
  const detail = [formatCount(tenths(trees), 'tree')];
  if (ends[0] !== ends[1]) detail.push(`${ends[0]} to ${ends[1]}`);
  return {
    value,
    text: formatPoints(value),
    detail: detail.join(', '),
    spread: [lowest, highest],
  };
};

const MATCHES: readonly Question<RobotMeasurement>[] = [
  {
    title: 'Points with an expert',
    text: 'Perfect aim, no waiting.',
    better: 'more',
    isMeasured: true,
    read: ({ expert }) => points(expert),
  },
  {
    title: 'Points with a learner',
    text: 'Aims up to 1 cm off, thinks before each key.',
    better: 'more',
    isMeasured: true,
    read: ({ learner }) => points(learner),
  },
];

const TIME: Question<RobotMeasurement> = {
  title: 'Time for a tree',
  better: 'less',
  isMeasured: true,
  read: ({ secondsPerTree }) => amount(Math.round(secondsPerTree), (text) => `${text} s`),
};
const TRIPS: Question<RobotMeasurement> = {
  title: 'Trips for a tree',
  better: 'less',
  isMeasured: true,
  read: ({ tripsPerTree }) => amount(tenths(tripsPerTree), (text) => text),
};
const PRESSES: Question<RobotMeasurement> = {
  title: 'Keys for a tree',
  better: 'less',
  isMeasured: true,
  read: ({ keysPerTree }) => whole(keysPerTree),
};
const ROOM: Question<RobotMeasurement> = {
  title: 'Room for error',
  text: 'How far off it can still grip a block.',
  better: 'more',
  isMeasured: true,
  read: ({ allowedMissMm }) => amount(Math.round(allowedMissMm), (text) => `${text} mm`),
};

const LOAD: Question<RobotDefinition> = {
  title: 'Pieces in one trip',
  text: `The rules allow ${MAX_CARRIED}.`,
  better: 'more',
  isMeasured: false,
  read: ({ capacity }) => whole(capacity),
};

const DRIVES: Question<RobotDefinition> = {
  title: 'Motors and servos',
  better: 'less',
  isMeasured: false,
  read: ({ motors, servos }) => ({ ...whole(motors + servos), detail: `${motors} + ${servos}` }),
};

/** Every row of the table. As long as nothing is measured, only what the designs say. */
export function compareRobots(
  robots: readonly RobotDefinition[],
  measurements: readonly RobotMeasurement[],
): ComparisonRow[] {
  const known = robots.map((robot) => measurements.find((entry) => entry.robotId === robot.id));
  const isMeasured = measurements.length > 0;
  const rows = <T>(
    questions: readonly Question<T>[],
    from: readonly (T | undefined)[],
    scale: Scale,
  ): ComparisonRow[] => rowsOf(questions, from, robots, scale);
  return [
    // Both drivers on one scale, so that the gap between them can be seen.
    ...(isMeasured ? rows(MATCHES, known, 'together') : []),
    ...rows([LOAD], robots, 'each'),
    ...(isMeasured ? rows([TIME, TRIPS, PRESSES, ROOM], known, 'each') : []),
    ...rows([DRIVES], robots, 'each'),
  ];
}

/** Points and keys are drawn on one scale, or each row on its own. */
type Scale = 'together' | 'each';

/**
 * Two robots whose matches overlap are about as good, so neither is the best. Where all are the same,
 * nobody is better.
 */
function isBest<T>(
  entry: Amount,
  { better, isMeasured }: Question<T>,
  amounts: readonly (Amount | null)[],
): boolean {
  const others = amounts.filter(
    (other) => other !== null && other.value !== entry.value,
  ) as Amount[];
  const beats = (other: Amount): boolean => {
    const [low, high] = entry.spread ?? [entry.value, entry.value];
    const [otherLow, otherHigh] = other.spread ?? [other.value, other.value];
    return better === 'more' ? low > otherHigh : high < otherLow;
  };
  return isMeasured && others.length > 0 && others.every(beats);
}

/** A robot that may turn out to be forbidden never is simply the best. */
const markFor = ({ stacksInNursery }: RobotDefinition): ComparisonCell['mark'] =>
  stacksInNursery ? 'Best if allowed' : 'Best';

const ofMost = (value: number, most: number): number => (most > 0 ? Math.max(0, value) / most : 0);
/** Half as much of something bad gives twice the bar. */
const ofLeast = (value: number, least: number): number => (value > 0 ? least / value : 1);

function rowsOf<T>(
  questions: readonly Question<T>[],
  from: readonly (T | undefined)[],
  robots: readonly RobotDefinition[],
  scale: Scale,
): ComparisonRow[] {
  const answers = questions.map((question) => ({
    question,
    amounts: from.map((source) => (source === undefined ? null : question.read(source))),
  }));
  const valuesOf = (amounts: readonly (Amount | null)[]): number[] =>
    amounts.flatMap((entry) => entry?.value ?? []);
  const overall = Math.max(...answers.flatMap(({ amounts }) => valuesOf(amounts)));
  return answers.map(({ question, amounts }) => {
    const values = valuesOf(amounts);
    const [least, most] = [Math.min(...values), Math.max(...values)];
    const longest = scale === 'together' ? overall : most;
    return {
      title: question.title,
      text: question.text ?? null,
      cells: amounts.map(
        (entry, index) =>
          entry && {
            text: entry.text,
            detail: entry.detail ?? null,
            share:
              question.better === 'more'
                ? ofMost(entry.value, longest)
                : ofLeast(entry.value, least),
            mark: isBest(entry, question, amounts) ? markFor(robots[index]!) : null,
          },
      ),
    };
  });
}
