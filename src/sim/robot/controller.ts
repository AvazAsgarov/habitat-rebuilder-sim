/** The program on the robot: turns commands into motor orders. Knows nothing about the engine. */
import { clamp } from '../../shared/math';
import { posePositions, type JointValues } from '../../robots/placing';
import {
  isPowered,
  type Joint,
  type Pose,
  type PoseName,
  type PoweredJoint,
  type RobotDefinition,
} from '../../robots/types';
import type { Breakable, DriveOrder, JointState, RobotCommand } from '../types';
import { ArmJoint, type ArmJointState, type Reading } from './arm-joint';
import { chainOf } from './chains';
import { clawTarget, reachOf, type ClawState } from './gripper';
import { batteryCurrent, motorOrder, type MotorOrder } from './motor';

/** What the controller needs from the robot's body. */
export interface RobotHardware {
  joint(joint: Joint): Reading;
  wheelSpeed(index: number): number;
  driveJoint(id: string, order: MotorOrder): void;
  driveWheel(index: number, order: MotorOrder): void;
  /** Whether the chains of a side make its wheels turn alike. */
  linkWheels(side: 'left' | 'right', isLinked: boolean): void;
  /** Pulls a finger towards a position like a spring. */
  pullJoint(id: string, position: number): void;
}

interface OwnState {
  /** The drive order of this step. */
  drive: DriveOrder;
  /** What does not work in this step. */
  broken: readonly Breakable[];
  /** Switched off at the end of the match: it stands still and holds what it holds. */
  off: boolean;
  /** Closed or open, as last commanded. */
  grip: boolean;
  /** How far each finger opens in the last requested pose. */
  open: number;
  /** The rollers that turn in the last requested pose. */
  rolls: NonNullable<Pose['rolls']>;
  claw: ClawState;
  /** Battery current of all motors; servos are not included. */
  current: number;
}

export interface ControllerState extends OwnState {
  readonly arms: Readonly<Record<string, ArmJointState>>;
}

const STILL: Reading = { position: 0, speed: 0 };
/**
 * With stripped gears nothing holds the fingers. We let them fall open with this share of their
 * strength, so that everybody sees what happened; it is too little to push a piece away.
 */
const LIMP = 0.15;

export class RobotController {
  /** Joint positions in the pose in which it starts. */
  readonly startJoints: JointValues;
  private readonly fingers: readonly PoweredJoint[];
  private readonly fingerReach: number;
  private readonly widest: number;
  private readonly arms: ReadonlyMap<string, ArmJoint>;
  private readonly state: OwnState;

  constructor(
    private readonly robot: RobotDefinition,
    private readonly hardware: RobotHardware,
    from: PoseName = 'start',
  ) {
    const start = robot.poses[from];
    const { gripper, joints } = robot;
    const powered = joints.filter(isPowered);
    this.fingers = powered.filter(({ id }) => gripper.joints.includes(id));
    this.widest = Math.min(...this.fingers.map(({ max }) => max));
    this.startJoints = posePositions(robot, from);
    this.arms = new Map(
      powered
        .filter((joint) => !this.fingers.includes(joint))
        .map((joint) => [
          joint.id,
          new ArmJoint(robot, joint, start.joints[joint.id] ?? 0, this.startJoints),
        ]),
    );
    this.fingerReach = Math.min(
      ...this.fingers.map(({ child, drive }) =>
        reachOf(
          drive.type === 'motor' ? drive.motor.stallTorque : drive.strength,
          robot.parts.find((part) => part.id === child)!.mass,
        ),
      ),
    );
    this.state = {
      drive: { forward: 0, turn: 0 },
      broken: [],
      off: false,
      grip: false,
      open: start.open,
      rolls: start.rolls ?? {},
      claw: { position: start.open },
      current: 0,
    };
  }

  /** The arm stops where it is, whatever it was asked for before, and so do the fingers. */
  switchOff(): void {
    this.state.off = true;
    for (const arm of this.arms.values()) arm.brake();
  }

  /** One step. Without a command the robot brakes and finishes the movement of its arm. */
  step(wanted: RobotCommand | null, dt: number, broken: readonly Breakable[] = []): void {
    const { state } = this;
    const command = state.off ? null : wanted;
    state.broken = broken;
    state.current = 0;
    this.drive(command?.forward ?? 0, command?.turn ?? 0);
    if (command) state.grip = command.grip;
    if (command?.pose) {
      const pose = this.robot.poses[command.pose];
      state.open = pose.open;
      state.rolls = pose.rolls ?? {};
      for (const [id, target] of Object.entries(pose.joints)) this.arms.get(id)?.goTo(target);
    }
    for (const [id, arm] of this.arms) {
      arm.advance(command?.jog[id] || (command ? this.rolling(id) : 0), dt);
      const { order, current } = arm.control(
        this.hardware.joint(arm.joint),
        this.leadOf(arm.joint),
        dt,
      );
      this.hardware.driveJoint(id, order);
      state.current += current;
    }
    this.squeeze(dt);
  }

