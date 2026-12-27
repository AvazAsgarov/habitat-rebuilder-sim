/** Builds any robot definition out of engine bodies, joints and motors. */
import type Jolt from 'jolt-physics/wasm';
import {
  add,
  conjugate,
  dot,
  rotate,
  scale,
  sub,
  type Transform,
  type Vec3,
} from '../../shared/math';
import { partTransforms, type JointValues } from '../../robots/placing';
import type { Joint, Part, RobotDefinition, Wheel } from '../../robots/types';
import type { Team } from '../../spec/field';
import { DRIVE_ROTOR } from '../../spec/kit';
import { GRAVITY } from '../../spec/units';
import type { Push } from '../robot/hits';
import type { MotorOrder } from '../robot/motor';
import { apply, compose, inverse } from '../../shared/transform';
import { readVector, type SimBody } from './body';
import { LAYER, type Engine } from './engine';
import { chain, hingeJoint, link, sliderJoint, wheelJoint, type EngineJoint } from './joints';
import { partPasses, partShape, partSurface, wheelShape, type Guard } from './shapes';

/**
 * A foam piece would let a robot thousands of times heavier sink through it. Between a robot and the
 * floor it therefore counts as if it weighed this much (kg).
 */
const PIECE_MASS_UNDER_ROBOT = 0.25;
/** The hub of an omni wheel is this much smaller, so that only its tread touches the floor. */
const HUB_INSET = 0.002;
/** The guard of a wheel is this much smaller, so that the wheel itself still climbs what it meets. */
const GUARD_INSET = 0.003;
/**
 * kg.m2 that the hand of a lift gets on top of its own about the axis of its hinge. The spring of the
 * bars holds the whole robot by this one light part, and the easier that turns, the more rounds the
 * solver needs. Nobody can see it: the hand tips only together with the frame, which has sixty times
 * as much.
 */
const HAND_ROTOR = 0.001;
/**
 * A last net: m/s, and rad/s for all but the wheels and rollers. If the engine gets a push wrong, the
 * robot jumps a little and the match goes on. A robot drives at 1.7 m/s at most, but a single part of
 * it can come close to the limit for a step.
 */
const MAX_SPEED = 5;
const MAX_SPIN = 40;

type Side = Wheel['side'];

const ZERO: Vec3 = [0, 0, 0];
const NOT_YET = { speeds: [], yaw: 0 } as const;

export interface Reading {
  readonly position: number;
  readonly speed: number;
}

export class RobotBodies {
  /** The frame first, then the other parts and the wheels, in the order of the definition. */
  readonly bodies: readonly SimBody[];
  readonly wheels: readonly SimBody[];
  /**
   * The part of an omni wheel that rolls on the floor. The wheel itself stays on its axle and meets
   * pieces and walls: a tread that slides sideways under the robot would jump into them.
   */
  readonly treads: ReadonlyMap<number, SimBody>;
  private readonly parts = new Map<string, SimBody>();
  private readonly joints = new Map<string, EngineJoint>();
  private readonly wheelJoints: readonly EngineJoint[];
  private readonly treadJoints: ReadonlyMap<number, EngineJoint>;
  /** What makes the wheels of a side turn alike. */
  private readonly links: Readonly<Record<Side, readonly Jolt.Constraint[]>>;
  /** What makes the bars of a lift turn alike and keeps its hand level. */
  private readonly bars: readonly Jolt.Constraint[];
  /** Where the arm hangs on the drive base. */
  private readonly shoulders: readonly EngineJoint[];
  private readonly mass: number;
  private readonly halfTrack: number;
  /** Speeds of all bodies and the turning speed of the frame, right before a step. */
  private before: { readonly speeds: readonly Vec3[]; readonly yaw: number } = NOT_YET;

