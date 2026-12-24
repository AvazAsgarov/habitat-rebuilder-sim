import type { HandControl, PoseName, RobotDefinition } from '../robots/types';
import { clamp } from '../shared/math';
import type { RobotCommand, RobotState } from '../sim/types';
import { PACINGS, Ramp, RAMP_SECONDS, steady, type Pacing } from './pace';
import { SpeedKeeper } from './speed-keeper';
import { steeringHelp } from './steering-help';
import type { Action, AssistLevel, Driver, Pace, PlayerInput } from './types';

/** About 0.3 m/s: a short tap then moves the claw by about a centimetre. */
const SLOW_DRIVE = 0.2;
/** With ready positions the arm only needs small corrections. */
const SLOW_ARM = 0.35;
/** About 42 degrees per second. */
const SLOW_TURN = 0.15;
/** The slow mode is the same at every pace. */
const slowStart = steady(RAMP_SECONDS);
/** Power against a turn that should be over, per rad/s. Stronger makes the robot swing back. */
const TURN_BRAKE = 0.15;
/** A turn slower than this ends by itself, in rad/s. */
const TURN_OVER = 0.2;

const READY_POSITIONS: Partial<Record<Action, PoseName>> = {
  'pose:pickup-block': 'pickup-block',
  'pose:pickup-cone': 'pickup-cone',
  'pose:carry': 'carry',
  'pose:place-1': 'place-1',
  'pose:place-2': 'place-2',
  'pose:place-cone': 'place-cone',
};

const direction = (held: ReadonlySet<Action>, plus: Action, minus: Action): number =>
  Number(held.has(plus)) - Number(held.has(minus));

const speeds = (keys: HandControl | undefined, speed: number): Record<string, number> =>
  Object.fromEntries((keys?.joints ?? []).map((id) => [id, speed]));

/** Drives any robot from the keys that its definition gives to its joints. */
export class ArmDriver implements Driver {
  private readonly pacing: Pacing;
  private readonly keeper: SpeedKeeper;
  private readonly forward: Ramp;
  private readonly turn: Ramp;
  private readonly armSpeed = new Ramp();
  private readonly toolSpeed = new Ramp();
  private grip = false;
  /** The turn key was let go, and the robot still turns. */
  private endsTurn = false;

  constructor(
    private readonly robot: RobotDefinition,
    private readonly level: AssistLevel,
    pace: Pace = 'full',
  ) {
    this.pacing = PACINGS[pace];
    const { drive, turn, driveStart, turnStart, driveStop, turnStop } = this.pacing;
    this.keeper = new SpeedKeeper(robot);
    this.forward = new Ramp(drive, driveStart, driveStop);
    this.turn = new Ramp(turn, turnStart, turnStop);
  }

  update({ held, pressed }: PlayerInput, robot: RobotState, dt: number): RobotCommand {
    if (pressed.has('grip')) this.grip = !this.grip;
    return {
      forward: this.drive(held, robot, dt),
      turn: this.steer(held, robot, dt),
      pose: this.readyPosition(pressed),
      jog: this.jog(held, dt),
      grip: this.grip,
    };
  }

  private drive(held: ReadonlySet<Action>, robot: RobotState, dt: number): number {
    const slow = held.has('slow');
    const most = slow ? SLOW_DRIVE : this.pacing.drive;
    const wanted = direction(held, 'forward', 'back') * most;
    const speed = this.forward.towards(wanted, dt, most, slow ? slowStart : undefined);
    return this.keeper.power(speed, wanted !== 0, robot, dt);
  }

  private steer(held: ReadonlySet<Action>, robot: RobotState, dt: number): number {
    const slow = held.has('slow');
    const { turn, brakesTurns } = this.pacing;
    const wanted = direction(held, 'left', 'right') * (slow ? SLOW_TURN : turn);
    if (wanted !== 0) {
      this.endsTurn = brakesTurns;
      return slow
        ? this.turn.towards(wanted, dt, PACINGS.full.turn, slowStart)
        : this.turn.towards(wanted, dt);
    }
    const rest = this.turn.towards(this.help(held, robot), dt);
    this.endsTurn &&= Math.abs(robot.yawRate) > TURN_OVER;
    return this.endsTurn ? clamp(-TURN_BRAKE * robot.yawRate, -turn, turn) : rest;
  }

  private help(held: ReadonlySet<Action>, { rotation }: RobotState): number {
    const steers = held.has('left') || held.has('right');
    // Only while driving: a standing robot would turn away from the piece it was aimed at.
    const drives = direction(held, 'forward', 'back') !== 0;
    return this.level === 'easy' && drives && !steers ? steeringHelp(rotation) : 0;
  }

  private readyPosition(pressed: ReadonlySet<Action>): PoseName | null {
    if (this.level === 'hard') return null;
    let wanted: PoseName | null = null;
    for (const action of pressed) wanted = READY_POSITIONS[action] ?? wanted;
    return wanted;
  }

  private jog(held: ReadonlySet<Action>, dt: number): Record<string, number> {
    const byHand = this.level === 'hard';
    const pace = byHand && !held.has('slow') ? 1 : SLOW_ARM;
    const arm = this.armSpeed.towards(direction(held, 'arm-up', 'arm-down') * pace, dt);
    const toolTarget = byHand ? direction(held, 'tool-up', 'tool-down') * pace : 0;
    const tool = this.toolSpeed.towards(toolTarget, dt);
    const [armKeys, toolKeys] = this.robot.keys.hand;
    return {
      ...(arm !== 0 && speeds(armKeys, arm)),
      ...(tool !== 0 && speeds(toolKeys, tool)),
    };
  }
}
