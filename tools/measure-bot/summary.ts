/** Turns the matches into the numbers of src/control/bot/measured.json, and into a table. */
import { BOT_SKILLS, type BotSkill } from '../../src/control/bot';
import type { BotMeasurement } from '../../src/control/bot/measured';
import { averageOf } from '../measure/summary';
import { marksFor, spread, tableOf } from '../measure/table';
import type { BotAnswer } from './match';

export const BOT_MARKS = marksFor('measured-bot');

export function botMeasurementOf(answers: readonly BotAnswer[], robotId: string): BotMeasurement {
  const [rookie, regular, champion] = BOT_SKILLS.map((skill) =>
    averageOf(answers.filter(({ job }) => job.robotId === robotId && job.skill === skill)),
  );
  return { robotId, rookie: rookie!, regular: regular!, champion: champion! };
}

const titled = (word: string): string => word[0]!.toUpperCase() + word.slice(1);

const rowsFor = (skill: BotSkill) => [
  [`Points, ${titled(skill)}`, (numbers: BotMeasurement) => spread(numbers[skill])] as const,
  [`Trees, ${titled(skill)}`, (numbers: BotMeasurement) => numbers[skill].trees] as const,
];

export const botTable = (
  measured: readonly BotMeasurement[],
  nameOf: (robotId: string) => string,
  skills: readonly BotSkill[] = BOT_SKILLS,
): string => tableOf('Bot', skills.flatMap(rowsFor), measured, nameOf);

/** A player would think that a bot which stands for so many seconds has crashed. */
const LONG = 15;

/** What a person should look at, in words. */
export function oddities({ penalties, stood, rescues, hasLeft, slowSteps }: BotAnswer): string[] {
  const hits = penalties.filter((rule) => rule === 'P-HIT').length;
  return [
    ...(stood.seconds > LONG
      ? [`stood ${stood.seconds.toFixed(0)} s from ${stood.since.toFixed(0)} s`]
      : []),
    ...(rescues > 0 ? [`${rescues} x rescued`] : []),
    ...(hits > 0 ? [`${hits} x hit the other robot`] : []),
    ...(hasLeft ? ['a robot left the field'] : []),
    ...(slowSteps > 0 ? [`${slowSteps} steps over 4 ms`] : []),
  ];
}
