/** Plays a real match for the camera: the same session as in the simulator, without the clock on the wall. */
import { Autopilot, EXPERT, LEARNER, type Accuracy } from '../../../src/control/autopilot';
import { createBot } from '../../../src/control/bot';
import type { Bot, BotOrder, BotSkill } from '../../../src/control/bot/types';
import type { Action, Pace, PlayerInput } from '../../../src/control/types';
import { getMode, Session } from '../../../src/modes';
import { PILOTS } from '../../../src/modes/testing/pilots';
import type { DrillPilot } from '../../../src/modes/testing/play-drill';
import type { Review } from '../../../src/modes/clips';
import type {
  DrillResult,
  OpponentOptions,
  SessionOptions,
  SessionUpdate,
} from '../../../src/modes/types';
import { getRobot } from '../../../src/robots';
import { createWorld } from '../../../src/sim';
import { IDLE, type World, type WorldSetup, type WorldState } from '../../../src/sim/types';
import type { Vec2 } from '../../../src/shared/math';
import type { Team } from '../../../src/spec/field';
import { MATCH_SECONDS, type RuleId } from '../../../src/spec/rules';
import { Collector } from './collector';

export interface Game {
  readonly robot: string;
  readonly seed: number;
  /** The other robot in a full match. Without it the film shows a solo match. */
  readonly foe?: Foe;
  /** Keys that a person would hold, from second to second. Without it a driver plays by itself. */
  readonly keys?: readonly (readonly [from: number, to: number, held: Action])[];
  /** Who drives the blue robot in a full match, and how the driver of a solo match does it. */
  readonly skill?: BotSkill | keyof typeof DRIVERS;
  /** How fast the robot of a solo match drives. Full speed without it. */
  readonly pace?: Pace;
  /** The driver builds no trees: it sets one block after the other down at these places. */
  readonly collects?: readonly Vec2[];
  /** A way to play from src/modes. Without it a match with a clock. */
  readonly mode?: string;
  /** Who drove the best run of this drill so far. It drives along as a robot of glass. */
  readonly best?: { readonly seed: number; readonly skill: keyof typeof DRIVERS };
  /**
   * The player brings this many trees and takes time between them, as people do. The way to the
   * last tree begins 32 seconds before the end, so that it lands when the clock is nearly out.
   */
  readonly trees?: number;
  /** What has to happen in it. The plan looks for a seed with which it does, from `seed` on. */
  readonly seek?: Wish;
}

interface Foe {
  readonly robot: string;
  readonly skill: BotSkill;
  /** The match takes it for a friend at the same keyboard, so the picture has two halves. */
  readonly isFriend?: true;
}

export type Wish =
  /** The last tree of the blue robot wins the match in the last seconds. */
  | 'late win'
  /** Both robots finish their tree with this number within two seconds of each other. */
  | { readonly together: number }
  /** The blue robot runs into the other one, and nothing else happens before. */
  | 'a hit'
  /** This rule costs the blue robot points within so many seconds. */
  | { readonly rule: RuleId; readonly within: number }
  /**
   * So many trees of the blue robot within so many seconds. With `twoColours` the blocks of the
   * first one differ: two of the same colour look like one thick block.
   */
  | { readonly trees: number; readonly within: number; readonly twoColours?: true };

/** How well the driver of a solo match aims, and how long it thinks before a key. */
const DRIVERS = {
  learner: LEARNER,
  /** Shows how it is done: exactly, but slowly enough for others to follow. */
  teacher: { aim: 0, pause: 0.2 },
} satisfies Record<string, Accuracy>;

const LAST_TRIP = MATCH_SECONDS - 32;
const NO_KEYS: PlayerInput = { held: new Set(), pressed: new Set() };

/**
 * A bot in the seat of the player. It takes a rest after each tree, until it is time for the next
 * trip, and its own clock rests too.
 */
class Seat implements Bot {
  /** What a person would have pressed for the last order, without the keys for driving. */
  keys: PlayerInput = NO_KEYS;
  private done = 0;
  private rested = 0;
  private last: BotOrder | null = null;

  constructor(
    private readonly driver: Bot,
    private readonly trees: number,
  ) {}

  /** A tree stands. */
  count(): void {
    this.done += 1;
  }

  update(state: WorldState, dt: number): BotOrder {
    const before = this.last?.command ?? IDLE;
    const trip = (LAST_TRIP * this.done) / (this.trees - 1);
    if (this.last && this.done > 0 && state.time < trip) {
      this.rested += dt;
      this.last = { command: { ...IDLE, grip: before.grip }, rescue: false };
    } else {
      this.last = this.driver.update({ ...state, time: state.time - this.rested }, dt);
    }
    const { pose, grip } = this.last.command;
    const pressed = new Set<Action>();
    if (pose && pose !== 'start' && pose !== before.pose) pressed.add(`pose:${pose}`);
    if (grip !== before.grip) pressed.add('grip');
    this.keys = { held: pressed, pressed };
    return this.last;
  }
}

