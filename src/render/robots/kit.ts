/** Building blocks that look like the parts of the REV kit. Sizes: docs/robots/rev-kit.md. */
import { CatmullRomCurve3, Matrix4, Quaternion, Vector3 } from 'three';
import type { RobotDefinition } from '../../robots/types';
import {
  conjugate,
  dot,
  fromAxisAngle,
  multiply,
  rotate,
  sub,
  type Quat,
  type Vec3,
} from '../../shared/math';
import { EXTRUSION } from '../../spec/kit';
import {
  ALUMINIUM,
  BLACK_PART,
  CABLE_RED,
  CHARCOAL,
  HOLE,
  NYLON,
  ORANGE,
  STEEL,
} from '../shade/palette';
import { circle, roundedRect, type Axis, type Finish, Sculpt, type Outline } from '../shade/sculpt';
import { partOf } from './colliders';
import { draws, type Draw, type Gearing } from './types';

export { EXTRUSION };
const M3 = 0.003;

/** One face of the extrusion from corner to corner, repeated around it. */
const around = (face: Outline): Outline =>
  [0, 1, 2, 3].flatMap((quarter) => {
    const [cos, sin] = [[1, 0] as const, [0, 1] as const, [-1, 0] as const, [0, -1] as const][
      quarter
    ]!;
    return face.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos] as const);
  });

const H = EXTRUSION / 2;
const CORNER = 0.0006;
/** Half the opening of a slot: a 3 mm screw fits through, its head does not. */
const SLOT = 0.0017;
const DEEP = H - 0.0045;
/** From the side nobody sees how a slot gets wider inside. */
const PROFILE = around([
  [H, -H + CORNER],
  [H, -SLOT],
  [DEEP, -SLOT],
  [DEEP, SLOT],
  [H, SLOT],
  [H, H - CORNER],
]);
/** The true cross-section, for the ends that can be seen. */
const SECTION = around([
  [H, -H + CORNER],
  [H, -SLOT],
  [H - 0.0015, -SLOT],
  [H - 0.0015, -0.00285],
  [H - 0.0029, -0.00285],
  [DEEP, -0.0013],
  [DEEP, 0.0013],
  [H - 0.0029, 0.00285],
  [H - 0.0015, 0.00285],
  [H - 0.0015, SLOT],
  [H, SLOT],
  [H, H - CORNER],
]);
/** Holes for a 3 mm thread, one in the middle and one in each corner. */
const TAPPED: Outline = [
  [0, 0],
  [0.005, 0.005],
  [-0.005, 0.005],
  [-0.005, -0.005],
  [0.005, -0.005],
];

const ALONG: Record<Axis, Quat | null> = {
  x: fromAxisAngle([0, 1, 0], Math.PI / 2),
  y: fromAxisAngle([1, 0, 0], -Math.PI / 2),
  z: null,
};

/**
 * 15 mm aluminium extrusion with a slot in every face. `open` names the ends that nothing covers:
 * -1 is the one at the lower end of the axis.
 */
export function extrusion(
  s: Sculpt,
  length: number,
  at: Vec3,
  axis: Axis,
  open: readonly (-1 | 1)[] = [],
): void {
  s.finish(ALUMINIUM).within(at, ALONG[axis], () => {
    s.prism(PROFILE, length, {
      divisions: Math.max(1, Math.round(length / 0.045)),
      dim: (x, y) => (Math.max(Math.abs(x), Math.abs(y)) < H - 0.0005 ? 0.22 : 1),
    });
    if (open.length === 0) return;
    const ends = (lift: number): number[] => open.map((end) => end * (length / 2 + lift));
    s.finish(HOLE).face(PROFILE, ends(0.0001));
    s.finish(ALUMINIUM).face(SECTION, ends(0.0002));
    s.finish(HOLE);
    for (const [x, y] of TAPPED) s.face(circle(0.00125, 6, x, y), ends(0.0003));
  });
}

/** Button-head screw; `axis` points out of the surface. */
export function bolt(s: Sculpt, at: Vec3, axis: Axis, sign: 1 | -1 = 1): void {
  const up: Vec3 = [axis === 'x' ? sign : 0, axis === 'y' ? sign : 0, axis === 'z' ? sign : 0];
  const lift = (d: number): Vec3 => [at[0] + up[0] * d, at[1] + up[1] * d, at[2] + up[2] * d];
  s.finish(STEEL).cylinder(M3 * 0.92, 0.0018, lift(0.0009), axis, 8, 0.0006);
  s.finish(HOLE).cylinder(M3 * 0.42, 0.0004, lift(0.0018), axis, 6, 0);
}

