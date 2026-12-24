/** Collision shapes in the engine's own form. */
import type Jolt from 'jolt-physics/wasm';
import { sub, type Vec3 } from '../../shared/math';
import { solidsOf } from '../../robots/placing';
import type { Collider, Part, Shape, Wheel } from '../../robots/types';
import type { Material } from '../../spec/materials';
import type { Passes, Surface } from './body';
import { LAYER, type Engine, type Layer } from './engine';

/** Edges are rounded by this much; the outer size stays the same. */
const EDGE_RADIUS = 0.001;
/** Turns a cylinder's axis from y to z. */
const Y_TO_Z = [Math.SQRT1_2, 0, 0, Math.SQRT1_2] as const;

export function cylinder(
  engine: Engine,
  radius: number,
  length: number,
): Jolt.CylinderShapeSettings {
  return new engine.jolt.CylinderShapeSettings(
    length / 2,
    radius,
    Math.min(EDGE_RADIUS, length / 4, radius / 2),
  );
}

export function box(engine: Engine, size: Vec3): Jolt.BoxShapeSettings {
  const half: Vec3 = [size[0] / 2, size[1] / 2, size[2] / 2];
  return new engine.jolt.BoxShapeSettings(
    engine.vector(half),
    Math.min(EDGE_RADIUS, ...half.map((side) => side / 2)),
  );
}

/** The smallest solid without dents around some points. */
export function hull(engine: Engine, points: readonly Vec3[]): Jolt.ShapeSettings {
  const settings = new engine.jolt.ConvexHullShapeSettings();
  for (const point of points) settings.mPoints.push_back(engine.vector(point));
  settings.mMaxConvexRadius = EDGE_RADIUS;
  settings.mHullTolerance = 0.0001;
  return settings;
}

/** A cone standing on y = -height / 2, with its centre of mass at a given height above its base. */
export function cone(
  engine: Engine,
  size: { radius: number; tipRadius: number; height: number; centerOfMass: number },
): Jolt.ShapeSettings {
  const solid = new engine.jolt.TaperedCylinderShapeSettings(
    size.height / 2,
    size.tipRadius,
    size.radius,
    EDGE_RADIUS,
  );
  return withCenterOfMass(engine, solid, [0, size.centerOfMass - size.height / 2, 0]);
}

export function wheelShape(
  engine: Engine,
  wheel: Pick<Wheel, 'radius' | 'width'>,
): Jolt.ShapeSettings {
  return new engine.jolt.RotatedTranslatedShapeSettings(
    engine.vector([0, 0, 0]),
    engine.rotation(Y_TO_Z),
    cylinder(engine, wheel.radius, wheel.width),
  );
}

const simple = (engine: Engine, shape: Shape): Jolt.ConvexShapeSettings =>
  shape.type === 'box' ? box(engine, shape.size) : cylinder(engine, shape.radius, shape.length);

/** So little, in kg per cubic metre, that covers and guards do not change the balance of a part. */
const NEXT_TO_NOTHING = 1;

function light<T extends Jolt.ConvexShapeSettings>(shape: T): T {
  shape.mDensity = NEXT_TO_NOTHING;
  return shape;
}

/** A robot part as one rigid shape around its origin: colliders, then covers, then guards. */
export function partShape(
  engine: Engine,
  part: Part,
  guards: readonly Guard[] = [],
): Jolt.ShapeSettings {
  const compound = compoundOf(engine, [
    ...part.colliders.map((collider) => ({ ...collider, shape: simple(engine, collider.shape) })),
    ...(part.covers ?? []).map((cover) => ({
      ...cover,
      shape: light(simple(engine, cover.shape)),
    })),
    ...guards.map(({ at, radius, width }) => ({
      shape: light(cylinder(engine, radius, width)),
      at: sub(at, part.at),
      rotation: Y_TO_Z,
    })),
  ]);
  return part.centerOfMass ? withCenterOfMass(engine, compound, part.centerOfMass) : compound;
}

/** A disc in the place of a wheel, in the robot frame. */
export type Guard = Pick<Wheel, 'at' | 'radius' | 'width'>;

interface Placed extends Omit<Collider, 'shape' | 'material'> {
  readonly shape: Jolt.ShapeSettings;
}

export function compoundOf(engine: Engine, shapes: readonly Placed[]): Jolt.ShapeSettings {
  const compound = new engine.jolt.StaticCompoundShapeSettings();
  for (const { shape, at, rotation } of shapes) {
    compound.AddShapeShapeSettings(
      engine.vector(at),
      engine.rotation(rotation ?? [0, 0, 0, 1]),
      shape,
      0,
    );
  }
  return compound;
}

/** The lowest bits of the engine's sub-shape number: the index in a compound of `count` shapes. */
const indexIn = (count: number, subShape: number): number =>
  subShape & (2 ** Math.ceil(Math.log2(count)) - 1);

/** Reads the touched collider's material from the engine's sub-shape number. */
export function partSurface(part: Part, guards: readonly Guard[] = []): Surface {
  const materials = [
    ...solidsOf(part).map(({ material }) => material),
    ...guards.map((): Material => 'wheel'),
  ];
  const [first] = materials;
  if (first && materials.every((material) => material === first)) return first;
  return (subShape) => materials[indexIn(materials.length, subShape)]!;
}

const NONE: readonly Layer[] = [];
const GROUND: readonly Layer[] = [LAYER.ground];
const GROUND_AND_PIECES: readonly Layer[] = [LAYER.ground, LAYER.piece];

/**
 * Guards are there for walls and other robots only: the wheel itself meets the rest. And the chains
 * below the frame do not scrape over the bumper, where a robot could get stuck on them.
 */
export function partPasses(part: Part, guards: readonly Guard[]): Passes {
  const covers = part.colliders.length;
  const first = solidsOf(part).length;
  const count = first + guards.length;
  return (subShape) => {
    const index = indexIn(count, subShape);
    if (index >= first) return GROUND_AND_PIECES;
    return index >= covers && part.role === 'drivetrain' ? GROUND : NONE;
  };
}

function withCenterOfMass(
  engine: Engine,
  shape: Jolt.ShapeSettings,
  wanted: Vec3,
): Jolt.ShapeSettings {
  const now = shape.Create().Get().GetCenterOfMass();
  const offset = sub(wanted, [now.GetX(), now.GetY(), now.GetZ()]);
  return new engine.jolt.OffsetCenterOfMassShapeSettings(engine.vector(offset), shape);
}