function modeOf({ foe, mode }: Game): string {
  if (mode) return mode;
  if (!foe) return 'solo-match';
  return foe.isFriend ? 'friend-match' : 'bot-match';
}

const opponentOf = ({ robot: robotId, skill, isFriend }: Foe): OpponentOptions =>
  isFriend ? { robotId, level: 'easy' } : { robotId, skill };

export const RATE = 120;

export class Play {
  /** The keys of the last step, for films that show them. */
  keys: PlayerInput = NO_KEYS;
  private last: SessionUpdate | null = null;

  private constructor(
    readonly game: Game,
    readonly setup: WorldSetup,
    private readonly session: Session,
    private readonly world: World,
    private readonly pilot: DrillPilot | null,
    private readonly player: Seat | null,
    /** The best run before this one, played from the start to its result. */
    readonly best: DrillResult | null,
  ) {}

  static async start(game: Game): Promise<Play> {
    const { robot: robotId, seed, foe, skill } = game;
    let [setup, world] = [null as WorldSetup | null, null as World | null];
    const options: SessionOptions = {
      ...({ modeId: modeOf(game), team: 'blue', robotId, seed } as const),
      ...({ level: 'easy', treeValue: 140, pace: game.pace ?? 'full' } as const),
      ...(foe && { opponent: opponentOf(foe) }),
    };
    const session = await Session.create(options, async (wanted) => {
      setup = wanted;
      world = await createWorld(wanted, { rate: RATE });
      return world;
    });
    // A drill has a driver of its own, who knows the way.
    const drill = PILOTS[options.modeId];
    let pilot: DrillPilot | null = null;
    let player: Seat | null = null;
    if (game.keys) {
      // Somebody wrote down which keys to press.
    } else if (foe) {
      // Films have no hands on the keys, so a bot sits in the player's seat as well.
      const level = !skill || skill in DRIVERS ? 'champion' : (skill as BotSkill);
      const { seats } = session as unknown as { seats: { all: Map<Team, Bot> } };
      const driver = createBot({ team: 'blue', robotId, skill: level, seed: seed + 1000 });
      player = new Seat(driver, game.trees ?? Infinity);
      seats.all.set('blue', player);
      if (foe.isFriend) {
        const friend = { team: 'red', robotId: foe.robot, skill: foe.skill, seed } as const;
        seats.all.set('red', createBot(friend));
      }
    } else {
      const aim = DRIVERS[skill as keyof typeof DRIVERS] ?? EXPERT;
      const robot = getRobot(robotId);
      const careful = { seed, ...aim };
      if (drill) pilot = drill(options, aim);
      else if (game.collects) pilot = new Collector(robot, careful, game.collects);
      else pilot = new Autopilot(robot, 'blue', careful);
    }
    const best = game.best ? await this.drillOf({ ...game, ...game.best, best: undefined }) : null;
    return new Play(game, setup!, session, world!, pilot, player, best);
  }

  private static async drillOf(game: Game): Promise<DrillResult> {
    const play = await Play.start(game);
    try {
      for (;;) {
        const { result } = play.step();
        if (result) return result.drill!;
      }
    } finally {
      play.stop();
    }
  }

  get mode() {
    return getMode(modeOf(this.game));
  }

  /** Where everything is now. */
  look(): WorldState {
    return this.world.observe();
  }

  /** What can be watched again. */
  review(): Review {
    return this.session.review();
  }

  /** The picture and the display of an earlier moment. */
  lookAt(time: number) {
    return this.session.lookAt(time)!;
  }

  get isOver(): boolean {
    return this.last?.result != null;
  }

  /** One step of the physics, and all that came of it. */
  step(): SessionUpdate {
    if (this.last?.status.phase === 'running') {
      if (this.pilot) this.keys = this.pilot.next(this.world.observe());
      if (this.game.keys) this.keys = this.byHand(this.game.keys);
      this.session.setInput(this.keys);
    }
    this.session.step();
    this.last = this.session.update();
    if (this.player) this.keys = this.player.keys;
    const isTree = this.last.moments.some(({ rule, team }) => rule === 'S-TREE' && team === 'blue');
    if (isTree) this.player?.count();
    return this.last;
  }

  private byHand(plan: NonNullable<Game['keys']>): PlayerInput {
    const { time } = this.world.observe();
    const held = new Set(plan.flatMap(([from, to, key]) => (time >= from && time < to ? key : [])));
    return { held, pressed: new Set([...held].filter((key) => !this.keys.held.has(key))) };
  }

  stop(): void {
    this.session.dispose();
  }
}