/** Dark discs on both faces of a plate that lies in the xy plane. */
export function holes(
  s: Sculpt,
  points: Outline,
  thickness: number,
  radius = M3 / 2 + 0.0002,
): void {
  s.finish(HOLE);
  for (const [x, y] of points) {
    for (const side of [-1, 1]) {
      const z = side * (thickness / 2 + 0.00015);
      const ids = circle(radius, 8, x, y).map(([px, py]) => s.vertex(px, py, z, 0, 0, side));
      for (let i = 1; i + 1 < ids.length; i++) s.triangle(ids[0]!, ids[i]!, ids[i + 1]!);
    }
  }
}

/** Regular rows of holes, 8 mm apart like on every kit plate. */
export function grid(width: number, height: number, step = 0.008): [number, number][] {
  const [nx, ny] = [Math.floor(width / step), Math.floor(height / step)];
  const points: [number, number][] = [];
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= ny; j++) points.push([(i - nx / 2) * step, (j - ny / 2) * step]);
  }
  return points;
}

/** A flat plate in the xy plane with rounded corners and rows of holes. */
export function plate(
  s: Sculpt,
  width: number,
  height: number,
  thickness: number,
  finish: Finish = BLACK_PART,
  pattern: Outline = grid(width - 0.008, height - 0.008),
): void {
  s.finish(finish).prism(roundedRect(width, height, 0.004, 3), thickness);
  holes(s, pattern, thickness);
}

/** Black corner bracket, two arms at a right angle in the xy plane, with screws towards +z. */
export function bracket(s: Sculpt, arm = 0.034, thickness = 0.003): void {
  const w = EXTRUSION / 2;
  s.finish(BLACK_PART).prism(
    [
      [-w, -w],
      [arm, -w],
      [arm + 0.003, -w + 0.003],
      [arm + 0.003, w - 0.003],
      [arm, w],
      [w + 0.008, w],
      [w, w + 0.008],
      [w, arm],
      [w - 0.003, arm + 0.003],
      [-w + 0.003, arm + 0.003],
      [-w, arm],
    ],
    thickness,
  );
  for (const [x, y] of [
    [0.012, 0],
    [arm - 0.005, 0],
    [0, 0.012],
    [0, arm - 0.005],
  ] as const) {
    bolt(s, [x, y, thickness / 2], 'z');
  }
}

/** Tooth size of the kit's gears: pitch diameter divided by the number of teeth. */
const MODULE = 0.00075;
/** Teeth of the kit's gears reach this far beyond and below the pitch circle. */
const TIP = MODULE;
const ROOT = 1.2 * MODULE;
/** The kit's plastic gears are all this thick. */
export const GEAR_WIDTH = 0.015;

export const gearRadius = (teeth: number): number => (teeth * MODULE) / 2;

/** Outline of a gear. At angle 0 there is the gap between two teeth. */
function toothed(teeth: number): Outline {
  const radius = gearRadius(teeth);
  return Array.from({ length: teeth }, (_, i) =>
    (
      [
        [-0.12, -ROOT],
        [0.12, -ROOT],
        [0.37, TIP],
        [0.63, TIP],
      ] as const
    ).map(([share, r]) => {
      const angle = ((i + share) / teeth) * 2 * Math.PI;
      return [(radius + r) * Math.cos(angle), (radius + r) * Math.sin(angle)] as const;
    }),
  ).flat();
}

/**
 * How a gear must be turned so that its teeth fit into those of another one. `towards` is the
 * direction from the other gear to this one, in radians.
 */
export function meshing(
  other: number,
  own: number,
  towards: number,
): { readonly turn: number; readonly ratio: number } {
  // A tooth of the one meets a gap of the other. Both turn against each other.
  const ratio = -other / own;
  return { turn: towards * (1 - ratio) + Math.PI - Math.PI / own, ratio };
}

