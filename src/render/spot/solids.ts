/**
 * The simple shapes of one picture: what the physics knows of robots, pieces and containers. They tell
 * where two things touch, and what stands in front of what, without asking the graphics card.
 */
import {
  add,
  clamp,
  conjugate,
  IDENTITY,
  rotate,
  type Transform,
  type Vec3,
} from '../../shared/math';
import { compose } from '../../shared/transform';
import type { RobotDefinition, Shape } from '../../robots/types';
import type { SceneFrame, WorldSetup } from '../../sim/types';
import { getRobot } from '../../robots/index';
import {
  BUMPER,
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  insideHalf,
  WALL_HEIGHT,
  WALL_THICKNESS,
} from '../../spec/field';
import { CONE, pieceHeight, pieceRadius, type PieceKind } from '../../spec/pieces';
import { transformAt } from '../robots/gearing';

/** Around their own middle, with the axis of round ones along y. */
type Form =
  | { readonly type: 'box'; readonly half: Vec3 }
  /** `tip` is the radius at the top; the same as below for a cylinder. */
  | { readonly type: 'round'; readonly radius: number; readonly tip: number; readonly half: number }
  /** The four walls of a container, without its floor. Its origin is on the mat. */
  | { readonly type: 'bin' };

export interface Solid {
  readonly form: Form;
  readonly place: Transform;
  /** A ball round all of it. */
  readonly middle: Vec3;
  readonly reach: number;
}

export interface RobotSolids {
  readonly drivetrain: readonly Solid[];
  /** They are part of the drivetrain, too. */
  readonly wheels: readonly Solid[];
  readonly mechanism: readonly Solid[];
}

export interface Solids {
  readonly pieces: readonly Solid[];
  readonly robots: readonly RobotSolids[];
}

const solid = (form: Form, place: Transform): Solid => ({
  form,
  place,
  middle: form.type === 'bin' ? raise(place.position, CONTAINER.height / 2) : place.position,
  reach: reachOf(form),
});

const raise = ([x, y, z]: Vec3, by: number): Vec3 => [x, y + by, z];

function reachOf(form: Form): number {
  if (form.type === 'box') return Math.hypot(...form.half);
  if (form.type === 'round') return Math.hypot(Math.max(form.radius, form.tip), form.half);
  return Math.hypot(CONTAINER.topLength, CONTAINER.topWidth, CONTAINER.height) / 2;
}

const box = (half: Vec3, position: Vec3): Solid =>
  solid({ type: 'box', half }, { position, rotation: IDENTITY });

/** The containers, in the order of CONTAINER_SPOTS. */
export const BINS: readonly Solid[] = CONTAINER_SPOTS.map(({ position }) =>
  solid({ type: 'bin' }, { position, rotation: IDENTITY }),
);

const RIM_POINTS = 12;
const RAIL = 0.026;
const OUT = FIELD_SIZE / 2 + WALL_THICKNESS / 2;
/** What else can stand in the way. The sheets of the wall are clear. */
export const FIELD: readonly Solid[] = [
  box(
    [FIELD_SIZE / 2, BUMPER.height / 2, BUMPER.flatTop / 2],
    [0, BUMPER.height / 2, BUMPER.centerZ],
  ),
  ...[-OUT, OUT].flatMap((out) => [
    box([OUT, RAIL / 2, WALL_THICKNESS / 2], [0, WALL_HEIGHT - RAIL / 2, out]),
    box([WALL_THICKNESS / 2, RAIL / 2, OUT], [out, WALL_HEIGHT - RAIL / 2, 0]),
  ]),
];

export function solidsOf(setup: WorldSetup, scene: SceneFrame): Solids {
  return {
    pieces: setup.pieces.map(({ kind }, i) => solid(pieceForm(kind), transformAt(scene.pieces, i))),
    robots: setup.robots.map(({ robotId }, i) => robotSolids(getRobot(robotId), scene.robots[i]!)),
  };
}

const pieceForm = (kind: PieceKind): Form => ({
  type: 'round',
  radius: pieceRadius(kind),
  tip: kind === 'cone' ? CONE.tipRadius : pieceRadius(kind),
  half: pieceHeight(kind) / 2,
});

