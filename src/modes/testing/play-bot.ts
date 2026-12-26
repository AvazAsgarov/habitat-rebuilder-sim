/** Plays a match of a bot without a picture: with the same rules, clock and end as in the app. */
import { createBot } from '../../control/bot';
import type { Bot, BotOptions, BotOrder, BotSkill } from '../../control/bot/types';
import { FOES, type Foe, type FoeName } from '../../control/bot/testing';
import type { RuleEvent, TeamScore } from '../../rules/types';
import { headingOf, wrapAngle } from '../../shared/math';
import type { PieceStart, RobotState, WorldState } from '../../sim/types';
import { PhysicsWorld } from '../../sim/world';
import { MATCH_SECONDS } from '../../spec/rules';
import type { PieceKind } from '../../spec/pieces';
import { Session, type WorldFactory } from '../session';
import { watchedWorld } from './watched-world';

export interface MatchOptions extends Pick<BotOptions, 'robotId' | 'skill' | 'seed'> {
  /** Another bot, one of the worst opponents, or nobody. */
  readonly foe?: FoeName | { readonly robotId: string; readonly skill: BotSkill };
  /** Stops the match early. What the bot still holds is forgiven then. */
  readonly seconds?: number;
  /** How many blocks and cones are there at the start; without it all of them. */
  readonly pieces?: Readonly<Record<PieceKind, number>>;
  /** Called after every step of play. */
  readonly watch?: (state: WorldState, order: BotOrder, cost: number) => void;
  /** Tells the time in milliseconds, to measure what the bot costs. */
  readonly clock?: () => number;
}

export interface MatchReport {
  readonly bot: TeamScore;
  /** Null when the bot is alone. */
  readonly foe: TeamScore | null;
  /** Penalties of both teams during play. */
  readonly log: readonly RuleEvent[];
  /** The longest time in which the bot hardly moved, in seconds, and when it began. */
  readonly stood: { readonly seconds: number; readonly since: number };
  readonly rescues: number;
}

/** So that two bots of the same kind do not have the same moods. */
const OTHER_MOODS = 1000;

/** Plays a match in which the bot is red. */
export async function playAgainst({
  robotId,
  skill,
  seed,
  foe,
  seconds = MATCH_SECONDS,
  pieces,
  watch,
  clock = () => 0,
}: MatchOptions): Promise<MatchReport> {
  const script: Foe | null = typeof foe === 'string' ? FOES[foe] : null;
  // Who only follows a script sits in the same robot, and on the chair of a bot.
  const opponent = typeof foe === 'object' ? foe : { robotId, skill };
  let order!: BotOrder;
  let cost = 0;
  let rescues = 0;

  const seat = (options: BotOptions): Bot => {
    if (options.team === 'red') {
      const bot = createBot({ ...options, seed });
      return {
        update(state, dt) {
          const start = clock();
          order = bot.update(state, dt);
          cost = clock() - start;
          if (order.rescue) rescues += 1;
          return order;
        },
      };
    }
    if (!script) return createBot({ ...options, seed: seed + OTHER_MOODS });
    return {
      update: (state) => {
        const [bot, own] = state.robots;
        return { command: script.next(state, own!, bot!), rescue: false };
      },
    };
  };

  const { makeWorld, look } = watchedWorld(fieldFor(script, pieces));
  const session = await Session.create(
    {
      ...{ modeId: foe ? 'bot-match' : 'solo-match', team: 'red', robotId, pilot: { skill } },
      ...{ seed, level: 'easy', treeValue: 140 },
      ...(foe && { opponent }),
    },
    makeWorld,
    seat,
  );
  try {
    let stood = { seconds: 0, since: 0 };
    let from = look();
    while (session.elapsed < seconds) {
      const before = look();
      session.step();
      const state = look();
      // During the countdown the world stands still, and nobody looks at it.
      if (state === before) continue;
      if (hasMoved(from.robots[0]!, state.robots[0]!)) from = state;
      const still = state.time - from.time;
      if (still > stood.seconds) stood = { seconds: still, since: from.time };
      watch?.(state, order, cost);
    }
    session.finish();
    while (!session.isOver) session.step();
    const { events, result } = session.update();
    const { score, opponent } = result!;
    return { bot: score, foe: opponent?.score ?? null, log: events, stood, rescues };
  } finally {
    session.dispose();
  }
}

/** The field of the match, with the opponent where its script wants it. */
const fieldFor =
  (script: Foe | null, counts: MatchOptions['pieces']): WorldFactory =>
  async ({ pieces, robots: [bot, other] }) => {
    const { pose, liesOnItsBack } = script ?? {};
    const world = await PhysicsWorld.create({
      pieces: some(pieces, counts),
      robots: [bot!, ...(other ? [{ ...other, ...(pose && { pose }) }] : [])],
    });
    if (pose && liesOnItsBack) {
      const { x, z } = pose;
      world['robots'][1]!.body.carry({ position: [x, 0.4, z], rotation: [1, 0, 0, 0] }, []);
    }
    return world;
  };

const some = (all: readonly PieceStart[], counts: MatchOptions['pieces']): PieceStart[] => {
  const blocks = all.filter(({ kind }) => kind === 'block').slice(0, counts?.block);
  return [...blocks, ...all.filter(({ kind }) => kind === 'cone').slice(0, counts?.cone)];
};

const hasMoved = (before: RobotState, now: RobotState): boolean =>
  Math.hypot(now.position[0] - before.position[0], now.position[2] - before.position[2]) > 0.03 ||
  Math.abs(wrapAngle(headingOf(now.rotation) - headingOf(before.rotation))) > 0.1;