  get driveOrder(): DriveOrder {
    return this.state.drive;
  }

  get gripClosed(): boolean {
    return this.state.grip;
  }

  get amperes(): number {
    return this.state.current;
  }

  joints(): Record<string, JointState> {
    return Object.fromEntries(
      this.robot.joints.map((joint) => {
        const now = this.hardware.joint(joint);
        const { position, speed } = now;
        const arm = this.arms.get(joint.id);
        const lead = this.leadOf(joint).position;
        // A bar has no goal of its own. It goes where the other joint takes it.
        if (!isPowered(joint)) return [joint.id, { position, speed, target: lead }];
        if (!arm) return [joint.id, { position, speed, target: this.clawGoal }];
        const target = arm.target(lead);
        return [joint.id, { position: arm.unwrap(now, target).position, speed, target }];
      }),
    );
  }

  save(): ControllerState {
    const arms = Object.fromEntries([...this.arms].map(([id, { state }]) => [id, state]));
    return structuredClone({ ...this.state, arms });
  }

  load(saved: ControllerState): void {
    const { arms, ...own } = structuredClone(saved);
    Object.assign(this.state, own);
    for (const [id, arm] of this.arms) Object.assign(arm.state, arms[id]);
  }

  private get clawGoal(): number {
    if (this.isLimp)
      return this.robot.gripper.closedByBand ? this.robot.gripper.closed : this.widest;
    if (this.state.off) return this.state.claw.position;
    return this.state.grip ? this.robot.gripper.closed : this.state.open;
  }

  /**
   * Forward and turn mix to the power of the two sides. The wheels of a side share its motor; one
   * that lost its chain rolls along, does not even brake, and leaves the whole motor to the other.
   */
  private drive(forward: number, turn: number): void {
    const left = clamp(forward, -1, 1) - clamp(turn, -1, 1);
    const right = clamp(forward, -1, 1) + clamp(turn, -1, 1);
    const most = Math.max(1, Math.abs(left), Math.abs(right));
    const { driveMotor, wheels } = this.robot;
    const pulling = wheels.filter((wheel) => !this.isBroken(chainOf(wheel)));
    const on = {
      left: pulling.filter(({ side }) => side === 'left').length,
      right: pulling.filter(({ side }) => side === 'right').length,
    };
    this.state.drive =
      on.left && on.right
        ? { forward: clamp(forward, -1, 1), turn: clamp(turn, -1, 1) }
        : orderOf(on.left && left / most, on.right && right / most);
    for (const side of ['left', 'right'] as const) {
      const all = wheels.filter((wheel) => wheel.side === side).length;
      this.hardware.linkWheels(side, on[side] === all);
    }
    wheels.forEach((wheel, i) => {
      const power = (wheel.side === 'left' ? left : right) / most;
      const speed = this.hardware.wheelSpeed(i);
      if (!pulling.includes(wheel)) return this.hardware.driveWheel(i, { speed, limit: 0 });
      const { speed: target, limit } = motorOrder(driveMotor, power, speed);
      this.hardware.driveWheel(i, { speed: target, limit: limit / on[wheel.side] });
      this.state.current += batteryCurrent(driveMotor, power, speed) / on[wheel.side];
    });
  }

  private squeeze(dt: number): void {
    const [first] = this.fingers;
    if (!first) return;
    const positions = this.fingers.map((finger) => this.hardware.joint(finger).position);
    const target = clawTarget(
      this.state.claw,
      this.clawGoal,
      first,
      this.isLimp && !this.robot.gripper.closedByBand ? LIMP * this.fingerReach : this.fingerReach,
      positions,
      dt,
    );
    for (const finger of this.fingers) this.hardware.pullJoint(finger.id, target);
  }

  private get isLimp(): boolean {
    return this.isBroken('hand');
  }

  private isBroken(part: Breakable): boolean {
    return this.state.broken.includes(part);
  }

  /** Rollers pull only while the claw is closed around what they pull in. */
  private rolling(id: string): number {
    return this.state.grip ? (this.state.rolls[id] ?? 0) : 0;
  }

  /** What the joint it follows adds to a joint's own target. */
  private leadOf({ follows }: Joint): Reading {
    const other = this.robot.joints.find(({ id }) => id === follows?.joint);
    if (!other || !follows) return STILL;
    const { position, speed } = this.hardware.joint(other);
    return { position: follows.ratio * position, speed: follows.ratio * speed };
  }
}

/** What the motors of both sides do together, as forward and turn. */
const orderOf = (left: number, right: number): DriveOrder => ({
  forward: (left + right) / 2,
  turn: (right - left) / 2,
});
