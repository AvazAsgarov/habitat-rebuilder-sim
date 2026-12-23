/** The program on the robot: turns commands into motor orders. Knows nothing about the engine. */
import { clamp } from '../../shared/math';
import type { Joint, RobotDefinition } from '../../robots/types';
import type { JointState, RobotCommand } from '../types';
import { ArmJoint, type ArmJointState, type Reading } from './arm-joint';
import { clawTarget, reachOf, type ClawState } from './gripper';
import { resolveLevels, type JointValues } from './kinematics';
import { batteryCurrent, motorOrder, type MotorOrder } from './motor';

/** What the controller needs from the robot's body. */
export interface RobotHardware {
  joint(joint: Joint): Reading;
  wheelSpeed(index: number): number;
  driveJoint(id: string, order: MotorOrder): void;
  driveWheel(index: number, order: MotorOrder): void;
  /** Pulls a finger towards a position like a spring. */
  pullJoint(id: string, position: number): void;
}

interface OwnState {
  /** Switched off at the end of the match: it stands still and holds what it holds. */
  off: boolean;
  /** Closed or open, as last commanded. */
  grip: boolean;
  /** How far each finger opens in the last requested pose. */
  open: number;
  claw: ClawState;
  /** Battery current of all motors; servos are not included. */
  current: number;
}

export interface ControllerState extends OwnState {
  readonly arms: Readonly<Record<string, ArmJointState>>;
}

const STILL: Reading = { position: 0, speed: 0 };

export class RobotController {
  /** Joint positions in the start pose. */
  readonly startJoints: JointValues;
  private readonly fingers: readonly Joint[];
  private readonly fingerReach: number;
  private readonly arms: ReadonlyMap<string, ArmJoint>;
  private readonly state: OwnState;

  constructor(
    private readonly robot: RobotDefinition,
    private readonly hardware: RobotHardware,
  ) {
    const { start } = robot.poses;
    const { gripper, joints } = robot;
    this.fingers = joints.filter(({ id }) => gripper.joints.includes(id));
    const fingerOpenings = Object.fromEntries(gripper.joints.map((id) => [id, start.open]));
    const targets = { ...start.joints, ...fingerOpenings };
    this.startJoints = resolveLevels(robot, targets);
    this.arms = new Map(
      joints
        .filter((joint) => !this.fingers.includes(joint))
        .map((joint) => [
          joint.id,
          new ArmJoint(robot, joint, targets[joint.id] ?? 0, this.startJoints),
        ]),
    );
    this.fingerReach = Math.min(
      ...this.fingers.map(({ child, drive }) =>
        reachOf(
          drive.type === 'servo' ? drive.strength : drive.motor.stallTorque,
          robot.parts.find((part) => part.id === child)!.mass,
        ),
      ),
    );
    this.state = {
      off: false,
      grip: false,
      open: start.open,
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
  step(wanted: RobotCommand | null, dt: number): void {
    const { state } = this;
    const command = state.off ? null : wanted;
    state.current = 0;
    this.drive(command?.forward ?? 0, command?.turn ?? 0);
    if (command) state.grip = command.grip;
    if (command?.pose) {
      const pose = this.robot.poses[command.pose];
      state.open = pose.open;
      for (const [id, target] of Object.entries(pose.joints)) this.arms.get(id)?.goTo(target);
    }
    for (const [id, arm] of this.arms) {
      arm.advance(command?.jog[id] ?? 0, dt);
      const { order, current } = arm.control(
        this.hardware.joint(arm.joint),
        this.levelOf(arm.joint),
        dt,
      );
      this.hardware.driveJoint(id, order);
      state.current += current;
    }
    this.squeeze(dt);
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
        const arm = this.arms.get(joint.id);
        if (!arm) return [joint.id, { position: now.position, target: this.clawGoal }];
        const target = arm.target(this.levelOf(joint).position);
        return [joint.id, { position: arm.unwrap(now, target).position, target }];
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
    if (this.state.off) return this.state.claw.position;
    return this.state.grip ? this.robot.gripper.closed : this.state.open;
  }

  /** Forward and turn mix to the power of the two sides; the wheels of a side share its motor. */
  private drive(forward: number, turn: number): void {
    const left = clamp(forward, -1, 1) - clamp(turn, -1, 1);
    const right = clamp(forward, -1, 1) + clamp(turn, -1, 1);
    const most = Math.max(1, Math.abs(left), Math.abs(right));
    const { driveMotor, wheels } = this.robot;
    wheels.forEach((wheel, i) => {
      const share = wheels.filter(({ side }) => side === wheel.side).length;
      const power = (wheel.side === 'left' ? left : right) / most;
      const speed = this.hardware.wheelSpeed(i);
      const { speed: target, limit } = motorOrder(driveMotor, power, speed);
      this.hardware.driveWheel(i, { speed: target, limit: limit / share });
      this.state.current += batteryCurrent(driveMotor, power, speed) / share;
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
      this.fingerReach,
      positions,
      dt,
    );
    for (const finger of this.fingers) this.hardware.pullJoint(finger.id, target);
  }

  private levelOf(joint: Joint): Reading {
    const other = this.robot.joints.find(({ id }) => id === joint.levels);
    return other ? this.hardware.joint(other) : STILL;
  }
}
