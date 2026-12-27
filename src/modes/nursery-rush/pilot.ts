import type { Accuracy } from '../../control/autopilot';
import { BotDriver } from '../../control/bot/driver';
import { SKILL_LEVELS } from '../../control/bot/skills';
import type { SessionOptions } from '../types';

/** The rival has the seed of the match. The same mistakes on both sides would be no race. */
const OTHER_SEED = 1000;

/**
 * An automatic driver for this drill. It plays like a bot, because it has to see the other robot,
 * but with the aim and the pauses of our learner or exact driver and at the speed of the player.
 */
export const nurseryRushPilot = (
  { robotId, team, seed, pace = 'full' }: SessionOptions,
  accuracy: Accuracy,
): BotDriver =>
  new BotDriver({
    robotId,
    team,
    seed: seed + OTHER_SEED,
    pace,
    level: { ...SKILL_LEVELS.champion, ...accuracy },
  });
