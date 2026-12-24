/** Which matches to play, from the options on the command line. */
import { BOT_SKILLS, type BotSkill } from '../../src/control/bot';
import { FOES } from '../../src/control/bot/testing';
import { getRobot } from '../../src/robots';
import type { BotJob } from './match';

export interface Choice {
  readonly seeds: string;
  readonly robotIds: readonly string[];
  readonly skills: readonly string[];
  readonly foe: string;
  /** Every robot against every robot, and not only against its own kind. */
  readonly pairs: boolean;
  /** Such as 2/3: the second third of the matches. */
  readonly part: string;
}

export const isSkill = (name: string): name is BotSkill =>
  BOT_SKILLS.some((skill) => skill === name);

const isFoe = (name: string): name is BotJob['foe'] =>
  name === 'nobody' || name in FOES || isSkill(name);

/** Fails with a sentence when an option makes no sense: a typing mistake must not cost an hour. */
export function jobsFor({ seeds, robotIds, skills, foe, pairs, part }: Choice): BotJob[] {
  const [first = NaN, last = first] = seeds.split('-').map(Number);
  const [number = NaN, parts = NaN] = part.split('/').map(Number);
  if (!(first <= last)) throw new Error(`These are no seeds: ${seeds}. Try 1-6`);
  if (!(number >= 1 && number <= parts)) throw new Error(`There is no part ${part}. Try 1/3`);
  const known = skills.filter(isSkill);
  if (known.length < skills.length) throw new Error(`Levels are ${BOT_SKILLS.join(', ')}`);
  if (!isFoe(foe)) throw new Error(`Opponents are ${[...Object.keys(FOES), ...BOT_SKILLS].join()}`);
  if (pairs && !isSkill(foe)) throw new Error('--pairs needs a bot: --foe champion');
  for (const robotId of robotIds) getRobot(robotId);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
    .flatMap((seed) =>
      robotIds.flatMap((robotId) =>
        (pairs ? robotIds : [robotId]).flatMap((foeRobot) =>
          known.map((skill): BotJob => ({ robotId, skill, seed, foe, foeRobot })),
        ),
      ),
    )
    .filter((_, i) => i % parts === number - 1);
}