/** A plastic gear of the kit in the xy plane: a rim and a hub, joined by thin ribs and tubes. */
export function gear(s: Sculpt, teeth: number): void {
  const half = GEAR_WIDTH / 2;
  const inside = gearRadius(teeth) - 0.0036;
  const hub = 0.0062;
  s.finish(BLACK_PART).prism(toothed(teeth), GEAR_WIDTH, {
    solid: false,
    holes: [circle(inside, Math.min(48, teeth))],
  });
  s.solid([inside * 1.8, inside * 1.8, GEAR_WIDTH]);
  // Between the ribs one looks at the wall in the middle.
  s.finish(HOLE).face(circle(inside + 0.0002, 24), [-half + RIB, half - RIB]);
  s.finish(BLACK_PART).prism(circle(hub, 16), GEAR_WIDTH, { smooth: true, solid: false });

  // The tubes stand 8 mm apart, like the holes of all plates.
  const tubes: { x: number; y: number; ring: number }[] = [];
  for (let ring = 1; hub + ring * 0.008 < inside + 0.002; ring++) {
    const r = Math.min(0.0035 + ring * 0.008, inside - 0.0015);
    const count = 2 * Math.round((Math.PI * r) / 0.0095);
    for (let i = 0; i < count; i++) {
      const angle = ((i + (ring % 2) / 2) / count) * 2 * Math.PI;
      tubes.push({ x: r * Math.cos(angle), y: r * Math.sin(angle), ring });
    }
  }
  for (const { x, y } of tubes) {
    s.face(circle(0.0027, 8, x, y), [-half, half], [circle(0.0016, 6, x, y)]);
  }
  for (const [i, from] of tubes.entries()) {
    const near = tubes.filter(
      (to, k) => k > i && Math.hypot(to.x - from.x, to.y - from.y) < 0.0112,
    );
    for (const to of near) rib(s, [from.x, from.y], [to.x, to.y]);
    // The innermost tubes hang on the hub, the outermost on the rim.
    const r = Math.hypot(from.x, from.y);
    const outer = r + 0.008 > inside;
    for (const end of [from.ring === 1 && hub, outer && inside]) {
      if (end) rib(s, [from.x, from.y], [(from.x / r) * end, (from.y / r) * end]);
    }
  }
}

/** The same gear as a shape of its own, for one that turns by itself. */
export const drawGear = (teeth: number): Draw =>
  draws(
    () => {
      const s = new Sculpt();
      gear(s, teeth);
      return s.build({ occlusion: true });
    },
    { key: `gear ${teeth}` },
  );

/** How far the wall in the middle of a gear lies below its faces. */
const RIB = 0.0045;

/** The two edges of a thin wall between two tubes. */
function rib(s: Sculpt, from: readonly [number, number], to: readonly [number, number]): void {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);
  const [x, y] = [dx / length, dy / length];
  const [a, b, w] = [0.0024, length - 0.0024, 0.0005];
  if (b <= a) return;
  const corner = (along: number, side: number): [number, number] => [
    from[0] + x * along - y * side,
    from[1] + y * along + x * side,
  ];
  s.face(
    [corner(a, -w), corner(b, -w), corner(b, w), corner(a, w)],
    [-GEAR_WIDTH / 2, GEAR_WIDTH / 2],
  );
}

/** The small gear that every servo turns. */
const SERVO_GEAR = { teeth: 24, thickness: 0.004 } as const;
export const SERVO_GEAR_RADIUS = gearRadius(SERVO_GEAR.teeth);

/** Its shape. The servo is behind it, and in front one sees the screw and the holes of its horn. */
export const drawServoGear: Draw = draws(
  () => {
    const s = new Sculpt();
    const { teeth, thickness } = SERVO_GEAR;
    s.finish(ORANGE).prism(toothed(teeth), thickness, { solid: false });
    s.solid([SERVO_GEAR_RADIUS * 1.7, SERVO_GEAR_RADIUS * 1.7, thickness]);
    const hub = 0.0008;
    for (const side of [-1, 1]) {
      const at: Vec3 = [0, 0, (side * thickness) / 2];
      s.cylinder(SERVO_GEAR_RADIUS * 0.62, 2 * hub, at, 'z', 16, hub / 2);
    }
    const face = thickness / 2 + hub;
    holes(s, grid(0.0062, 0.0062), 2 * face, 0.0006);
    bolt(s, [0, 0, face], 'z');
    return s.build({ occlusion: true });
  },
  { key: 'servo gear' },
);

