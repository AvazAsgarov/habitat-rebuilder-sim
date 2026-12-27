/**
 * Plays matches with bots of every level and shows what came out. The levels themselves are the
 * table in src/control/bot/skills.ts. Without options every level plays alone with every robot, and
 * the averages go into src/control/bot/measured.json and the documents. That needs all levels, all
 * robots and at least 6 seeds. Options after `npm run measure:bot --`:
 *
 *   --seeds 1-4                  the matches to play (default 1-6)
 *   --robots tree-lifter         only these robots, separated by commas
 *   --skills rookie,champion     only these levels
 *   --foe "on the bumper"        an opponent of src/control/bot/testing.ts, or a level for a bot
 *   --pairs                      with a bot as opponent: every robot against every robot
 *   --part 2/3                   only the second third of these matches
 *   --save part.json             keep every single result in a file, and leave the project alone
 *   --join folder                play nothing, but put such files together
 *   --processes 2                matches at the same time (default 1)
 *
 * GitHub plays all of it on many machines: .github/workflows/measure.yml.
 */
import { parseArgs } from 'node:util';
import { BOT_SKILLS } from '../../src/control/bot';
import { ROBOTS } from '../../src/robots';
import { answersFor, areKept, PART_OPTIONS } from '../measure/parts';
import { jobsFor, missingFrom, nameOf } from './jobs';
import type { BotAnswer, BotJob } from './match';
import { describe, reportOn, saveNumbers } from './report';

export async function main(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      seeds: { type: 'string', default: '1-6' },
      robots: { type: 'string', default: ROBOTS.map(({ id }) => id).join() },
      skills: { type: 'string', default: BOT_SKILLS.join() },
      foe: { type: 'string', default: 'nobody' },
      pairs: { type: 'boolean', default: false },
      ...PART_OPTIONS,
      processes: { type: 'string', default: '1' },
    },
  });
  const [robotIds, skills] = [values.robots.split(','), values.skills.split(',')];
  const jobs = jobsFor({ ...values, robotIds, skills });
  const answers = await answersFor<BotJob, BotAnswer>(jobs, values, (answer) =>
    console.log(describe(answer)),
  );
  console.log(`\n${reportOn(answers)}`);
  if (areKept(answers, values)) return;
  // Without an error, whoever joins the parts would take the old numbers for the new ones.
  const missing = values.join ? missingFrom(answers.map(({ job }) => job)) : [];
  if (missing.length > 0) {
    throw new Error(`Nothing saved, ${missing.length} missing, such as ${nameOf(missing[0]!)}`);
  }
  if (await saveNumbers(answers)) console.log('\nThe numbers are in the project now.');
  else if (values.join) throw new Error('Nothing saved: a level or a robot has too few matches');
}
