/** Says what came out of the matches, and writes the numbers into the project. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { BOT_SKILLS } from '../../src/control/bot';
import { getRobot, ROBOTS } from '../../src/robots';
import { fillIn } from '../measure/table';
import { isSkill } from './jobs';
import type { BotAnswer } from './match';
import { BOT_MARKS, botMeasurementOf, botTable, oddities } from './summary';

const JSON_FILE = 'src/control/bot/measured.json';
const DOCUMENTS = ['docs/robots/robots.md'];
const nameOf = (robotId: string): string => getRobot(robotId).name;

const titleOf = ({ job: { robotId, skill, seed, foe, foeRobot } }: BotAnswer): string =>
  `${robotId}, ${skill} ${seed}${isSkill(foe) ? ` against ${foeRobot}` : ''}`;

export function describe(answer: BotAnswer): string {
  const { job, points, trees, foePoints, penalties, stood, cost, worst, slowSteps } = answer;
  return [
    `${titleOf(answer)}: ${points} points, ${trees} trees`,
    ...(job.foe === 'nobody' ? [] : [`opponent ${foePoints}`]),
    ...(penalties.length > 0 ? [penalties.join(' ')] : []),
    `stood ${stood.seconds.toFixed(1)} s from ${stood.since.toFixed(0)} s`,
    `${cost.toFixed(3)} ms, at most ${worst.toFixed(1)}, ${slowSteps} slow`,
  ].join('; ');
}

/** One section for each kind of opponent. */
export function reportOn(answers: readonly BotAnswer[]): string {
  const foes = [...new Set(answers.map(({ job }) => job.foe))];
  return foes
    .map((foe) => {
      const own = answers.filter(({ job }) => job.foe === foe);
      const skills = BOT_SKILLS.filter((skill) => own.some(({ job }) => job.skill === skill));
      const measured = ROBOTS.filter(({ id }) => own.some(({ job }) => job.robotId === id));
      const table = botTable(
        measured.map(({ id }) => botMeasurementOf(own, id)),
        nameOf,
        skills,
      );
      const odd = own.flatMap((answer) =>
        oddities(answer).map((what) => `- ${titleOf(answer)}: ${what}`),
      );
      const cost = own.reduce((sum, answer) => sum + answer.cost, 0) / own.length;
      return [
        `## Against ${foe}, ${own.length} matches`,
        table,
        `${cost.toFixed(3)} ms for each physics step`,
        `Worth a look: ${odd.length === 0 ? 'nothing' : `\n\n${odd.join('\n')}`}`,
      ].join('\n\n');
    })
    .join('\n\n');
}

/** Fewer matches with a level and a robot say more about luck than about the bot. */
const ENOUGH = 6;

/** Only a full set of matches alone on the field goes into the project: every level and robot. */
export function saveNumbers(answers: readonly BotAnswer[]): boolean {
  const alone = answers.filter(({ job }) => job.foe === 'nobody');
  const counts = ROBOTS.flatMap(({ id }) =>
    BOT_SKILLS.map(
      (skill) => alone.filter(({ job }) => job.robotId === id && job.skill === skill).length,
    ),
  );
  if (counts.some((count) => count < ENOUGH || count !== counts[0])) return false;
  const measured = ROBOTS.map(({ id }) => botMeasurementOf(alone, id));
  writeFileSync(JSON_FILE, `${JSON.stringify(measured, null, 2)}\n`);
  const table = botTable(measured, nameOf);
  for (const file of DOCUMENTS) {
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    const filled = fillIn(text, table, BOT_MARKS);
    if (filled !== text) writeFileSync(file, filled);
  }
  return true;
}