/** The shade that it throws on the part where it sits. */
export const servoGearShade = (s: Sculpt, at: Vec3, axis: Axis): void => {
  const [wide, flat] = [SERVO_GEAR_RADIUS * 1.7, SERVO_GEAR.thickness];
  s.solid([axis === 'x' ? flat : wide, axis === 'y' ? flat : wide, axis === 'z' ? flat : wide], at);
};

/** A small gear that pushes a rack. All ways and places are as seen from the part `on`. */
interface Pushing extends Pick<Gearing, 'on' | 'at' | 'by'> {
  readonly seat: Quat;
  /** From the gear to the teeth of the rack. */
  readonly towards: Vec3;
  /** The way along which the rack slides. */
  readonly slide: Vec3;
  /** How far along that way one of its teeth is from the gear while all joints are at 0. */
  readonly tooth: number;
}

/** Turns the gear so that this tooth of the rack always lies in a gap. */
export function pushing(robot: RobotDefinition, { towards, tooth, ...gear }: Pushing): Gearing {
  const [x, y] = rotate(conjugate(gear.seat), towards);
  const facing = Math.atan2(y, x);
  // Where the teeth meet, the edge of the gear goes along with the rack or against it.
  const edge = rotate(gear.seat, [-Math.sin(facing), Math.cos(facing), 0]);
  const ratio = Math.sign(dot(edge, gear.slide)) / SERVO_GEAR_RADIUS;
  const home = sub(partOf(robot, gear.by).at, partOf(robot, gear.on).at);
  return { ...gear, turn: facing + (tooth - dot(home, gear.slide)) * ratio, ratio };
}

/** Hex shaft, 5 mm across its flats. */
export function shaft(s: Sculpt, length: number, at: Vec3, axis: Axis = 'z'): void {
  s.finish(STEEL).within(at, ALONG[axis], () => {
    s.prism(circle(0.0029, 6), length, { solid: false });
  });
}

/**
 * Points of a wire that goes a good turn around a shaft along z and leaves it at the top, towards
 * +x. Such a loop has play, so the wire lasts when the part turns.
 */
export const loop = (radius: number, from: number, to: number): Vec3[] =>
  Array.from({ length: 11 }, (_, i) => {
    const angle = Math.PI / 2 + ((10 - i) / 8) * 2 * Math.PI;
    return [
      radius * Math.cos(angle),
      radius * Math.sin(angle),
      from + ((to - from) * i) / 10,
    ] as const;
  });

/** Thickness of a clamping collar and of the flange of a bearing. */
export const COLLAR = 0.005;
export const FLANGE = 0.002;

/** Steel ring that is clamped on a shaft, so that nothing slides along it. */
export function collar(s: Sculpt, at: Vec3, axis: Axis = 'z'): void {
  s.finish(STEEL).cylinder(0.0055, COLLAR, at, axis, 14, 0.0005);
}

/** Black plastic bearing. Only its flange shows; the rest sits in a hole of 9 mm. */
export function flange(s: Sculpt, at: Vec3, axis: Axis = 'z'): void {
  s.finish(CHARCOAL).cylinder(0.0062, FLANGE, at, axis, 16, 0.0004);
}

/**
 * 37 mm motor with a planetary gearbox, one cartridge per stage. The output looks along +z from the
 * origin.
 */
export function driveMotor(s: Sculpt, stages = 2): void {
  const cover = 0.0115;
  const stage = 0.015;
  const gearbox = cover + stages * stage + 0.0015;
  const can = 0.05;
  const block = roundedRect(0.038, 0.038, 0.011, 4);
  const housing = (from: number, length: number, finish: Finish): void => {
    s.finish(finish).within([0, 0, -from - length / 2], null, () => {
      s.prism(block, length, { smooth: true });
    });
  };
  housing(0, cover - 0.0005, CHARCOAL);
  for (let i = 0; i < stages; i++) housing(cover + i * stage, stage - 0.0005, BLACK_PART);
  for (const [x, y] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    bolt(s, [x * 0.0125, y * 0.0125, 0], 'z');
  }
  const z = -gearbox - can / 2;
  s.finish({ color: 0xdadbdc, roughness: 0.34, metalness: 1 });
  s.cylinder(0.0178, can, [0, 0, z], 'z', 28, 0.0012);
  // The printed band around the can.
  s.finish({ color: 0x26282b, roughness: 0.4 });
  s.cylinder(0.01795, can * 0.5, [0, 0, z + 0.002], 'z', 28, 0.0001);
  s.finish(ORANGE).cylinder(0.018, 0.0035, [0, 0, z - 0.0145], 'z', 28, 0.0001);
  s.finish(BLACK_PART).cylinder(0.0172, 0.007, [0, 0, z - can / 2 - 0.0035], 'z', 28, 0.002);
}

