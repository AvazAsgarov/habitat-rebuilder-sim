/** Who drives which robot. A player and a bot give the same kind of order, one for each step. */
import {
  ArmDriver,
  BumperWatch,
  ConeWatch,
  ContainerWatch,
  FallenWatch,
  HandWatch,
  HoldWatch,
  RescueKey,
  type BumperMemory,
  type ConeMemory,
  type ContainerMemory,
  type DriverMemory,
  type FallenMemory,
  type HandMemory,
  type HoldMemory,
  type WayOff,
} from '../control';
import { createBot } from '../control/bot';
import type { Bot, BotOptions, BotOrder } from '../control/bot/types';
import type { Action, Pace, PlayerInput } from '../control/types';
import { PACES } from '../progress';
import { getRobot } from '../robots';
import { robotOf } from '../sim/robot-of';
import type { WorldState } from '../sim/types';
import { otherTeam, type Team } from '../spec/field';
import { isBot, type SessionOptions } from './types';

/** A person or a bot. It sees the world and gives one order for each step. */
interface Driver {
  update(state: WorldState, dt: number): BotOrder;
}

export type BotFactory = (options: BotOptions) => Bot;

export interface PlayerMemory {
  readonly driver: DriverMemory;
  readonly bumper: BumperMemory;
  readonly hand: HandMemory;
  readonly container: ContainerMemory;
  readonly cone: ConeMemory;
  readonly hold: HoldMemory;
  readonly fallen: FallenMemory;
  readonly paces: readonly Pace[];
}

/** Who sits in front of the keyboard and drives a robot. A crew is one player with four hands. */
export class KeyboardDriver implements Driver {
  private readonly driver: ArmDriver;
  private readonly bumperWatch = new BumperWatch();
  private readonly handWatch = new HandWatch();
  private readonly containerWatch = new ContainerWatch();
  private readonly coneWatch = new ConeWatch();
  private readonly holdWatch = new HoldWatch();
  private readonly fallenWatch = new FallenWatch();
  private readonly rescueKey = new RescueKey();
  private held: ReadonlySet<Action> = new Set();
  private pressed = new Set<Action>();
  private wantsRescue = false;
  private pace: Pace;
  private used: readonly Pace[];

  constructor(
    private readonly team: Team,
    { robotId, level, pace = 'full' }: Pick<SessionOptions, 'robotId' | 'level' | 'pace'>,
  ) {
    this.driver = new ArmDriver(getRobot(robotId), level, pace);
    this.pace = pace;
    this.used = [pace];
  }

  save(): PlayerMemory {
    return {
      driver: this.driver.save(),
      bumper: this.bumperWatch.save(),
      hand: this.handWatch.save(),
      container: this.containerWatch.save(),
      cone: this.coneWatch.save(),
      hold: this.holdWatch.save(),
      fallen: this.fallenWatch.save(),
      paces: this.used,
    };
  }

  /**
   * The keys that are down now stay down: they belong to the present and not to the past. The speed
   * is a setting: it stays as the player has chosen it since.
   */
  restore(memory: PlayerMemory): void {
    const { driver, bumper, hand, container, cone, hold, fallen, paces } = memory;
    this.driver.restore(driver);
    this.bumperWatch.restore(bumper);
    this.handWatch.restore(hand);
    this.containerWatch.restore(container);
    this.coneWatch.restore(cone);
    this.holdWatch.restore(hold);
    this.fallenWatch.restore(fallen);
    this.rescueKey.forget();
    this.used = inOrder([...paces, this.pace]);
    this.forgetPresses();
  }

  /** The robot lies on its back or its side, and only a rescue gets it up. */
  get hasFallen(): boolean {
    return this.fallenWatch.hasFallen;
  }

  /** The robot drives on the bumper and does not get across. */
  get isStuckOnBumper(): boolean {
    return this.bumperWatch.needsHelp;
  }

  /** Its hand is too low for the bumper, so the wheels do not get there. */
  get isHandAtBumper(): boolean {
    return this.handWatch.needsHelp;
  }

  /** It wants to drive off, and its hand is still down in a container. */
  get isHandInContainer(): boolean {
    return this.containerWatch.needsHelp;
  }

