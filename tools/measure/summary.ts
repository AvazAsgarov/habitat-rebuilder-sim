/** Turns the answers of all jobs into the numbers of src/robots/measured.json. */
import type { MatchAverage, RobotMeasurement } from '../../src/robots/measured';
import type { Answer, MatchJob, MatchNumbers } from './jobs';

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