/** Flat black motor with an orange output, axis along z, body hanging down along -y. */
export function coreHexMotor(s: Sculpt): void {
  s.finish(BLACK_PART).within([0, -0.022, 0], null, () => {
    s.prism(roundedRect(0.036, 0.08, 0.015, 5), 0.024, { smooth: true });
  });
  s.finish(CHARCOAL).within([0, -0.022, 0], null, () => {
    s.prism(roundedRect(0.028, 0.072, 0.012, 5), 0.026, { smooth: true, solid: false });
  });
  s.finish(ORANGE).cylinder(0.0095, 0.028, [0, 0, 0], 'z', 20);
  s.finish(NYLON).box([0.012, 0.006, 0.01], [0, -0.063, 0], 0.001);
}

/** Smart servo, 40 x 20 x 38 mm: long side along x, output towards +y. */
export function servo(s: Sculpt, horn: Finish = ORANGE): void {
  s.finish(BLACK_PART).box([0.04, 0.026, 0.02], [0, 0, 0], 0.0014);
  s.box([0.052, 0.0025, 0.0185], [0, 0.006, 0], 0.0006);
  s.finish(CHARCOAL).box([0.0385, 0.007, 0.019], [0, 0.0165, 0], 0.0014);
  s.finish(horn).cylinder(0.0085, 0.0035, [0.01, 0.0217, 0], 'y', 18);
  bolt(s, [0.01, 0.0234, 0], 'y');
}

const ASKEW = multiply(fromAxisAngle([1, 0, 0], 0.6), fromAxisAngle([0, 1, 0], 0.6));

/** Draws a servo in its seat. Torn out of it, it hangs askew on its wire. */
export function inSeat(s: Sculpt, seat: Vec3, isBroken: boolean, draw: () => void): void {
  if (!isBroken) {
    s.within(seat, null, draw);
    return;
  }
  const [x, y, z] = seat;
  s.within([x, y + 0.026, z], ASKEW, draw);
  s.finish(CABLE_RED).cable(
    [
      [x, y - 0.006, z],
      [x - 0.012, y + 0.008, z + 0.006],
      [x + 0.004, y + 0.014, z - 0.006],
      [x, y + 0.024, z],
    ],
    0.0014,
  );
}

/** Black nylon block that carries a shaft under an extrusion. Shaft along z through the origin. */
export function bearing(s: Sculpt, height: number): void {
  s.finish(BLACK_PART).prism(
    [
      [-0.0115, height],
      [-0.0115, height - 0.006],
      ...circle(0.0085, 14)
        .slice(7)
        .concat([[0.0085, 0]]),
      [0.0115, height - 0.006],
      [0.0115, height],
    ],
    0.008,
    { solid: false },
  );
  s.solid([0.018, height, 0.008], [0, height / 2, 0]);
  s.finish(CHARCOAL).cylinder(0.0055, 0.0092, [0, 0, 0], 'z', 14);
}

type Point = readonly [x: number, y: number];
const PITCH = 0.00635;

/** The two sprockets of a chain, and the shade that the chain gives. */
export function sprockets(s: Sculpt, a: Point, b: Point, radius: number, z: number): void {
  for (const [x, y] of [a, b]) {
    s.within([x, y, z], null, () => {
      s.finish(BLACK_PART).prism(circle(radius - 0.0012, 20), 0.003, {
        solid: false,
        smooth: true,
      });
      s.finish(CHARCOAL).cylinder(0.0065, 0.01, [0, 0, 0], 'z', 14);
    });
  }
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const slope = fromAxisAngle([0, 0, 1], Math.atan2(dy, dx));
  s.within([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z], slope, () => {
    s.solid([Math.hypot(dx, dy), 2 * radius, 0.005]);
  });
}

