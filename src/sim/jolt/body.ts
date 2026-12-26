/** One body of the engine together with what the simulator knows about it. */
import type Jolt from 'jolt-physics/wasm';
import { add, sub, type Quat, type Transform, type Vec3 } from '../../shared/math';
import type { Material } from '../../spec/materials';
import { cross } from '../../shared/transform';
import type { BodyRef } from '../types';
import type { Layer } from './engine';

/** One material, or a choice by the touched sub-shape (its engine number) and contact height. */
export type Surface = Material | ((subShape: number, height: number) => Material);

/** The layers that a sub-shape, named by its engine number, does not touch. */
export type Passes = (subShape: number) => readonly Layer[];
const NONE: readonly Layer[] = [];

export interface BodySpec {
  readonly ref: BodyRef;
  /** Freed by the engine once the body exists. */
  readonly shape: Jolt.ShapeSettings;
  readonly layer: Layer;
  readonly surface: Surface;
  readonly position?: Vec3;
  readonly rotation?: Quat;
  /** Fixed in place when missing. */
  readonly mass?: number;
  /** Turning mass about the z axis on top of its own, kg.m2: a motor turns along with a wheel. */
  readonly rotor?: number;
  readonly restitution?: number;
  /** It never moves or turns faster than this, in m/s and rad/s, whatever pushes it. */
  readonly maxSpeed?: number;
  readonly maxSpin?: number;
  /** A foam piece that this body presses against the floor counts as if it weighed this much, kg. */
  readonly pressedMass?: number;
  /** A roller that pulls pieces in: it turns on and on. */
  readonly rolls?: boolean;
  /** What a sub-shape passes through. Without it: nothing. */
  readonly passes?: Passes;
}

export const readVector = (v: Jolt.Vec3 | Jolt.RVec3): Vec3 => [v.GetX(), v.GetY(), v.GetZ()];
export const readQuat = (q: Jolt.Quat): Quat => [q.GetX(), q.GetY(), q.GetZ(), q.GetW()];

export class SimBody {
  readonly ref: BodyRef;
  readonly surface: Surface;
  readonly layer: Layer;
  readonly moves: boolean;
  /** In kg; 0 for what never moves. */
  readonly mass: number;
  readonly pressedMass: number | undefined;
  readonly rolls: boolean;
  readonly passes: Passes;
  /** Speeds at the end of the last step. The engine's own ones already include gravity while the
   * contacts of the next step are handled, which would make a held piece look as if it slid. */
  velocity: Vec3 = [0, 0, 0];
  spin: Vec3 = [0, 0, 0];
  /** Whether it touched anything at the start of the last step. */
  isTouched = false;
  /** No point of the body moves faster than this. */
  fastest = 0;
  private readonly reach: number;
  /** What the engine itself worked out from the mass: how easily the body moves, and turns. */
  readonly inverseMass: number;
  readonly inverseInertia: Vec3;

  constructor(
    /** Place in Engine.bodies. */
    readonly index: number,
    readonly native: Jolt.Body,
    spec: BodySpec,
  ) {
    this.ref = spec.ref;
    this.surface = spec.surface;
    this.layer = spec.layer;
    this.moves = spec.mass !== undefined;
    this.mass = spec.mass ?? 0;
    this.pressedMass = spec.pressedMass;
    this.rolls = spec.rolls ?? false;
    this.passes = spec.passes ?? (() => NONE);
    const bounds = native.GetShape().GetLocalBounds();
    this.reach = Math.max(bounds.mMin.Length(), bounds.mMax.Length());
    const motion = this.moves ? native.GetMotionProperties() : undefined;
    this.inverseMass = motion?.GetInverseMass() ?? 0;
    this.inverseInertia = motion ? readVector(motion.GetInverseInertiaDiagonal()) : [0, 0, 0];
  }

  readSpeeds(): void {
    if (!this.moves) return;
    this.velocity = readVector(this.native.GetLinearVelocity());
    this.spin = readVector(this.native.GetAngularVelocity());
    this.fastest = Math.hypot(...this.velocity) + Math.hypot(...this.spin) * this.reach;
  }

  get position(): Vec3 {
    return readVector(this.native.GetPosition());
  }

  get rotation(): Quat {
    return readQuat(this.native.GetRotation());
  }

  get transform(): Transform {
    return { position: this.position, rotation: this.rotation };
  }

  get centerOfMass(): Vec3 {
    return readVector(this.native.GetCenterOfMassPosition());
  }

  /** Speed of a point of the body, given in world coordinates. */
  velocityAt(point: Vec3): Vec3 {
    if (!this.moves) return [0, 0, 0];
    return add(this.velocity, cross(this.spin, sub(point, this.centerOfMass)));
  }
}
