/** Who drives which robot. A player and a bot give the same kind of order, one for each step. */
import {
  ArmDriver,
  BumperWatch,
  ConeWatch,
  type BumperMemory,
  type ConeMemory,
  type DriverMemory,
  type WayOff,
} from '../control';
import { createBot } from '../control/bot';
import type { Bot, BotOptions, BotOrder } from '../control/bot/types';
import type { Action, Pace, PlayerInput } from '../control/types';
import { getRobot } from '../robots';
import type { WorldState } from '../sim/types';
import { otherTeam, type Team } from '../spec/field';
import type { SessionOptions } from './types';

export type BotFactory = (options: BotOptions) => Bot;

export interface PlayerMemory {
  readonly driver: DriverMemory;
  readonly bumper: BumperMemory;
  readonly cone: ConeMemory;
}

/** The student at the keyboard. */
export class Player implements Bot {
  private readonly driver: ArmDriver;
  private readonly bumperWatch = new BumperWatch();
  private readonly coneWatch = new ConeWatch();
  private held: ReadonlySet<Action> = new Set();
  private pressed = new Set<Action>();
  private wantsRescue = false;

  constructor(
    private readonly team: Team,
    { robotId, level, pace }: Pick<SessionOptions, 'robotId' | 'level' | 'pace'>,
  ) {
    this.driver = new ArmDriver(getRobot(robotId), level, pace);
  }

  save(): PlayerMemory {
    return {
      driver: this.driver.save(),
      bumper: this.bumperWatch.save(),
      cone: this.coneWatch.save(),
    };
  }

  /** The keys that are down now stay down: they belong to the present and not to the past. */
  restore({ driver, bumper, cone }: PlayerMemory): void {
    this.driver.restore(driver);
    this.bumperWatch.restore(bumper);
    this.coneWatch.restore(cone);
    this.forgetPresses();
  }

  /** The robot drives on the bumper and does not get across. */
  get isStuckOnBumper(): boolean {
    return this.bumperWatch.needsHelp;
  }

  /** The robot hangs on a fallen cone, and this is the way off. */
  get wayOffCone(): WayOff | null {
    return this.coneWatch.way;
  }

  setPace(pace: Pace): void {
    this.driver.setPace(pace);
  }

  setInput({ held, pressed }: PlayerInput): void {
    this.held = held;
    for (const action of pressed) this.pressed.add(action);
  }

  rescue(): void {
    this.wantsRescue = true;
  }

  update(state: WorldState, dt: number): BotOrder {
    const robot = state.robots.find(({ team }) => team === this.team)!;
    const { held, pressed, wantsRescue } = this;
    this.bumperWatch.update(robot, held.has('forward') !== held.has('back'), dt);
    this.coneWatch.update(state, robot, dt);
    return { command: this.driver.update({ held, pressed }, robot, dt), rescue: wantsRescue };
  }

  /** A key counts for one step. Keys that are still down stay down. */
  forgetPresses(): void {
    this.pressed.clear();
    this.wantsRescue = false;
  }
}

/** Everyone who drives in this match. Fails when a robot does not exist. */
export function takeSeats(
  options: SessionOptions,
  player: Player,
  makeBot: BotFactory = createBot,
): ReadonlyMap<Team, Bot> {
  const seats = new Map<Team, Bot>([[options.team, player]]);
  if (options.opponent) {
    const team = otherTeam(options.team);
    const { robotId, skill } = options.opponent;
    getRobot(robotId);
    seats.set(team, makeBot({ team, robotId, skill, seed: options.seed }));
  }
  return seats;
}