  /** The robot is built at the origin with every joint at zero; `place` puts it where it starts. */
  constructor(
    private readonly engine: Engine,
    readonly definition: RobotDefinition,
    team: Team,
  ) {
    const layer = LAYER[team];
    const addPart = (part: Part, index: number): SimBody => {
      const guards = index === 0 ? definition.wheels.map(guardOf) : [];
      const rolls = definition.joints.some(
        ({ child, max }) => child === part.id && max === Infinity,
      );
      return engine.add({
        ref: `robot:${team}:${part.role}`,
        shape: partShape(engine, part, guards),
        layer,
        surface: partSurface(part, guards),
        position: part.at,
        mass: part.mass,
        rotor: definition.joints.some(isLevel(part.id)) ? HAND_ROTOR : 0,
        pressedMass: PIECE_MASS_UNDER_ROBOT,
        rolls,
        passes: partPasses(part, guards),
        maxSpeed: MAX_SPEED,
        ...(!rolls && { maxSpin: MAX_SPIN }),
      });
    };
    /** All wheels of a side together turn the rotor in their motor along. */
    const rotorOf = ({ side }: Wheel): number =>
      DRIVE_ROTOR / definition.wheels.filter((wheel) => wheel.side === side).length;
    const addWheel = (wheel: Wheel): SimBody =>
      engine.add({
        ref: `robot:${team}:drivetrain`,
        shape: wheelShape(engine, isOmni(wheel) ? hubOf(wheel) : wheel),
        layer,
        surface: 'wheel',
        position: wheel.at,
        mass: isOmni(wheel) ? wheel.mass / 2 : wheel.mass,
        rotor: isOmni(wheel) ? 0 : rotorOf(wheel),
        pressedMass: PIECE_MASS_UNDER_ROBOT,
        maxSpeed: MAX_SPEED,
      });
    const addTread = (wheel: Wheel): SimBody =>
      engine.add({
        ref: `robot:${team}:drivetrain`,
        shape: wheelShape(engine, wheel),
        layer: LAYER.tread,
        surface: 'wheel',
        position: wheel.at,
        mass: wheel.mass / 2,
        rotor: rotorOf(wheel),
        maxSpeed: MAX_SPEED,
      });
    definition.parts.forEach((part, i) => this.parts.set(part.id, addPart(part, i)));
    this.wheels = definition.wheels.map(addWheel);
    this.bodies = [...this.parts.values(), ...this.wheels];
    const omnis = definition.wheels.flatMap((wheel, i) =>
      isOmni(wheel) ? [[i, wheel] as const] : [],
    );
    this.treads = new Map(omnis.map(([i, wheel]) => [i, addTread(wheel)]));

    const load = totalMass(definition) / definition.wheels.length;
    this.wheelJoints = definition.wheels.map((wheel, i) =>
      wheelJoint(engine, this.frame, this.wheels[i]!, wheel.at, load, false),
    );
    this.treadJoints = new Map(
      omnis.map(([i, { at }]) => [
        i,
        wheelJoint(engine, this.frame, this.treads.get(i)!, at, load, true),
      ]),
    );
    const linksOf = (side: Side): Jolt.Constraint[] => {
      const rolling = this.wheels.flatMap((wheel, i) =>
        definition.wheels[i]!.side === side ? [this.treads.get(i) ?? wheel] : [],
      );
      return rolling.slice(1).map((wheel, i) => chain(engine, rolling[i]!, wheel));
    };
    this.links = { left: linksOf('left'), right: linksOf('right') };
    for (const joint of definition.joints) this.joints.set(joint.id, this.addJoint(joint));
    this.bars = definition.joints.flatMap((joint) => this.addLink(joint));
    const roles = new Map(definition.parts.map(({ id, role }) => [id, role]));
    this.shoulders = definition.joints
      .filter(({ parent, child }) => roles.get(parent) !== roles.get(child))
      .map(({ id }) => this.joints.get(id)!);
    this.mass = totalMass(definition);
    this.halfTrack = Math.max(...definition.wheels.map(({ at }) => Math.abs(at[2])));
  }

