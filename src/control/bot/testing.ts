/** Whole matches of a bot against opponents that do what a driver likes least. */
import { Referee } from '../../rules';
import type { RuleEvent, TeamScore } from '../../rules/types';
import { clamp, headingOf, wrapAngle } from '../../shared/math';
import { createRandom } from '../../shared/random';
import { fillNursery } from '../../sim';
import {
  IDLE,
  type PieceStart,
  type RobotCommand,
  type RobotStart,
  type RobotState,
  type WorldState,
} from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { START_POSES, type StartPose } from '../../spec/field';
import type { PieceKind } from '../../spec/pieces';
import { createBot } from './index';
import type { BotOptions, BotOrder, BotSkill } from './types';

interface Foe {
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

export interface MatchOptions extends Omit<BotOptions, 'team'> {
  /** Another bot, one of the opponents above, or nobody. */
  readonly foe?: FoeName | { readonly robotId: string; readonly skill: BotSkill };
  readonly seconds?: number;
  /** How many blocks and cones are there at the start; without it all of them. */
  readonly pieces?: Readonly<Record<PieceKind, number>>;
  /** Called after every step. */
  readonly watch?: (state: WorldState, order: BotOrder, seconds: number) => void;
  /** Tells the time in milliseconds, to measure what the bot costs. */
  readonly clock?: () => number;
}

export interface MatchReport {
  readonly bot: TeamScore;
  readonly foe: TeamScore;
  /** Penalties of both teams during play. */
  readonly log: readonly RuleEvent[];
  /** The longest time in which the bot hardly moved, in seconds, and when it began. */
  readonly stood: { readonly seconds: number; readonly since: number };
  readonly rescues: number;
}

/** Plays a match in which the bot is red. */
export async function playAgainst(options: MatchOptions): Promise<MatchReport> {
  const { robotId, skill, seed, foe, seconds = 180, pieces, watch } = options;
  const name = typeof foe === 'string' ? foe : null;
  const rival = typeof foe === 'object' ? foe : null;
  const enemy: Foe | null = name && FOES[name];
  const robots: RobotStart[] = [{ team: 'red', robotId, pose: START_POSES.red }];
  if (foe) {
    const pose = enemy?.pose ?? START_POSES.blue;
    robots.push({ team: 'blue', robotId: rival?.robotId ?? robotId, pose });
  }
  const world = await PhysicsWorld.create({
    pieces: some(fillNursery(createRandom(seed)), pieces),
    robots,
  });
  if (enemy?.pose && enemy.liesOnItsBack) {
    const { x, z } = enemy.pose;
    world['robots'][1]!.body.carry({ position: [x, 0.4, z], rotation: [1, 0, 0, 0] }, []);
  }
  const referee = new Referee({ treeValue: 140 });
  const bot = createBot({ team: 'red', robotId, skill, seed });
  const other = rival && createBot({ ...rival, team: 'blue', seed: seed + 1000 });
  const log: RuleEvent[] = [];
  let rescues = 0;
  let stood = { seconds: 0, since: 0 };
  let state = world.observe();
  let from = state;
  for (let i = 0; i < seconds * world.rate; i++) {
    const [red, blue] = state.robots;
    const start = options.clock?.() ?? 0;
    const order = bot.update(state, 1 / world.rate);
    const cost = (options.clock?.() ?? 0) - start;
    if (order.rescue) {
      world.rescue('red');
      rescues += 1;
    }
    const answer = other?.update(state, 1 / world.rate);
    if (answer?.rescue) world.rescue('blue');
    const command = answer?.command ?? (enemy && enemy.next(state, blue!, red!));
    world.step({ red: order.command, ...(command && { blue: command }) });
    state = world.observe();
    log.push(...referee.update(state));
    if (hasMoved(from.robots[0]!, state.robots[0]!)) from = state;
    const seconds = state.time - from.time;
    if (seconds > stood.seconds) stood = { seconds, since: from.time };
    watch?.(state, order, cost);
  }
  world.switchOff();
  for (let i = 0; i < 2 * world.rate; i++) world.step({});
  state = world.observe();
  const [score, theirs] = [referee.score(state, 'red'), referee.score(state, 'blue')];
  world.dispose();
  return { bot: score, foe: theirs, log, stood, rescues };
}

const some = (all: readonly PieceStart[], counts: MatchOptions['pieces']): PieceStart[] => {
  const blocks = all.filter(({ kind }) => kind === 'block').slice(0, counts?.block);
  return [...blocks, ...all.filter(({ kind }) => kind === 'cone').slice(0, counts?.cone)];
};

const hasMoved = (before: RobotState, now: RobotState): boolean =>
  Math.hypot(now.position[0] - before.position[0], now.position[2] - before.position[2]) > 0.03 ||
  Math.abs(wrapAngle(headingOf(now.rotation) - headingOf(before.rotation))) > 0.1;
