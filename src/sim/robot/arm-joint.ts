/** One powered joint of a mechanism: its target, and the loop that keeps it there. */
import { clamp, wrapAngle } from '../../shared/math';
import type { JointValues } from '../../robots/placing';
import type { Joint, RobotDefinition } from '../../robots/types';
import type { MotorSpec } from '../../spec/kit';
import { holdingLoad, inertiaFor } from './kinematics';
import { batteryCurrent, loopPower, motorOrder, tune, type Gains, type MotorOrder } from './motor';
import { advance, stoppingPoint, type Motion } from './profile';

/** Seconds until a joint has its full speed. */
const RAMP = 0.2;
/** How fast the control loops correct an error, in rad/s. */
const MOTOR_QUICKNESS = 25;
const SERVO_QUICKNESS = 40;
/** The same for a bar that is linked to another joint. */
const LINK_QUICKNESS = 40;

export interface Reading {
  readonly position: number;
  readonly speed: number;
}

export interface ArmJointState {
  /** Where the joint was asked to go. */
  goal: number;
  /** Where it should be right now, on the way there. */
  motion: Motion;
  /** Moved by hand, so the goal is wherever it stops. */
  jogging: boolean;
  /** See LoopState. */
  sum: number;
}

export class ArmJoint {
  readonly state: ArmJointState;
  private readonly motor: MotorSpec;
  private readonly gains: Gains;
  private readonly acceleration: number;
  /** Largest torque or force in the negative direction. */
  private readonly push: number;

  constructor(
    robot: RobotDefinition,
    readonly joint: Joint,
    start: number,
    startJoints: JointValues,
  ) {
    this.motor = motorOf(joint);
    this.gains = tune(
      this.motor,
      inertiaFor(robot, joint),
      joint.drive.type === 'motor' ? MOTOR_QUICKNESS : SERVO_QUICKNESS,
    );
    this.acceleration = joint.speed / RAMP;
    this.push = (joint.drive.type === 'motor' && joint.drive.push) || this.motor.stallTorque;
    this.state = {
      goal: start,
      motion: { position: start, velocity: 0 },
      jogging: false,
      sum: holdingLoad(robot, joint, startJoints) / this.motor.stallTorque,
    };
  }

  goTo(goal: number): void {
    this.state.goal = clamp(goal, this.joint.min, this.joint.max);
    this.state.jogging = false;
  }

  /** The power is cut: the motor brakes at once, without the soft end of a normal movement. */
  brake(): void {
    this.state.motion.velocity = 0;
    this.goTo(this.state.motion.position);
  }

  /** Moves the target one step on. `jog` is the hand control, -1 to 1. */
  advance(jog: number, dt: number): void {
    const { state, joint, acceleration } = this;
    const { min, max } = joint;
    if (jog !== 0) {
      state.goal = jog > 0 ? max : min;
      state.jogging = true;
    } else if (state.jogging) {
      this.goTo(stoppingPoint(state.motion, acceleration));
    }
    const speed = joint.speed * (state.jogging ? Math.min(1, Math.abs(jog)) : 1);
    advance(state.motion, state.goal, speed, acceleration, dt);
  }

  /** Final target in the joint's own scale; `lead` is what the joint it follows adds to it. */
  target(lead: number): number {
    const { state, joint } = this;
    const goal = state.jogging ? stoppingPoint(state.motion, this.acceleration) : state.goal;
    return clamp(goal + lead, joint.min, joint.max);
  }

  /** The motor order for this step, and the battery current it costs. */
  control(now: Reading, lead: Reading, dt: number): { order: MotorOrder; current: number } {
    const { motor, joint, state } = this;
    const { position, velocity } = state.motion;
    const target = {
      position: clamp(position + lead.position, joint.min, joint.max),
      speed: velocity + lead.speed,
    };
    const real = this.unwrap(now, target.position);
    const sum = state.sum;
    let power = loopPower(state, this.gains, motor, target, real, dt);
    // The torque of a motor is its power, less what it needs to turn at its speed.
    const gentlest = now.speed / motor.freeSpeed - this.push / motor.stallTorque;
    if (power < gentlest) {
      power = Math.min(gentlest, 1);
      state.sum = Math.max(sum, state.sum);
    }
    const order = motorOrder(motor, power, now.speed);
    if (joint.drive.type === 'link') {
      // Bars this light overshoot in every step when they are driven like a motor. A link knows the
      // speed that it needs; only its force grows with the error, so that it gives way to a shock.
      const speed = target.speed + LINK_QUICKNESS * (target.position - real.position);
      return { order: { ...order, speed: clamp(speed, -joint.speed, joint.speed) }, current: 0 };
    }
    return { order, current: batteryCurrent(motor, power, now.speed) };
  }

  /** The engine counts angles from -pi to pi; a roller turns on and on. */
  unwrap(now: Reading, near: number): Reading {
    if (this.joint.type === 'slider') return now;
    return { position: near + wrapAngle(now.position - near), speed: now.speed };
  }
}

/** A hobby servo is a small motor with its own loop inside. Its current is not in the kit data. */
function motorOf({ drive, speed }: Joint): MotorSpec {
  if (drive.type === 'motor') return drive.motor;
  return { freeSpeed: speed, stallTorque: drive.strength, stallCurrent: 0 };
}
