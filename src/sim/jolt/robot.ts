/** Builds any robot definition out of engine bodies, joints and motors. */
import type Jolt from 'jolt-physics/wasm';
import { add, dot, rotate, scale, sub, type Transform } from '../../shared/math';
import { partTransforms, type JointValues } from '../../robots/placing';
import type { Joint, Part, RobotDefinition, Wheel } from '../../robots/types';
import type { Team } from '../../spec/field';
import { DRIVE_ROTOR } from '../../spec/kit';
import type { MotorOrder } from '../robot/motor';
import { apply, compose, inverse } from '../../shared/transform';
import type { SimBody } from './body';
import { LAYER, type Engine } from './engine';
import { chain, hingeJoint, sliderJoint, wheelJoint, type EngineJoint } from './joints';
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
  private readonly chains: readonly Jolt.Constraint[];

  /** The robot is built at the origin with every joint at zero; `place` puts it where it starts. */
  constructor(
    private readonly engine: Engine,
    readonly definition: RobotDefinition,
    team: Team,
  ) {
    const layer = LAYER[team];
    const addPart = (part: Part, index: number): SimBody => {
      const guards = index === 0 ? definition.wheels.map(guardOf) : [];
      return engine.add({
        ref: `robot:${team}:${part.role}`,
        shape: partShape(engine, part, guards),
        layer,
        surface: partSurface(part, guards),
        position: part.at,
        mass: part.mass,
        pressedMass: PIECE_MASS_UNDER_ROBOT,
        rolls: definition.joints.some(({ child, max }) => child === part.id && max === Infinity),
        passes: partPasses(part, guards),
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
    this.chains = (['left', 'right'] as const).flatMap((side) => {
      const rolling = this.wheels.flatMap((wheel, i) =>
        definition.wheels[i]!.side === side ? [this.treads.get(i) ?? wheel] : [],
      );
      return rolling.slice(1).map((wheel, i) => chain(engine, rolling[i]!, wheel));
    });
    for (const joint of definition.joints) this.joints.set(joint.id, this.addJoint(joint));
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
    for (const body of [...this.bodies, ...this.treads.values(), ...pieces]) {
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

  /** Pulls a gripper joint towards a position like a spring. */
  pullJoint(id: string, position: number): void {
    this.joints.get(id)!.pull(position);
  }

  /** Force each finger pressed with in the last step, in N. */
  fingerForces(dt: number): number[] {
    return this.definition.gripper.joints.map((id) => this.joints.get(id)!.effort() / dt);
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

  private forgetForces(): void {
    const joints = [this.wheelJoints, this.treadJoints.values(), this.joints.values()];
    const natives = joints.flatMap((some) => Array.from(some, ({ native }) => native));
    for (const native of [...natives, ...this.chains]) native.ResetWarmStart();
  }
}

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