  get frame(): SimBody {
    return this.bodies[0]!;
  }

  part(id: string): SimBody {
    return this.parts.get(id)!;
  }

  /** Stands the robot somewhere with its joints at given positions, at rest. */
  place(robot: Transform, joints: JointValues): void {
    const { definition, engine } = this;
    for (const [id, transform] of partTransforms(definition, joints)) {
      engine.place(this.part(id), compose(robot, transform));
    }
    definition.wheels.forEach((wheel, i) => {
      const place = compose(robot, { position: wheel.at, rotation: [0, 0, 0, 1] });
      engine.place(this.wheels[i]!, place);
      const tread = this.treads.get(i);
      if (tread) engine.place(tread, place);
    });
    this.forgetForces();
  }

  /** Carries the robot and some pieces to another place as one rigid thing, at rest. */
  carry(to: Transform, pieces: readonly SimBody[]): void {
    const move = compose(to, inverse(this.transform));
    for (const body of [...this.everything, ...pieces]) {
      this.engine.place(body, compose(move, body.transform));
    }
    this.forgetForces();
  }

  /** Puts the treads back on their axles after a step in which the robot slid past them. */
  centreTreads(): void {
    const robot = this.transform;
    const axle = rotate(robot.rotation, [0, 0, 1]);
    for (const [i, tread] of this.treads) {
      const { position } = tread;
      const offset = dot(sub(apply(robot, this.definition.wheels[i]!.at), position), axle);
      this.engine.move(tread, add(position, scale(axle, offset)));
    }
  }

  /** The robot frame: on the floor under the middle of the robot when it stands flat. */
  get transform(): Transform {
    const { at } = this.definition.parts[0]!;
    const { position, rotation } = this.frame;
    return { position: sub(position, rotate(rotation, at)), rotation };
  }

  joint({ id, type, parent, child, axis }: Joint): Reading {
    const joint = this.joints.get(id)!;
    const [a, b] = [this.part(parent), this.part(child)];
    const direction = rotate(a.rotation, axis);
    const speed =
      type === 'hinge'
        ? dot(sub(b.spin, a.spin), direction)
        : dot(sub(b.velocity, a.velocityAt(b.centerOfMass)), direction);
    return { position: joint.position(), speed };
  }

  /** Turning speed of a wheel against the frame, positive when it drives forward. */
  wheelSpeed(index: number): number {
    const axle = rotate(this.frame.rotation, [0, 0, -1]);
    const rolling = this.treads.get(index) ?? this.wheels[index]!;
    return dot(sub(rolling.spin, this.frame.spin), axle);
  }

  driveJoint(id: string, order: MotorOrder): void {
    this.joints.get(id)!.drive(order);
  }

  /** Without the link each wheel of that side turns as it wants. A saved state remembers it. */
  linkWheels(side: Side, isLinked: boolean): void {
    for (const link of this.links[side]) link.SetEnabled(isLinked);
  }

  driveWheel(index: number, order: MotorOrder): void {
    this.engine.refreshContacts(this.wheels[index]!);
    const tread = this.treads.get(index);
    if (!tread) return this.wheelJoints[index]!.drive(order);
    this.engine.refreshContacts(tread);
    this.treadJoints.get(index)!.drive(order);
    // The hub turns with its tread, with all the torque the motor could give.
    const limit = this.definition.driveMotor.stallTorque;
    this.wheelJoints[index]!.drive({ speed: this.wheelSpeed(index), limit });
  }

  /** Call it right before a step, so that `push` can tell afterwards what the step changed. */
  beforeStep(): void {
    this.before = {
      speeds: this.everything.map(({ native }) => readVector(native.GetLinearVelocity())),
      yaw: this.frame.spin[1],
    };
  }