function link(s: Sculpt, i: number, at: Vec3, turn: Quat): void {
  s.finish(
    i % 2
      ? { color: 0x4a4b4e, roughness: 0.4, metalness: 1 }
      : { color: 0x77787b, roughness: 0.35, metalness: 1 },
  );
  s.within(at, turn, () => s.brick([PITCH * 0.98, 0.0052, i % 2 ? 0.0062 : 0.0042]));
}

/** How many links a chain has. The number is always even. */
const linksOf = (length: number): number => 2 * Math.round(length / PITCH / 2);

/**
 * Roller chain around the sprockets of two shafts, in the xy plane. `turned` is how many links it
 * has run since it was put on, back when it is below zero.
 */
export function chain(s: Sculpt, a: Point, b: Point, radius: number, z: number, turned = 0): void {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const distance = Math.hypot(dx, dy);
  const slope = Math.atan2(dy, dx);
  const perimeter = 2 * distance + 2 * Math.PI * radius;
  const links = linksOf(perimeter);
  const at = (t: number): readonly [x: number, y: number, angle: number] => {
    let d = t * perimeter;
    const [cos, sin] = [Math.cos(slope), Math.sin(slope)];
    if (d < distance) return [a[0] + cos * d + sin * radius, a[1] + sin * d - cos * radius, slope];
    d -= distance;
    if (d < Math.PI * radius) {
      const angle = slope - Math.PI / 2 + d / radius;
      return [
        b[0] + radius * Math.cos(angle),
        b[1] + radius * Math.sin(angle),
        angle + Math.PI / 2,
      ];
    }
    d -= Math.PI * radius;
    if (d < distance) return [b[0] - cos * d - sin * radius, b[1] - sin * d + cos * radius, slope];
    d -= distance;
    const angle = slope + Math.PI / 2 + d / radius;
    return [a[0] + radius * Math.cos(angle), a[1] + radius * Math.sin(angle), angle + Math.PI / 2];
  };
  for (let i = 0; i < links; i++) {
    const [x, y, angle] = at(((i + turned + links) % links) / links);
    link(s, i, [x, y, z], fromAxisAngle([0, 0, 1], angle));
  }
}

/** The same chain after it jumped off: a loose loop through these points. */
export function looseChain(s: Sculpt, points: readonly Vec3[]): void {
  const curve = new CatmullRomCurve3(
    points.map((point) => new Vector3(...point)),
    true,
  );
  const links = linksOf(curve.getLength());
  const basis = new Matrix4();
  for (let i = 0; i < links; i++) {
    const at = curve.getPointAt(i / links);
    const along = curve.getTangentAt(i / links);
    // It hangs upright and lies on its side.
    const lying = Math.min(1, Math.max(0, 1 - (at.y - 0.006) / 0.02));
    const up = new Vector3(-along.y, along.x, 0).lerp(new Vector3(-along.z, 0, along.x), lying);
    const across = new Vector3().crossVectors(along, up).normalize();
    basis.makeBasis(along, new Vector3().crossVectors(across, along), across);
    const [x, y, z, w] = new Quaternion().setFromRotationMatrix(basis).toArray();
    link(s, i, [at.x, at.y, at.z], [x!, y!, z!, w!]);
  }
}

