/**
 * Everything that is measured for the stars. A drill is one course. In a drill with situations every
 * choice in every situation is a course of its own, and all new situations together are one more.
 */
import type { Accuracy } from '../../control/autopilot';
import { followPlan } from '../last-seconds/pilot';
import { newSituation } from '../last-seconds/seeded';
import { SITUATIONS } from '../last-seconds/situations';
import { courseOf } from '../last-seconds/worth';
import type { SessionOptions } from '../types';
import { PILOTS } from './pilots';
import type { DrillPilot } from './play-drill';

export interface MeasuredCourse {
  readonly id: string;
  readonly modeId: string;
  /** The seed of a run. */
  seedOf(run: number): number;
  /** So many runs are enough. */
  readonly runs?: number;
  /** What is written down instead of the value of the drill. */
  record?(value: number, options: SessionOptions): number;
  /** `luck` is the number of the run. It gives the driver other mistakes. */
  pilot(options: SessionOptions, accuracy: Accuracy, luck: number): DrillPilot;
}

const RUNS = 16;
const MODE = 'last-seconds';

export const COURSES: readonly MeasuredCourse[] = [
  ...Object.entries(PILOTS)
    .filter(([modeId]) => modeId !== MODE)
    .map(([modeId, pilot]): MeasuredCourse => ({
      id: modeId,
      modeId,
      seedOf: (run) => run,
      pilot: (options, accuracy) => pilot(options, accuracy),
    })),
  ...SITUATIONS.flatMap(({ id, choices }, i) =>
    choices.map(({ id: choice, plan }): MeasuredCourse => ({
      id: courseOf(id, choice),
      modeId: MODE,
      seedOf: () => i + 1,
      runs: RUNS,
      pilot: (options, accuracy, luck) => followPlan(plan, options, accuracy, luck),
    })),
  ),
  {
    id: courseOf('new', 'best'),
    modeId: MODE,
    // After the seeds of the prepared ones.
    seedOf: (run) => SITUATIONS.length + run,
    pilot: (options, accuracy, luck) =>
      followPlan(newSituation(options.seed).choices[0].plan, options, accuracy, luck),
    // Every one has other points. Zero is what the rules promise for the best choice.
    record: (value, { seed }) => value - newSituation(seed).choices[0].points!,
  },
];

export function getCourse(id: string): MeasuredCourse {
  const course = COURSES.find((candidate) => candidate.id === id);
  if (!course) throw new Error(`Unknown course: ${id}`);
  return course;
}