  /** The robot hangs on a fallen cone, and this is the way off. */
  get wayOffCone(): WayOff | null {
    return this.coneWatch.way;
  }

  /** Something else holds the robot, and this is the way that it came. */
  get wayFree(): WayOff | null {
    return this.holdWatch.way;
  }

  /** One of two people holds the key for a rescue, or has tapped it. So far that costs nothing. */
  get isRescueAsked(): boolean {
    return this.rescueKey.isTooShort;
  }

  /** The fastest speed so far. */
  get fastest(): Pace {
    return this.used.at(-1)!;
  }

  /** All speeds so far, the slowest first. Nothing when the player has kept the first one. */
  get changes(): { readonly paces?: readonly Pace[] } {
    return this.used.length > 1 ? { paces: this.used } : {};
  }

  setPace(pace: Pace): void {
    this.driver.setPace(pace);
    this.pace = pace;
    this.used = inOrder([...this.used, pace]);
  }

  setInput({ held, pressed }: PlayerInput): void {
    this.held = held;
    for (const action of pressed) this.pressed.add(action);
  }

  /** At once. Two people hold a key for it instead, see `RescueKey`. */
  rescue(): void {
    this.wantsRescue = true;
  }

  update(state: WorldState, dt: number): BotOrder {
    const robot = robotOf(state, this.team);
    const { held, pressed } = this;
    // Also a press that was over before the next picture.
    const isDown = held.has('rescue') || pressed.has('rescue');
    const isHeld = this.rescueKey.update(isDown, robot.rescueIn === null, dt);
    const key = held.has('forward') ? 'forward' : 'back';
    const driven = held.has('forward') === held.has('back') ? null : key;
    this.bumperWatch.update(robot, driven !== null, dt);
    const turns = held.has('left') !== held.has('right');
    this.handWatch.update(state, robot, driven ? 'drive' : turns ? 'turn' : null, dt);
    this.containerWatch.update(state, robot, driven === 'back', dt);
    this.coneWatch.update(state, robot, dt);
    this.fallenWatch.update(robot, dt);
    // The others know the reason, so they say it better.
    const isAtBumper = this.isStuckOnBumper || this.isHandAtBumper;
    const isKnown = isAtBumper || this.wayOffCone !== null || this.hasFallen;
    if (isKnown) this.holdWatch.forget();
    else this.holdWatch.update(state, robot, driven, dt);
    return {
      command: this.driver.update({ held, pressed }, robot, dt),
      rescue: this.wantsRescue || isHeld,
    };
  }

  /** A key counts for one step. Keys that are still down stay down. */
  forgetPresses(): void {
    this.pressed.clear();
    this.wantsRescue = false;
  }
}

const inOrder = (used: readonly Pace[]): Pace[] => PACES.filter((pace) => used.includes(pace));

/** Everyone who drives in this match. */
export interface Seats {
  /** One for each robot. */
  readonly all: ReadonlyMap<Team, Driver>;
  /** Those of them who are people. */
  readonly players: ReadonlyMap<Team, KeyboardDriver>;
}

/** Fails when a robot does not exist. */
export function takeSeats(options: SessionOptions, makeBot: BotFactory = createBot): Seats {
  const { team, robotId, pace, seed, opponent, pilot, careless } = options;
  const other = otherTeam(team);
  const players = new Map([[team, new KeyboardDriver(team, options)]]);
  if (opponent && !isBot(opponent)) players.set(other, new KeyboardDriver(other, opponent));
  const all = new Map<Team, Driver>(players);
  if (pilot)
    all.set(team, makeBot({ ...pilot, team, robotId, seed: seed + 1, ...(pace && { pace }) }));
  if (opponent && isBot(opponent)) {
    const { robotId: theirs, skill } = opponent;
    getRobot(theirs);
    all.set(
      other,
      makeBot({ team: other, robotId: theirs, skill, seed, careless: careless?.[other] }),
    );
    // The player only watches, and the same kind of bot drives for them.
    if (careless)
      all.set(team, makeBot({ team, robotId, skill, seed: seed + 1, careless: careless[team] }));
  }
  return { all, players };
}