  /**
   * What everything else pushed on the robot in the last step. That is the change of its momentum
   * without gravity. What the arm and the drive base gave each other is known from the joint between
   * them, so the two can be told apart.
   */
  push(dt: number): Push {
    let [drivetrain, mechanism]: [Vec3, Vec3] = [ZERO, ZERO];
    this.everything.forEach((body, i) => {
      const [x, y, z] = sub(body.velocity, this.before.speeds[i]!);
      const change = scale([x, y + GRAVITY * dt, z], body.mass);
      if (body.ref.endsWith('mechanism')) mechanism = add(mechanism, change);
      else drivetrain = add(drivetrain, change);
    });
    for (const shoulder of this.shoulders) {
      const carried = shoulder.carried();
      mechanism = sub(mechanism, carried);
      drivetrain = add(drivetrain, carried);
    }
    const toRobot = conjugate(this.frame.rotation);
    return {
      drivetrain: rotate(toRobot, scale(drivetrain, 1 / this.mass)),
      mechanism: rotate(toRobot, scale(mechanism, 1 / this.mass)),
      turn: (this.frame.spin[1] - this.before.yaw) * this.halfTrack,
    };
  }

  /** Pulls a gripper joint towards a position like a spring. */
  pullJoint(id: string, position: number): void {
    this.joints.get(id)!.pull(position);
  }

  /** Force each finger pressed with in the last step, in N. */
  fingerForces(dt: number): number[] {
    return this.definition.gripper.joints.map((id) => Math.abs(this.joints.get(id)!.effort()) / dt);
  }

  private addJoint(joint: Joint): EngineJoint {
    const parent = this.part(joint.parent);
    const child = this.part(joint.child);
    const { gripper, parts } = this.definition;
    if (joint.type === 'hinge') return hingeJoint(this.engine, parent, child, joint);
    const spring =
      gripper.joints.includes(joint.id) && joint.drive.type === 'servo'
        ? {
            mass: parts.find((part) => part.id === joint.child)!.mass,
            force: joint.drive.strength,
          }
        : undefined;
    return sliderJoint(this.engine, parent, child, joint, spring);
  }

  private addLink({ child, axis, drive, follows }: Joint): Jolt.Constraint[] {
    if (drive.type !== 'link' || !follows) return [];
    const lead = this.definition.joints.find((joint) => joint.id === follows.joint)!;
    // What undoes the turn of the other joint keeps still against what that one hangs on.
    const along = this.part(follows.ratio === 1 ? lead.child : lead.parent);
    return [link(this.engine, along, this.part(child), axis, drive)];
  }

  private get everything(): SimBody[] {
    return [...this.bodies, ...this.treads.values()];
  }

  private forgetForces(): void {
    const joints = [this.wheelJoints, this.treadJoints.values(), this.joints.values()];
    const natives = joints.flatMap((some) => Array.from(some, ({ native }) => native));
    const { left, right } = this.links;
    for (const native of [...natives, ...left, ...right, ...this.bars]) native.ResetWarmStart();
  }
}

/** Is this part kept level by the bars of a lift? */
const isLevel =
  (part: string) =>
  ({ child, drive, follows }: Joint): boolean =>
    child === part && drive.type === 'link' && follows?.ratio === -1;

const isOmni = (wheel: Wheel): boolean => wheel.type === 'omni';

const hubOf = ({ radius, width }: Wheel) => ({ radius: radius - HUB_INSET, width });

/**
 * Wheels weigh a fiftieth of the robot. When a wall stops only the wheel, the engine cannot pass that
 * on to the robot in one step: the robot pushes its wheel through the wall, and there it hooks on.
 * A guard in the same place belongs to the frame, so the wall stops the whole robot at once.
 */
const guardOf = ({ at, radius, width }: Wheel): Guard => ({
  at,
  radius: radius - GUARD_INSET,
  width,
});

export const totalMass = (robot: RobotDefinition): number =>
  [...robot.parts, ...robot.wheels].reduce((sum, { mass }) => sum + mass, 0);
