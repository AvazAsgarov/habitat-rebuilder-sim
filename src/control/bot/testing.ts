/** Opponents that do what a driver likes least. */
import { clamp, headingOf, wrapAngle } from '../../shared/math';
import { IDLE, type RobotCommand, type RobotState, type WorldState } from '../../sim/types';
import type { StartPose } from '../../spec/field';

export interface Foe {
  /** Where it starts, if not in its Starting Plot. */
  readonly pose?: StartPose;
  readonly liesOnItsBack?: true;
  next(state: WorldState, own: RobotState, bot: RobotState): RobotCommand;
}

const LOOKS_AT_CONTAINERS = Math.PI / 2;

/** Turns towards the other robot and drives into it. */
function chase(own: RobotState, bot: RobotState, power: number): RobotCommand {
  const [dx, dz] = [bot.position[0] - own.position[0], bot.position[2] - own.position[2]];
  const error = wrapAngle(Math.atan2(-dz, dx) - headingOf(own.rotation));
  return { ...IDLE, forward: Math.abs(error) < 0.5 ? power : 0, turn: clamp(error, -0.4, 0.4) };
}

/**
 * The bot is red in these matches, so its containers and its lane are on the right. These opponents
 * give the motors their orders directly, without the programs that help a player. So a fall of one of
 * them says nothing about a robot that is driven with keys.
 */
export const FOES = {
  /** Stands on the bumper, in front of the bot's containers. */
  'on the bumper': {
    pose: { x: 1.2, z: 0.14, heading: LOOKS_AT_CONTAINERS },
    next: () => IDLE,
  },
  /** Parks at the bot's containers. */
  'at the containers': {
    pose: { x: 1.15, z: -1.2, heading: LOOKS_AT_CONTAINERS },
    next: () => IDLE,
  },
  /** Has fallen over in the bot's lane, and nobody lifts it. */
  'on its back': {
    pose: { x: 1.3, z: 0.6, heading: LOOKS_AT_CONTAINERS },
    liesOnItsBack: true,
    next: () => IDLE,
  },
  /** Drives into the nursery and then in circles. */
  'in circles': {
    next: ({ time }) => {
      if (time < 0.33) return { ...IDLE, turn: -0.5 };
      return time < 1.5 ? { ...IDLE, forward: 0.8 } : { ...IDLE, forward: 0.45, turn: 0.2 };
    },
  },
  /** Pushes the bot all the time. */
  pushes: { next: (_, own, bot) => chase(own, bot, 0.6) },
  /** Rams the bot for some seconds, again and again. */
  rams: {
    next: ({ time }, own, bot) => {
      const phase = time % 20;
      if (phase < 8) return chase(own, bot, 1);
      return { ...IDLE, forward: phase < 10 ? -0.4 : 0 };
    },
  },
} as const satisfies Record<string, Foe>;
export type FoeName = keyof typeof FOES;
