import type { PoseName, RobotDefinition } from '../robots/types';
import { clamp } from '../shared/math';
import type { RobotCommand, RobotState } from '../sim/types';
import { steeringHelp } from './steering-help';
import type { Action, AssistLevel, Driver, PlayerInput } from './types';

/** About 0.3 m/s: a short tap then moves the claw by about a centimetre. */
const SLOW_DRIVE = 0.2;
/** With ready positions the arm only needs small corrections. */
const SLOW_ARM = 0.35;
/**
 * Drivers aim better when turning is slower than the motors allow, so real teams limit it in their
 * program too. Half power turns the robot at about 195 degrees per second, the slow one at 42.
 */
const FULL_TURN = 0.5;
const SLOW_TURN = 0.15;
/** Seconds from standing to full speed, so that held pieces do not fly off. */
const RAMP_SECONDS = 0.25;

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

/** A speed that changes softly. */
class Ramp {
  private value = 0;

  constructor(private readonly full = 1) {}

  /** Speeding up to `full` takes RAMP_SECONDS; stopping is always as quick as from full speed. */
  towards(target: number, dt: number, full = this.full): number {
    const speedsUp = Math.abs(target) > Math.abs(this.value);
    const step = ((speedsUp ? full : this.full) * dt) / RAMP_SECONDS;
    this.value += clamp(target - this.value, -step, step);
    return this.value;
  }
}

/** Drives any robot with an arm, a wrist and a claw. */
export class ArmDriver implements Driver {
  private readonly arm: string | undefined;
  private readonly wrist: string | undefined;
  private readonly forward = new Ramp();
  private readonly turn = new Ramp(FULL_TURN);
  private readonly armSpeed = new Ramp();
  private readonly wristSpeed = new Ramp();
  private grip = false;

  constructor(
    robot: RobotDefinition,
    private readonly level: AssistLevel,
  ) {
    // The arm is the first joint that is not a jaw, the wrist the one after it.
    const joints = robot.joints.filter((joint) => !robot.gripper.joints.includes(joint.id));
    this.arm = joints[0]?.id;
    this.wrist = joints[1]?.id;
  }

  update({ held, pressed }: PlayerInput, robot: RobotState, dt: number): RobotCommand {
    const pace = held.has('slow') ? SLOW_DRIVE : 1;
    const drive = direction(held, 'forward', 'back') * pace;
    if (pressed.has('grip')) this.grip = !this.grip;
    return {
      forward: this.forward.towards(drive, dt, pace),
      turn: this.turn.towards(this.steer(held, robot, drive), dt),
      pose: this.readyPosition(pressed),
      jog: this.jog(held, dt),
      grip: this.grip,
    };
  }

  private steer(held: ReadonlySet<Action>, robot: RobotState, drive: number): number {
    if (held.has('left') || held.has('right')) {
      return direction(held, 'left', 'right') * (held.has('slow') ? SLOW_TURN : FULL_TURN);
    }
    // Only while driving: a standing robot would turn away from the piece it was aimed at.
    return this.level === 'easy' && drive !== 0 ? steeringHelp(robot.rotation) : 0;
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
    const wristTarget = byHand ? direction(held, 'wrist-up', 'wrist-down') * pace : 0;
    const wrist = this.wristSpeed.towards(wristTarget, dt);
    const jog: Record<string, number> = {};
    if (this.arm !== undefined && arm !== 0) jog[this.arm] = arm;
    if (this.wrist !== undefined && wrist !== 0) jog[this.wrist] = wrist;
    return jog;
  }
}
