/** One match of a bot, and what a player and a developer want to know about it. */
import type { BotSkill } from '../../src/control/bot';
import { playAgainst, type FoeName, type MatchReport } from '../../src/control/bot/testing';
import { FIELD_SIZE } from '../../src/spec/field';

export interface BotJob {
  readonly robotId: string;
  readonly skill: BotSkill;
  readonly seed: number;
  readonly foe: FoeName | 'nobody' | BotSkill;
  /** Robot of the opponent, if it is another bot. */
  readonly foeRobot: string;
}

export interface BotAnswer {
  readonly job: BotJob;
  readonly points: number;
  readonly trees: number;
  readonly foePoints: number;
  /** Penalties of the bot, by rule. */
  readonly penalties: readonly string[];
  readonly stood: MatchReport['stood'];
  readonly rescues: number;
  /** One of the robots has left the field. */
  readonly hasLeft: boolean;
  /** Milliseconds for each physics step, on average, and the longest ones. */
  readonly cost: number;
  readonly worst: number;
  readonly slowSteps: number;
}

const HALF = FIELD_SIZE / 2;
/** The first seconds are slower, because the program is still being translated. */
const WARM_UP_STEPS = 2400;
const SLOW = 4;

const isSkill = (foe: BotJob['foe']): foe is BotSkill =>
  foe === 'rookie' || foe === 'regular' || foe === 'champion';

export async function play(job: BotJob): Promise<BotAnswer> {
  const { foe, foeRobot, robotId, skill, seed } = job;
  const costs: number[] = [];
  let hasLeft = false;
  const report = await playAgainst({
    robotId,
    skill,
    seed,
    clock: () => performance.now(),
    watch: ({ robots }, _order, cost) => {
      costs.push(cost);
      hasLeft ||= robots.some(
        ({ position: [x, , z] }) => Math.max(Math.abs(x), Math.abs(z)) > HALF,
      );
    },
    ...(foe !== 'nobody' && { foe: isSkill(foe) ? { robotId: foeRobot, skill: foe } : foe }),
  });
  const late = costs.slice(WARM_UP_STEPS);
  return {
    job,
    points: report.bot.total,
    trees: report.bot.trees,
    foePoints: report.foe.total,
    penalties: [...report.log.filter(({ team }) => team === 'red'), ...report.bot.items]
      .filter(({ points }) => points < 0)
      .map(({ rule }) => rule),
    stood: report.stood,
    rescues: report.rescues,
    hasLeft,
    cost: costs.reduce((sum, value) => sum + value, 0) / costs.length,
    worst: Math.max(...late),
    slowSteps: late.filter((cost) => cost > SLOW).length,
  };
}
