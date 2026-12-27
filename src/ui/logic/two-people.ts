/** After a match of two people: what each of them did, and what each can do better. */
import type { AssistLevel, Pace } from '../../control/types';
import type { PenaltyId } from '../../spec/rules';
import { ORDERS } from './advice';
import type { Bill, BillLine } from './bill';
import type { Job } from './crew-calls';
import { LEVEL_NAMES, speedName } from './names';

interface PlayedWith {
  readonly level: AssistLevel;
  /** Full pace if it is missing. */
  readonly pace?: Pace;
}

/** The help of each of two friends. Their speeds only if they differ: then the score needs them. */
export function helpAndSpeed(one: PlayedWith, other: PlayedWith): [string, string] {
  const paces = [one.pace ?? 'full', other.pace ?? 'full'] as const;
  const words = ({ level }: PlayedWith, pace: Pace): string =>
    paces[0] === paces[1] ? LEVEL_NAMES[level] : `${LEVEL_NAMES[level]}, ${speedName(pace)}`;
  return [words(one, paces[0]), words(other, paces[1])];
}

/** Everything that cost points, the costliest first. */
export const lossesOf = ({ play, end }: Bill): BillLine[] =>
  [...play, ...end].sort((a, b) => a.sum - b.sum);

/** Whose hands it was: the wheels, or the arm and the claw. */
const JOB_OF: Readonly<Record<PenaltyId, Job>> = {
  'P-CROSS': 'driver',
  'P-TOUCH': 'driver',
  'P-HIT': 'driver',
  'P-WALL': 'operator',
  'P-TREE': 'operator',
  'P-LOOSE': 'operator',
  'P-HELD': 'operator',
  'P-CARRY': 'operator',
  'P-FIELD': 'operator',
};

export interface JobWord {
  readonly job: Job;
  readonly text: string;
  /** What it cost, negative. 0 for good work. */
  readonly points: number;
}

const CLEAN: Record<Job, string> = { driver: 'Clean driving', operator: 'Clean building' };

/** One word for each of the two who shared the robot. */
export function jobWords(bill: Bill): JobWord[] {
  return (['driver', 'operator'] as const).map((job) => {
    const worst = lossesOf(bill).find(({ rule }) => JOB_OF[rule.id as PenaltyId] === job);
    return worst
      ? { job, text: ORDERS[worst.rule.id as PenaltyId], points: worst.sum }
      : { job, text: CLEAN[job], points: 0 };
  });
}
