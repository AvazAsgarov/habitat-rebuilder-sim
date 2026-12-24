/** Plays a real match for the camera: the same session as in the simulator, without the clock on the wall. */
import { Autopilot, EXPERT, LEARNER } from '../../../src/control/autopilot';
import { createBot } from '../../../src/control/bot';
import type { Bot, BotOrder, BotSkill } from '../../../src/control/bot/types';
import type { Action, PlayerInput } from '../../../src/control/types';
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
  /** Who drives the blue robot in a full match, and how well the driver of a solo match aims. */
  readonly skill?: BotSkill | 'learner';
  /**
   * The player brings this many trees and takes time between them, as people do. The way to the
   * last tree begins 32 seconds before the end, so that it lands when the clock is nearly out.
   */
  readonly trees?: number;
  /**
   * The last tree of the blue robot has to win the match in the last seconds. If it does not with
   * this seed, the film looks for the next one with which it does.
   */
  readonly isLateWin?: boolean;
}

const LAST_TRIP = MATCH_SECONDS - 32;

/** Takes a rest after each tree, until it is time for the next trip. Its own clock rests too. */
class Unhurried implements Bot {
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
    const trip = (LAST_TRIP * this.done) / (this.trees - 1);
    if (this.last && this.done > 0 && state.time < trip) {
      this.rested += dt;
      const { grip } = this.last.command;
      return { command: { ...IDLE, grip }, rescue: false };
    }
    this.last = this.driver.update({ ...state, time: state.time - this.rested }, dt);
    return this.last;
  }
}

export const RATE = 120;

export class Play {
  /** The keys of the last step, for films that show them. */
  keys: PlayerInput = { held: new Set(), pressed: new Set() };
  private last: SessionUpdate | null = null;

  private constructor(
    readonly game: Game,
    readonly setup: WorldSetup,
    private readonly session: Session,
    private readonly world: World,
    private readonly pilot: Autopilot | null,
    private readonly player: Unhurried | null,
  ) {}

  static async start(game: Game): Promise<Play> {
    const { robot: robotId, seed, foe, skill } = game;
    let [setup, world] = [null as WorldSetup | null, null as World | null];
    const session = await Session.create(
      {
        ...{ modeId: foe ? 'bot-match' : 'solo-match', team: 'blue', robotId, seed },
        ...{ level: 'easy', treeValue: 140 },
        ...(foe && { opponent: { robotId: foe.robot, skill: foe.skill } }),
      },
      async (wanted) => {
        setup = wanted;
        world = await createWorld(wanted, { rate: RATE });
        return world;
      },
    );
    let pilot: Autopilot | null = null;
    let player: Unhurried | null = null;
    if (game.keys) {
      // Somebody wrote down which keys to press.
    } else if (foe) {
      // Films have no hands on the keys, so a bot sits in the player's seat as well.
      const level = skill === 'learner' || !skill ? 'champion' : skill;
      const seats = (session as unknown as { seats: Map<string, Bot> }).seats;
      const driver = createBot({ team: 'blue', robotId, skill: level, seed: seed + 1000 });
      player = game.trees ? new Unhurried(driver, game.trees) : null;
      seats.set('blue', player ?? driver);
    } else {
      const aim = skill === 'learner' ? LEARNER : EXPERT;
      pilot = new Autopilot(getRobot(robotId), 'blue', { seed, ...aim });
    }
    return new Play(game, setup!, session, world!, pilot, player);
  }

  get mode() {
    return getMode(this.game.foe ? 'bot-match' : 'solo-match');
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
