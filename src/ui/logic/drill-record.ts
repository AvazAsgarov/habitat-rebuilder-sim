/** The best run of a drill with one robot, at any speed: the run says at which. */
import { situationStars, type Situations } from '../../modes';
import { isOutdated, type BestRun, type Course } from '../../progress';

/** A run of an older version counts only until there is one of this version. */
export function drillRecord(
  runs: readonly BestRun[],
  modeId: string,
  robotId: string,
): BestRun | null {
  const own = runs.filter((run) => run.modeId === modeId && run.robotId === robotId);
  const present = own.filter((run) => !isOutdated(run));
  return (present.length > 0 ? present : own).reduce<BestRun | null>(
    (best, run) => (best && !isBetter(run, best) ? best : run),
    null,
  );
}

const isBetter = (run: BestRun, other: BestRun): boolean =>
  run.better === 'higher' ? run.value > other.value : run.value < other.value;

/** "14 of 24 stars": all prepared situations together, with this robot at any speed. */
export function starSum(
  situations: Situations,
  runs: readonly BestRun[],
  course: Pick<Course, 'modeId' | 'robotId'>,
): string {
  const stars = situationStars(situations, runs, course);
  return `${stars.reduce<number>((sum, one) => sum + one, 0)} of ${3 * stars.length} stars`;
}
