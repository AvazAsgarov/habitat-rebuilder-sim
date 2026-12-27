/** Which matches to play, from the options on the command line. */
import { BOT_SKILLS, type BotSkill } from '../../src/control/bot';
import { FOES } from '../../src/control/bot/testing';
import { getRobot, ROBOTS } from '../../src/robots';
import { seedsOf } from '../measure/parts';
import type { BotJob } from './match';

export interface Choice {
  readonly seeds: string;
  readonly robotIds: readonly string[];
  readonly skills: readonly string[];
  readonly foe: string;
  /** Every robot against every robot, and not only against its own kind. */
  readonly pairs: boolean;
}

export const isSkill = (name: string): name is BotSkill =>
  BOT_SKILLS.some((skill) => skill === name);

const isFoe = (name: string): name is BotJob['foe'] =>
  name === 'nobody' || name in FOES || isSkill(name);

/** Fails with a sentence when an option makes no sense: a typing mistake must not cost an hour. */
export function jobsFor({ seeds, robotIds, skills, foe, pairs }: Choice): BotJob[] {
  const known = skills.filter(isSkill);
  if (known.length < skills.length) throw new Error(`Levels are ${BOT_SKILLS.join(', ')}`);
  if (!isFoe(foe)) throw new Error(`Opponents are ${[...Object.keys(FOES), ...BOT_SKILLS].join()}`);
  if (pairs && !isSkill(foe)) throw new Error('--pairs needs a bot: --foe champion');
  for (const robotId of robotIds) getRobot(robotId);
  return seedsOf(seeds).flatMap((seed) =>
    robotIds.flatMap((robotId) =>
      (pairs ? robotIds : [robotId]).flatMap((foeRobot) =>
        known.map((skill): BotJob => ({ robotId, skill, seed, foe, foeRobot })),
      ),
    ),
  );
}

const setOf = ({ skill, foe }: BotJob): string => `${skill} against ${foe}`;
export const nameOf = (job: BotJob): string =>
  `${job.robotId}, ${setOf(job)} with ${job.foeRobot}, match ${job.seed}`;

/** Matches that are not there, although others of the same set are: a part of them got lost. */
export function missingFrom(played: readonly BotJob[]): BotJob[] {
  const names = new Set(played.map(nameOf));
  return [...new Set(played.map(setOf))]
    .flatMap((name) => {
      const set = played.filter((job) => setOf(job) === name);
      const seeds = set.map(({ seed }) => seed);
      return jobsFor({
        seeds: `${Math.min(...seeds)}-${Math.max(...seeds)}`,
        robotIds: ROBOTS.map(({ id }) => id),
        skills: [set[0]!.skill],
        foe: set[0]!.foe,
        pairs: set.some(({ robotId, foeRobot }) => robotId !== foeRobot),
      });
    })
    .filter((job) => !names.has(nameOf(job)));
}