/** Control Hub, 143 x 103 x 29.5 mm, lying flat: long side along x, bottom at y = 0. */
export function controlHub(s: Sculpt): void {
  const flat = fromAxisAngle([1, 0, 0], -Math.PI / 2);
  s.finish(CHARCOAL);
  s.within([0, 0.005, 0], flat, () => s.prism(roundedRect(0.143, 0.103, 0.006, 3), 0.01));
  s.finish(BLACK_PART).box([0.108, 0.018, 0.086], [0, 0.0185, 0], 0.005);
  s.finish({ color: 0x4a4d52, roughness: 0.42 }).box([0.098, 0.002, 0.076], [0, 0.0285, 0], 0.0008);
  // Orange corner across the lid, the kit maker's colour but no mark.
  s.finish(ORANGE).within([0, 0.0296, 0], flat, () => {
    s.prism(
      [
        [0.049, -0.038],
        [0.049, -0.006],
        [0.017, -0.038],
      ],
      0.0004,
      { solid: false },
    );
  });
  s.finish(NYLON).within([-0.012, 0.0296, 0.004], flat, () => {
    s.prism(roundedRect(0.044, 0.005, 0.001, 1), 0.0004, { solid: false });
    s.within([-0.008, -0.009, 0], null, () => {
      s.prism(roundedRect(0.028, 0.0025, 0.001, 1), 0.0004, { solid: false });
    });
  });
  for (const x of [-0.064, 0.064]) {
    for (const z of [-0.044, 0.044]) bolt(s, [x, 0.01, z], 'y');
  }
  // Sockets along both short sides.
  for (let i = 0; i < 4; i++) {
    s.finish(NYLON).box([0.008, 0.007, 0.012], [-0.062, 0.0125, -0.028 + i * 0.0185], 0.0008);
    s.finish(HOLE).brick([0.0005, 0.004, 0.008], [-0.0662, 0.0128, -0.028 + i * 0.0185]);
  }
  for (let i = 0; i < 6; i++) {
    s.finish(HOLE).box([0.006, 0.0085, 0.0095], [0.0625, 0.0132, -0.03 + i * 0.012], 0.0006);
  }
  // Status light: steady green means ready.
  s.finish({ color: 0x4dff88, roughness: 0.3, glow: 2.2 }).cylinder(
    0.0022,
    0.0012,
    [-0.045, 0.0297, 0.032],
    'y',
    10,
  );
}

/** 12 V battery pack, 135 x 48 x 45 mm: long side along x, bottom at y = 0. */
export function battery(s: Sculpt): void {
  s.finish({ color: 0x1b1c1e, roughness: 0.38 }).box([0.132, 0.046, 0.045], [0, 0.023, 0], 0.004);
  s.finish(ORANGE).box([0.05, 0.0464, 0.0454], [0.018, 0.023, 0], 0.004);
  s.finish(NYLON).box([0.003, 0.0466, 0.0456], [-0.0115, 0.023, 0], 0.0006);
  // Hook-and-loop strap that holds it down.
  s.finish({ color: 0x141416, roughness: 0.95 }).box(
    [0.02, 0.0485, 0.048],
    [-0.038, 0.0238, 0],
    0.004,
  );
}

/** From one tooth of a rack to the next. */
const TOOTH_STEP = Math.PI * MODULE;
const teethOn = (length: number): number => Math.floor(length / TOOTH_STEP);
/** Distance of one of the teeth from the middle of a rack of this length. */
export const rackTooth = (length: number): number => ((teethOn(length) % 2) + 1) * (TOOTH_STEP / 2);

/** Toothed bar along z that a small gear pushes. Its teeth look along +y; y = 0 is the pitch line. */
export function rack(s: Sculpt, length: number, width: number, height: number): void {
  const count = teethOn(length);
  const outline: [number, number][] = [
    [length / 2, -height],
    [-length / 2, -height],
  ];
  for (let i = 0; i < count; i++) {
    for (const [share, y] of [
      [0.13, -ROOT],
      [0.37, TIP],
      [0.63, TIP],
      [0.87, -ROOT],
    ] as const) {
      outline.push([(i + share - count / 2) * TOOTH_STEP, y]);
    }
  }
  outline.push([length / 2, -ROOT]);
  s.finish(BLACK_PART).within([0, 0, 0], fromAxisAngle([0, 1, 0], -Math.PI / 2), () => {
    s.prism(outline, width);
  });
}

/**
 * Plastic block that slides on an extrusion along z through the origin. It holds the front, the top
 * and the bottom of the extrusion; `front` is how far it reaches forward along +x.
 */
export function slider(s: Sculpt, length: number, front: number, at: Vec3 = [0, 0, 0]): void {
  const [inside, outside] = [EXTRUSION / 2 + 0.0003, EXTRUSION / 2 + 0.0037];
  const back = -EXTRUSION / 2 + 0.001;
  s.finish(ORANGE).within(at, null, () => {
    s.prism(
      [
        [back, -outside],
        [front - 0.0015, -outside],
        [front, -outside + 0.0015],
        [front, outside - 0.0015],
        [front - 0.0015, outside],
        [back, outside],
        [back, inside],
        [inside, inside],
        [inside, -inside],
        [back, -inside],
      ],
      length,
    );
  });
}
