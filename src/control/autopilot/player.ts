import type { RobotDefinition } from '../../robots/types';
import { headingOf } from '../../shared/math';
import { createRandom, type Random } from '../../shared/random';
import { IDLE, type RobotCommand, type RobotState, type WorldState } from '../../sim/types';
import type { Team } from '../../spec/field';
import { ArmDriver } from '../arm-driver';
import type { Action, PlayerInput } from '../types';
import type { AutopilotOptions } from './options';
import { shapeOf, type Shape } from './shape';

/** Which keys are down in each step, until the job is done. */
export type Keys<Result = void> = Generator<PlayerInput, Result, void>;

/** Where a robot stands: the middle of the axle around which it turns, and its heading. */
export interface Stand {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
}

const NONE: ReadonlySet<Action> = new Set();

/** Eyes and fingers: sees the world as it is now and presses keys. Every other file uses it. */
export class Player {
  state!: WorldState;
  /** What the keys of the last step tell the robot. It follows them with a delay. */
  command: RobotCommand = IDLE;
  readonly shape: Shape;
  readonly random: Random;
  /** Claw and arm keys pressed so far. */
  keysPressed = 0;
  /** The robot is stuck, and the team should lift it out in this step. */
  wantsRescue = false;
  /** Seconds since the state before. */
  private passed = 0;
  private readonly driver: ArmDriver;

  constructor(
    readonly robot: RobotDefinition,
    readonly team: Team,
    readonly options: AutopilotOptions,
  ) {
    this.shape = shapeOf(robot);
    // The routes and all measured results belong to this pace.
    this.driver = new ArmDriver(robot, 'easy', 'full');
    this.random = createRandom(options.seed);
  }

  see(state: WorldState): void {
    this.passed = state.time - (this.state?.time ?? state.time);
    this.state = state;
  }

  /** Follows the keys through the robot's own program, to know what it is doing right now. */
  send(keys: PlayerInput): RobotCommand {
    return (this.command = this.driver.update(keys, this.own, this.passed));
  }

  get time(): number {
    return this.state.time;
  }

  get own(): RobotState {
    return this.state.robots.find((robot) => robot.team === this.team)!;
  }

  get stand(): Stand {
    const { position, rotation } = this.own;
    const heading = headingOf(rotation);
    return {
      x: position[0] + this.shape.axle * Math.cos(heading),
      z: position[2] - this.shape.axle * Math.sin(heading),
      heading,
    };
  }

  /** One step with these keys down. */
  *hold(...actions: Action[]): Keys {
    yield { held: actions.length > 0 ? new Set(actions) : NONE, pressed: NONE };
  }

  *wait(seconds: number): Keys {
    const end = this.time + seconds;
    while (this.time < end) yield* this.hold();
  }

  /** Presses a claw or arm key once, after thinking about it. */
  *press(action: Action): Keys {
    yield* this.think();
    this.keysPressed += 1;
    const keys = new Set([action]);
    yield { held: keys, pressed: keys };
  }

  /** Lets the team lift the robot out, and waits until it stands on the mat again. */
  *rescue(): Keys {
    this.wantsRescue = true;
    yield* this.hold();
    this.wantsRescue = false;
    while (this.own.rescueIn !== null) yield* this.hold();
  }

  *think(): Keys {
    yield* this.wait(this.options.pause);
  }
}