/** Points on the two rims of a piece. All of it lies between them. */
export function rimsOf(kind: PieceKind, { position, rotation }: Transform): Vec3[] {
  const [half, radius] = [pieceHeight(kind) / 2, pieceRadius(kind)];
  const rings = [
    [radius, -half],
    [kind === 'cone' ? CONE.tipRadius : radius, half],
  ] as const;
  return rings.flatMap(([r, y]) =>
    Array.from({ length: RIM_POINTS }, (_, i): Vec3 => {
      const angle = (2 * Math.PI * i) / RIM_POINTS;
      return add(position, rotate(rotation, [r * Math.cos(angle), y, r * Math.sin(angle)]));
    }),
  );
}

function formOf(shape: Shape): Form {
  if (shape.type === 'box') {
    const [x, y, z] = shape.size;
    return { type: 'box', half: [x / 2, y / 2, z / 2] };
  }
  return { type: 'round', radius: shape.radius, tip: shape.radius, half: shape.length / 2 };
}

export const isCone = (form: Form): boolean => form.type === 'round' && form.tip !== form.radius;

/** The axis of a wheel is z, that of a cylinder is y. */
const WHEEL_TURN = [Math.SQRT1_2, 0, 0, Math.SQRT1_2] as const;

export function robotSolids(robot: RobotDefinition, values: Float32Array): RobotSolids {
  const of = (role: 'drivetrain' | 'mechanism'): Solid[] =>
    robot.parts.flatMap((part, i) => {
      if (part.role !== role) return [];
      const at = transformAt(values, i);
      return [...part.colliders, ...(part.covers ?? [])].map(
        ({ shape, at: position, rotation = IDENTITY }) =>
          solid(formOf(shape), compose(at, { position, rotation })),
      );
    });
  const wheels = robot.wheels.map(({ radius, width }, i) =>
    solid(
      { type: 'round', radius, tip: radius, half: width / 2 },
      compose(transformAt(values, robot.parts.length + i), {
        position: [0, 0, 0],
        rotation: WHEEL_TURN,
      }),
    ),
  );
  return { drivetrain: [...of('drivetrain'), ...wheels], wheels, mechanism: of('mechanism') };
}

/** Metres from a point to the surface, negative inside. */
export function distanceTo({ form, place }: Solid, point: Vec3): number {
  return distanceIn(form, toLocal(place, point));
}

const toLocal = ({ position, rotation }: Transform, [x, y, z]: Vec3): Vec3 =>
  rotate(conjugate(rotation), [x - position[0], y - position[1], z - position[2]]);

function distanceIn(form: Form, [x, y, z]: Vec3): number {
  if (form.type === 'box') {
    const [a, b, c] = form.half;
    return outside(Math.abs(x) - a, Math.abs(y) - b, Math.abs(z) - c);
  }
  if (form.type === 'round') return roundDistance(form, Math.hypot(x, z), y);
  const { height, wall } = CONTAINER;
  const half = insideHalf(clamp(y, 0, height));
  const [a, b] = [Math.abs(x) - half.x, Math.abs(z) - half.z];
  // Behind the inner face, and before the outer one. The walls lean, but by so little that the
  // distance to the side is nearly the true one.
  const behind = -outside(a, b);
  return outside(behind, -behind - wall, y - height);
}

/** From distances to the flat sides of a shape: along the nearest one, or round a corner. */
function outside(a: number, b: number, c = -Infinity): number {
  const most = Math.max(a, b, c);
  if (most <= 0) return most;
  const [x, y, z] = [Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)];
  return Math.sqrt(x * x + y * y + z * z);
}

/** For something round, seen from the side: how far out from its axis, and how high. */
function roundDistance(
  { radius, tip, half }: Extract<Form, { type: 'round' }>,
  out: number,
  up: number,
): number {
  if (radius === tip) return outside(out - radius, Math.abs(up) - half);
  // Nearest point of the slope, and of the flat ends.
  const [dx, dy] = [tip - radius, 2 * half];
  const along = clamp(((out - radius) * dx + (up + half) * dy) / (dx * dx + dy * dy), 0, 1);
  const slope = Math.hypot(out - radius - along * dx, up + half - along * dy);
  const isUnder = up < 0;
  const end = Math.hypot(Math.max(0, out - (isUnder ? radius : tip)), Math.abs(up) - half);
  const width = radius + dx * clamp((up + half) / dy, 0, 1);
  const isInside = Math.abs(up) < half && out < width;
  return (isInside ? -1 : 1) * Math.min(slope, end);
}

