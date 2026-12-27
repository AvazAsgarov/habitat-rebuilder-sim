/** Turns the answers of all jobs into the numbers of the two files with measurements. */
import type { OverBumper } from '../../src/control/autopilot';
import type { Pace } from '../../src/control/types';
import { getMode } from '../../src/modes';
import { targetsFrom, type DrillRuns } from '../../src/modes/star-targets';
import { getCourse } from '../../src/modes/testing/courses';
import type { Better } from '../../src/progress/types';
import type { MatchAverage, RobotMeasurement } from '../../src/robots/measured';
import type { Answer, DrillJob, MatchJob, MatchNumbers } from './jobs';

const average = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / (values.length || 1);

const rounded = (value: number, digits: number): number => Number(value.toFixed(digits));

export const matchesOf = (
  answers: readonly Answer[],
  robotId: string,
  player: MatchJob['player'],
): MatchNumbers[] =>
  answers
    .flatMap((answer) => ('match' in answer ? [answer] : []))
    .filter(({ job }) => job.robotId === robotId && job.player === player)
    .sort((a, b) => a.job.seed - b.job.seed)
    .map(({ match }) => match);

export function averageOf(
  matches: readonly { readonly points: number; readonly trees: number }[],
): MatchAverage {
  const points = matches.map((match) => match.points);
  return {
    points: rounded(average(points), 0),
    trees: rounded(average(matches.map(({ trees }) => trees)), 1),
    lowest: Math.min(...points),
    highest: Math.max(...points),
  };
}

export function measurementOf(answers: readonly Answer[], robotId: string): RobotMeasurement {
  const expert = matchesOf(answers, robotId, 'expert');
  // The first tree starts in the Starting Plot and not at the containers.
  const built = expert.flatMap((match) => match.built.slice(1));
  const misses = answers.flatMap((answer) =>
    'allowed' in answer && answer.job.robotId === robotId ? [answer.allowed] : [],
  );
  return {
    robotId,
    matches: expert.length,
    expert: averageOf(expert),
    learner: averageOf(matchesOf(answers, robotId, 'learner')),
    secondsPerTree: rounded(average(built.map(({ seconds }) => seconds)), 0),
    tripsPerTree: rounded(average(built.map(({ trips }) => trips)), 1),
    keysPerTree: rounded(average(built.map(({ keys }) => keys)), 0),
    allowedMissMm: Math.min(...misses),
  };
}

/** All ways over the bumper, the safest one first. */
export const WAYS: readonly OverBumper[] = ['slowly', 'briefly', 'fast'];

/** The stars are compared this exactly, in the unit of the drill. */
const EXACT = 0.01;

/**
 * The stars ask for the best way that keeps the load. If not, whoever ignores the slow key would get
 * them for nothing. A way counts when nobody has failed on it, not even the learner. When somebody
 * failed on all of them, it is the safest one.
 */
function bestWay([safest, ...others]: readonly DrillRuns[], better: Better): DrillRuns {
  const three = (way: DrillRuns): number =>
    (better === 'higher' ? 1 : -1) * targetsFrom(way, better, EXACT)[2];
  return others
    .filter(({ expert, learner }) => expert.length > 0 && ![...expert, ...learner].includes(null))
    .reduce((best, way) => (three(way) > three(best) ? way : best), safest!);
}

/** The runs of one robot at one speed that the stars come from. */
export function runsOf(
  answers: readonly Answer[],
  drill: string,
  robotId: string,
  pace: Pace,
): DrillRuns {
  const own = answers
    .flatMap((answer) => ('value' in answer ? [answer] : []))
    .filter(({ job }) => job.drill === drill && job.robotId === robotId && job.pace === pace)
    .sort((a, b) => a.job.seed - b.job.seed);
  const ways = WAYS.map((way) => {
    const of = (player: DrillJob['player']): (number | null)[] =>
      own
        .filter(({ job }) => job.player === player && (job.accuracy.overBumper ?? WAYS[0]) === way)
        .map(({ value }) => (value === null ? null : rounded(value, 2)));
    return { expert: of('expert'), learner: of('learner') };
  });
  return bestWay(ways, getMode(getCourse(drill).modeId).drill!.measure.better);
}
