/** Plays a real match for the camera: the same session as in the simulator, without the clock on the wall. */
import { Autopilot, EXPERT, LEARNER, type Skill } from '../../../src/control/autopilot';
import { createBot } from '../../../src/control/bot';
import type { Bot, BotOrder, BotSkill } from '../../../src/control/bot/types';
import type { Action, Pace, PlayerInput } from '../../../src/control/types';
import { getMode, Session } from '../../../src/modes';
import type { SessionUpdate } from '../../../src/modes/types';
import { getRobot } from '../../../src/robots';
import { createWorld } from '../../../src/sim';
import { IDLE, type World, type WorldSetup, type WorldState } from '../../../src/sim/types';
import { MATCH_SECONDS } from '../../../src/spec/rules';

export interface Game {
  readonly robot: string;
  readonly seed: number;
  /** The other robot in a full match. Without it the film shows a solo match. */
  readonly foe?: { readonly robot: string; readonly skill: BotSkill };
  /** Keys that a person would hold, from second to second. Without it a driver plays by itself. */
  readonly keys?: readonly (readonly [from: number, to: number, held: Action])[];
  /** Who drives the blue robot in a full match, and how the driver of a solo match does it. */
  readonly skill?: BotSkill | keyof typeof DRIVERS;
  /** How fast the robot of a solo match drives. Full speed without it. */
  readonly pace?: Pace;
  /** Without a clock, as somebody plays who has just opened the page. */
  readonly isPractice?: boolean;
  /**
   * The player brings this many trees and takes time between them, as people do. The way to the
   * last tree begins 32 seconds before the end, so that it lands when the clock is nearly out.
   */
  readonly trees?: number;
  /**
   * What the film wants to tell. If that does not happen with this seed, it looks for the next one
   * with which it does. `late win`: the last tree of the blue robot wins the match in the last
   * seconds. `quick tree`: the first tree stands soon enough for a short film.
   */
  readonly seek?: 'late win' | 'quick tree';
}

/** How well the driver of a solo match aims, and how long it thinks before a key. */
const DRIVERS = {
  learner: LEARNER,
  /** Shows how it is done: exactly, but slowly enough for others to follow. */
  teacher: { aim: 0, pause: 0.2 },
} satisfies Record<string, Skill>;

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

const modeOf = ({ foe, isPractice }: Game): string =>
  foe ? 'bot-match' : isPractice ? 'free-practice' : 'solo-match';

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
    private readonly pilot: Autopilot | null,
    private readonly player: Seat | null,
  ) {}

  static async start(game: Game): Promise<Play> {
    const { robot: robotId, seed, foe, skill } = game;
    let [setup, world] = [null as WorldSetup | null, null as World | null];
    const session = await Session.create(
      {
        ...{ modeId: modeOf(game), team: 'blue', robotId, seed },
        ...{ level: 'easy', treeValue: 140, pace: game.pace ?? 'full' },
        ...(foe && { opponent: { robotId: foe.robot, skill: foe.skill } }),
      },
      async (wanted) => {
        setup = wanted;
        world = await createWorld(wanted, { rate: RATE });
        return world;
      },
    );
    let pilot: Autopilot | null = null;
    let player: Seat | null = null;
    if (game.keys) {
      // Somebody wrote down which keys to press.
    } else if (foe) {
      // Films have no hands on the keys, so a bot sits in the player's seat as well.
      const level = !skill || skill in DRIVERS ? 'champion' : (skill as BotSkill);
      const seats = (session as unknown as { seats: Map<string, Bot> }).seats;
      const driver = createBot({ team: 'blue', robotId, skill: level, seed: seed + 1000 });
      player = new Seat(driver, game.trees ?? Infinity);
      seats.set('blue', player);
    } else {
      const aim = DRIVERS[skill as keyof typeof DRIVERS] ?? EXPERT;
      pilot = new Autopilot(getRobot(robotId), 'blue', { seed, ...aim });
    }
    return new Play(game, setup!, session, world!, pilot, player);
  }

  get mode() {
    return getMode(modeOf(this.game));
  }

  /** Where everything is now. */
  look(): WorldState {
    return this.world.observe();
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