/** Metres that a line of sight may miss a surface by. */
const TOUCHES = 3e-4;
const STEPS = 60;

/** Does it stand in the way from a point, in this direction and up to this distance? */
export function blocks(solid: Solid, from: Vec3, way: Vec3, far: number): boolean {
  const { form, place, middle, reach } = solid;
  const [mx, my, mz] = [middle[0] - from[0], middle[1] - from[1], middle[2] - from[2]];
  const nearest = clamp(mx * way[0] + my * way[1] + mz * way[2], 0, far);
  const [ax, ay, az] = [mx - nearest * way[0], my - nearest * way[1], mz - nearest * way[2]];
  if (ax * ax + ay * ay + az * az > reach * reach) return false;
  const start = toLocal(place, from);
  const along = rotate(conjugate(place.rotation), way);
  if (form.type === 'box') return crosses(form.half, start, along, far);
  const [vx, vy, vz] = along;
  const end = Math.min(far, nearest + reach);
  let t = Math.max(0, nearest - reach);
  for (let i = 0; i < STEPS && t < end; i++) {
    const room = distanceIn(form, [start[0] + t * vx, start[1] + t * vy, start[2] + t * vz]);
    if (room < TOUCHES) return true;
    t += 0.97 * room;
  }
  return false;
}

/** The same for a box around the origin. A robot is made of a hundred of them, so this is exact. */
function crosses(half: Vec3, from: Vec3, way: Vec3, far: number): boolean {
  let [enter, leave] = [0, far];
  for (let i = 0; i < 3; i++) {
    const [at, speed, room] = [from[i]!, way[i]!, half[i]! + TOUCHES];
    if (Math.abs(speed) < 1e-12) {
      if (Math.abs(at) > room) return false;
      continue;
    }
    const [one, other] = [(-room - at) / speed, (room - at) / speed];
    enter = Math.max(enter, Math.min(one, other));
    leave = Math.min(leave, Math.max(one, other));
  }
  return enter < leave;
}

const surfaces = new WeakMap<Solid, readonly Vec3[]>();

/** Points all over the surface, close enough together to find where something touches it. */
export function pointsOn(solid: Solid): readonly Vec3[] {
  const known = surfaces.get(solid) ?? spreadOver(solid);
  surfaces.set(solid, known);
  return known;
}

function spreadOver({ form, place }: Solid): Vec3[] {
  if (form.type === 'bin') return [];
  const local = form.type === 'box' ? boxPoints(form.half) : roundPoints(form);
  return local.map((point) => {
    const [x, y, z] = rotate(place.rotation, point);
    return [x + place.position[0], y + place.position[1], z + place.position[2]];
  });
}

const GRID = 0.012;

const spread = (half: number): number[] => {
  const steps = Math.max(1, Math.ceil((2 * half) / GRID));
  return Array.from({ length: steps + 1 }, (_, i) => half * ((2 * i) / steps - 1));
};

function boxPoints([a, b, c]: Vec3): Vec3[] {
  const [xs, ys, zs] = [spread(a), spread(b), spread(c)];
  return [
    ...ys.flatMap((y) =>
      zs.flatMap((z): Vec3[] => [
        [-a, y, z],
        [a, y, z],
      ]),
    ),
    ...xs.flatMap((x) =>
      zs.flatMap((z): Vec3[] => [
        [x, -b, z],
        [x, b, z],
      ]),
    ),
    ...xs.flatMap((x) =>
      ys.flatMap((y): Vec3[] => [
        [x, y, -c],
        [x, y, c],
      ]),
    ),
  ];
}

const ROUND = 72;

function roundPoints({ radius, tip, half }: Extract<Form, { type: 'round' }>): Vec3[] {
  const rings = [
    ...spread(half).map((y) => [radius + ((tip - radius) * (y + half)) / (2 * half), y] as const),
    ...[0, 0.5].flatMap((share) => [
      [share * radius, -half] as const,
      [share * tip, half] as const,
    ]),
  ];
  return rings.flatMap(([r, y]) =>
    Array.from({ length: r > 0 ? ROUND : 1 }, (_, i): Vec3 => {
      const angle = (2 * Math.PI * i) / ROUND;
      return [r * Math.cos(angle), y, r * Math.sin(angle)];
    }),
  );
}
