/**
 * The shape of a person, as architects put them into their models: true sizes, calm clothes and no
 * face. A body is a handful of soft tubes. Each of its points belongs to one joint, so that a head
 * can turn and an arm can go up without a new shape.
 */
import { add, clamp, dot, length, normalize, scale, sub, type Vec3 } from '../../../shared/math';

/** What a point moves with. The numbers are the ones that the shader of the crowd knows. */
export const JOINT = { legs: 0, trunk: 1, head: 2, left: 3, right: 4 } as const;
export type Joint = (typeof JOINT)[keyof typeof JOINT];

export type Hair = 'short' | 'bob' | 'long' | 'bun' | 'scarf' | 'cap';

/** Everything in metres for somebody of 1.72 m who looks along +z. Their left side is +x. */
export interface Pose {
  /** Middle of the hips. */
  readonly hips: Vec3;
  /** How far the back leans forward, in radians. */
  readonly lean: number;
  /** Where the ankles and the middles of the hands are, first the left one. */
  readonly feet: readonly [Vec3, Vec3];
  readonly hands: readonly [Vec3, Vec3];
  /** Which way the elbows point. */
  readonly elbows: readonly [Vec3, Vec3];
  /** How far the head looks down, in radians. */
  readonly nod: number;
  /** What they hold: its middle, half of its size, and how far it is tipped back. */
  readonly holds?: { readonly at: Vec3; readonly half: Vec3; readonly tip: number };
}

/** What a point is painted with. Everybody has colours of their own for these. */
export const PAINT = { top: 0, legs: 1, shoes: 2, skin: 3, hair: 4, holds: 5 } as const;
type Paint = (typeof PAINT)[keyof typeof PAINT];

export interface Clothes {
  readonly hair: Hair;
  /** Bare arms from here on, as a share of the arm. */
  readonly sleeves: number;
  /** A skirt or a long coat. */
  readonly skirt: boolean;
  /** Around the body: 1 is slim, 1.2 is broad. */
  readonly girth: number;
}

/** Points with a direction, a paint and a joint, and the triangles between them. */
export interface Shape {
  readonly positions: number[];
  readonly normals: number[];
  readonly paints: number[];
  readonly joints: number[];
  readonly indices: number[];
}

/** Part of a body that keeps light away from the rest: a rod with round ends. */
export interface Rod {
  readonly a: Vec3;
  readonly b: Vec3;
  readonly radius: number;
}

export interface Figure extends Shape {
  readonly rods: readonly Rod[];
  /** Where the joints are. */
  readonly pivots: Readonly<Record<'hips' | 'neck' | 'left' | 'right', Vec3>>;
}

/** One cross-section: a soft rectangle with these half axes. */
interface Ring {
  readonly at: Vec3;
  readonly side: Vec3;
  readonly front: Vec3;
}

const UP: Vec3 = [0, 1, 0];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => add(scale(a, 1 - t), scale(b, t));

const [UPPER_ARM, LOWER_ARM] = [0.285, 0.265];
const [THIGH, SHIN] = [0.43, 0.42];
/** Of the neck and the shoulders above the hips, along the back. */
const [NECK, SHOULDER] = [0.52, 0.428];
const SHOULDER_WIDTH = 0.172;

/** The middle joint of a limb with two bones. `hint` is the way it bends. */
function bend(from: Vec3, to: Vec3, first: number, second: number, hint: Vec3): Vec3 {
  const way = sub(to, from);
  const far = clamp(length(way), 0.05, first + second - 0.002);
  const along = normalize(way);
  const near = (first * first - second * second + far * far) / (2 * far);
  const out = Math.sqrt(Math.max(0, first * first - near * near));
  const aside = sub(hint, scale(along, dot(hint, along)));
  return add(add(from, scale(along, near)), scale(normalize(aside), out));
}

class Body implements Shape {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly paints: number[] = [];
  readonly joints: number[] = [];
  readonly indices: number[] = [];

  /** Joins cross-sections to a tube. `square` above 2 makes them less round. */
  tube(
    rings: readonly Ring[],
    around: number,
    joint: Joint,
    paint: (ring: number) => Paint,
    square = 2,
  ): void {
    const soft = (v: number): number => Math.sign(v) * Math.abs(v) ** (2 / square);
    this.sheath(rings.length, around, joint, paint, (ring, angle) => {
      const { at, side, front } = rings[ring]!;
      const [s, f] = [soft(Math.cos(angle)), soft(Math.sin(angle))];
      return add(at, add(scale(side, s), scale(front, f)));
    });
  }

  /** Joins closed lines of points, one after the other. An angle of a quarter turn is in front. */
  sheath(
    lines: number,
    around: number,
    joint: Joint,
    paint: Paint | ((line: number) => Paint),
    pointAt: (line: number, angle: number) => Vec3,
  ): void {
    const first = this.positions.length / 3;
    const points = Array.from({ length: lines }, (_, i) =>
      Array.from({ length: around }, (_, k) => pointAt(i, (k / around) * 2 * Math.PI)),
    );
    points.forEach((line, i) => {
      const middle = scale(
        line.reduce((sum, point) => add(sum, point), [0, 0, 0] as Vec3),
        1 / around,
      );
      line.forEach((point, k) => {
        const next = points[Math.min(i + 1, lines - 1)]![k]!;
        const last = points[Math.max(i - 1, 0)]![k]!;
        const right = line[(k + 1) % around]!;
        const left = line[(k + around - 1) % around]!;
        const out = sub(point, middle);
        let normal = cross(sub(next, last), sub(right, left));
        // At the tip of a tube all points are one: it looks along the tube.
        if (length(sub(right, left)) < 0.004) normal = sub(point, i === 0 ? next : last);
        else if (dot(normal, out) < 0) normal = scale(normal, -1);
        this.positions.push(...point);
        this.normals.push(...normalize(length(normal) < 1e-9 ? UP : normal));
        this.paints.push(typeof paint === 'number' ? paint : paint(i));
        this.joints.push(joint);
      });
    });
    for (let i = 0; i + 1 < lines; i++) {
      for (let k = 0; k < around; k++) {
        const [a, b] = [first + i * around + k, first + i * around + ((k + 1) % around)];
        this.triangle(a, b, b + around);
        this.triangle(a, b + around, a + around);
      }
    }
  }

  /** Its front is the side its normals point to. */
  private triangle(a: number, b: number, c: number): void {
    const at = (values: readonly number[], i: number): Vec3 => [
      values[i * 3]!,
      values[i * 3 + 1]!,
      values[i * 3 + 2]!,
    ];
    const [p, q, r] = [a, b, c].map((i) => at(this.positions, i)) as [Vec3, Vec3, Vec3];
    const facing = cross(sub(q, p), sub(r, p));
    if (length(facing) < 1e-9) return;
    const out = [a, b, c].reduce((sum: Vec3, i) => add(sum, at(this.normals, i)), [0, 0, 0]);
    if (dot(facing, out) >= 0) this.indices.push(a, b, c);
    else this.indices.push(a, c, b);
  }
}

/** Rings along a limb that bends softly in the middle. Each radius is [place from 0 to 1, size]. */
function limb(
  from: Vec3,
  middle: Vec3,
  to: Vec3,
  radii: readonly (readonly [place: number, size: number])[],
  joint: number,
): Ring[] {
  /** A point on the way, cutting the corner at the joint a little. */
  const at = (t: number): Vec3 => {
    const round = 0.12;
    if (t < joint - round) return mix(from, middle, t / joint);
    if (t > joint + round) return mix(middle, to, (t - joint) / (1 - joint));
    const u = (t - joint + round) / (2 * round);
    const [a, b] = [
      mix(from, middle, (joint - round) / joint),
      mix(middle, to, round / (1 - joint)),
    ];
    return mix(mix(a, middle, u), mix(middle, b, u), u);
  };
  // A limb lies in one plane. Across that plane is the same way for all rings, so that none twists.
  const plane = cross(sub(middle, from), sub(to, middle));
  const across = length(plane) > 1e-5 ? plane : cross(sub(to, from), [0, 0, 1]);
  const side = normalize(across);
  return radii.map(([t, size]) => {
    const along = normalize(sub(at(Math.min(1, t + 0.02)), at(t - 0.02)));
    return { at: at(t), side: scale(side, size), front: scale(cross(side, along), size) };
  });
}

/** Height from the neck, half width, half depth and how far in front: a head without the hair. */
const HEAD: readonly (readonly [number, number, number, number])[] = [
  [-0.04, 0.05, 0.05, -0.012],
  [0.03, 0.052, 0.054, 0],
  [0.052, 0.04, 0.052, 0.03],
  [0.072, 0.056, 0.074, 0.018],
  [0.105, 0.068, 0.088, 0.012],
  [0.145, 0.074, 0.096, 0.008],
  [0.185, 0.073, 0.095, 0.004],
  // From here up hair or a cap is over it, and it stays well below that.
  [0.215, 0.054, 0.07, 0],
  [0.236, 0.026, 0.034, -0.002],
  [0.24, 0.002, 0.002, -0.002],
];
/** Where the forehead begins, above the neck. */
const FOREHEAD = 0.188;

/** How far down the hair goes above the neck, and how far it stands off the head. */
interface Cut {
  readonly front: number;
  readonly back: number;
  /** Half of the angle that the face takes, in radians from the nose. */
  readonly face: number;
  readonly off: number;
}
const CUTS: Record<Hair, Cut> = {
  short: { front: FOREHEAD, back: 0.075, face: 1.35, off: 0.01 },
  bob: { front: 0.196, back: 0.03, face: 0.95, off: 0.021 },
  long: { front: 0.2, back: -0.13, face: 1.25, off: 0.016 },
  bun: { front: FOREHEAD, back: 0.07, face: 1.3, off: 0.01 },
  scarf: { front: 0.184, back: -0.02, face: 0.8, off: 0.018 },
  cap: { front: 0.176, back: 0.15, face: 1.2, off: 0.014 },
};

/** Size of the head at any height above the neck. */
function headAt(y: number): readonly [width: number, depth: number, front: number] {
  const i = clamp(
    HEAD.findIndex(([height]) => height >= y),
    1,
    HEAD.length - 1,
  );
  const [a, b] = [HEAD[i - 1]!, HEAD[i]!];
  const t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  const at = (k: 1 | 2 | 3): number => a[k] + (b[k] - a[k]) * t;
  // Hair falls straight down from the widest place of the head.
  return y < 0.105 ? [0.07, 0.09, 0.004] : [at(1), at(2), at(3)];
}

export function buildFigure(pose: Pose, clothes: Clothes): Figure {
  const body = new Body();
  const rods: Rod[] = [];
  const { hips, lean, nod } = pose;
  const { girth, sleeves, hair } = clothes;
  const up: Vec3 = [0, Math.cos(lean), Math.sin(lean)];
  const front: Vec3 = [0, -Math.sin(lean), Math.cos(lean)];
  /** A point of the upper body: to the left, up along the back, forward. */
  const trunk = (x: number, y: number, z: number): Vec3 =>
    add(hips, add([x, 0, 0], add(scale(up, y), scale(front, z))));
  const neck = trunk(0, NECK, 0);
  const shoulders = [1, -1].map((s) => trunk(s * SHOULDER_WIDTH, SHOULDER, -0.012));
  const isSeated = hips[1] < 0.7;

  // The upper body, with a hem that hangs over the trousers.
  // Height above the hips, half width, half depth and how far in front, as for the head.
  const chest: readonly (readonly [number, number, number, number])[] = [
    [-0.085, 0.15, 0.1, 0],
    [-0.08, 0.182, 0.128, 0],
    [0.02, 0.172, 0.122, 0.004],
    [0.13, 0.156, 0.11, 0.008],
    [0.25, 0.166, 0.115, 0.01],
    [0.35, 0.18, 0.115, 0.006],
    [0.42, 0.18, 0.1, -0.002],
    [0.462, 0.142, 0.081, -0.008],
    [0.49, 0.088, 0.066, -0.008],
    [0.513, 0.06, 0.056, -0.006],
    [0.52, 0.045, 0.045, -0.004],
  ];
  const ringOf = ([y, w, d, z]: readonly [number, number, number, number]): Ring => ({
    at: trunk(0, y, z),
    side: [w * girth, 0, 0],
    front: scale(front, d * (y < 0.42 ? girth : 1)),
  });
  body.tube(chest.map(ringOf), 14, JOINT.trunk, () => PAINT.top, 2.5);
  rods.push({ a: trunk(-0.05, 0.02, 0), b: trunk(-0.05, 0.38, 0), radius: 0.1 * girth });
  rods.push({ a: trunk(0.05, 0.02, 0), b: trunk(0.05, 0.38, 0), radius: 0.1 * girth });

  [0, 1].forEach((i) => {
    const s = i === 0 ? 1 : -1;
    const ankle = pose.feet[i]!;
    const hip = add(hips, [s * 0.085, isSeated ? -0.01 : -0.035, 0]);
    const knee = bend(hip, ankle, THIGH, SHIN, isSeated ? [s * 0.15, 0.6, 1] : [s * 0.12, 0, 1]);
    const thick = 0.5 + 0.5 * girth;
    const trousers = limb(
      hip,
      knee,
      ankle,
      [
        [-0.04, 0.03],
        [0, 0.078 * thick],
        [0.14, 0.08 * thick],
        [0.32, 0.073 * thick],
        [0.46, 0.063],
        [0.54, 0.061],
        [0.68, 0.06],
        [0.86, 0.05],
        [0.985, 0.052],
        [1, 0.036],
      ],
      0.505,
    );
    body.tube(trousers, 9, JOINT.legs, () => PAINT.legs, 2.2);
    rods.push({ a: hip, b: knee, radius: 0.075 }, { a: knee, b: ankle, radius: 0.05 });

    // The shoe turns a little outwards.
    const toe = normalize([s * 0.22, 0, 1]);
    const across: Vec3 = [toe[2], 0, -toe[0]];
    const shoe = (z: number, y: number, w: number, h: number): Ring => ({
      at: add(ankle, add(scale(toe, z), [0, y - 0.085, 0])),
      side: scale(across, w),
      front: [0, h, 0],
    });
    body.tube(
      [
        shoe(-0.08, 0.045, 0.002, 0.002),
        shoe(-0.076, 0.046, 0.024, 0.032),
        shoe(-0.062, 0.049, 0.037, 0.048),
        shoe(-0.02, 0.053, 0.041, 0.053),
        shoe(0.05, 0.044, 0.044, 0.044),
        shoe(0.12, 0.032, 0.047, 0.032),
        shoe(0.165, 0.027, 0.039, 0.026),
        shoe(0.186, 0.024, 0.022, 0.018),
        shoe(0.192, 0.022, 0.002, 0.002),
      ],
      9,
      JOINT.legs,
      () => PAINT.shoes,
      2.6,
    );
  });

  if (clothes.skirt && !isSeated) {
    const skirt = (y: number, w: number, d: number): Ring => ({
      at: add(hips, [0, y, 0.005]),
      side: [w * girth, 0, 0],
      front: [0, 0, d * girth],
    });
    body.tube(
      [
        skirt(-0.02, 0.15, 0.11),
        skirt(-0.12, 0.178, 0.135),
        skirt(-0.3, 0.2, 0.16),
        skirt(-0.47, 0.215, 0.178),
        skirt(-0.475, 0.19, 0.155),
      ],
      14,
      JOINT.legs,
      () => PAINT.legs,
    );
  }

  [0, 1].forEach((i) => {
    const joint = i === 0 ? JOINT.left : JOINT.right;
    const shoulder = shoulders[i]!;
    const hand = pose.hands[i]!;
    const elbow = bend(shoulder, hand, UPPER_ARM, LOWER_ARM, pose.elbows[i]!);
    const whole: readonly (readonly [number, number])[] = [
      [-0.075, 0.004],
      [-0.06, 0.028],
      [-0.025, 0.047],
      [0.05, 0.056],
      [0.2, 0.052],
      [0.4, 0.045],
      [0.52, 0.042],
      [0.66, 0.038],
      [0.86, 0.031],
      [0.955, 0.028],
    ];
    const radii = whole.flatMap(([place, size], k) => {
      const last = whole[k - 1];
      if (!last || last[0] > sleeves || place <= sleeves) return [[place, size] as const];
      // The cloth ends in an edge that stands off the arm a little.
      const edge = (last[1] + size) / 2;
      const [cloth, skin] = [edge + 0.005, edge - 0.002];
      return [
        [sleeves, cloth],
        [sleeves + 0.002, skin],
        [place, size],
      ] as const;
    });
    const rings = limb(shoulder, elbow, hand, radii, 0.52);
    const isBare = (ring: number): boolean => radii[ring]![0] > sleeves;
    body.tube(rings, 8, joint, (ring) => (isBare(ring) ? PAINT.skin : PAINT.top));
    rods.push({ a: shoulder, b: elbow, radius: 0.045 }, { a: elbow, b: hand, radius: 0.034 });

    // A hand like a mitten, along the lower arm.
    const along = normalize(sub(hand, elbow));
    const wide = normalize(cross(along, Math.abs(along[1]) > 0.8 ? [1, 0, 0] : UP));
    const thin = cross(along, wide);
    const palm = (z: number, w: number, h: number): Ring => ({
      at: add(hand, scale(along, z)),
      side: scale(wide, w),
      front: scale(thin, h),
    });
    body.tube(
      [
        palm(-0.045, 0.022, 0.02),
        palm(0, 0.036, 0.02),
        palm(0.045, 0.04, 0.019),
        palm(0.09, 0.034, 0.015),
        palm(0.115, 0.018, 0.009),
        palm(0.121, 0.002, 0.002),
      ],
      7,
      joint,
      () => PAINT.skin,
    );
  });

  // The head stands on the neck and looks where the person looks.
  const tilt = lean * 0.45 + nod;
  const high: Vec3 = [0, Math.cos(tilt), Math.sin(tilt)];
  const ahead: Vec3 = [0, -Math.sin(tilt), Math.cos(tilt)];
  const head = (x: number, y: number, z: number): Vec3 =>
    add(neck, add([x, 0, 0], add(scale(high, y), scale(ahead, z))));
  const slice = (y: number, w: number, d: number, z: number): Ring => ({
    at: head(0, y, z),
    side: [w, 0, 0],
    front: scale(ahead, d),
  });
  const face = HEAD.map(([y, w, d, z]) => slice(y, w, d, z));
  body.tube(face, 12, JOINT.head, () => PAINT.skin, 2.15);
  rods.push({ a: head(0, 0.1, 0.01), b: head(0, 0.17, 0), radius: 0.085 });
  // A nose is all that says which way somebody looks.
  body.tube(
    [
      slice(0.15, 0.004, 0.004, 0.098),
      slice(0.128, 0.009, 0.012, 0.099),
      slice(0.108, 0.013, 0.016, 0.1),
      slice(0.1, 0.004, 0.004, 0.096),
    ],
    6,
    JOINT.head,
    () => PAINT.skin,
  );
  dressHair(body, head, slice, hair);
  if (hair === 'bun') {
    const bun = [0, 0.5, 1, 1, 0.5, 0].map((size, i) =>
      slice(0.165 + i * 0.016, 0.004 + 0.036 * size, 0.004 + 0.036 * size, -0.115),
    );
    body.tube(bun, 9, JOINT.head, () => PAINT.hair);
  }

  if (pose.holds) {
    const { at, half, tip } = pose.holds;
    const rise: Vec3 = [0, Math.cos(tip), -Math.sin(tip)];
    const out: Vec3 = [0, Math.sin(tip), Math.cos(tip)];
    const plate = (y: number, size: number): Ring => ({
      at: add(at, scale(rise, y * half[1])),
      side: [half[0] * size, 0, 0],
      front: scale(out, half[2] * size),
    });
    const plates = [plate(-1, 0.02), plate(-1, 0.94), plate(1, 0.94), plate(1, 0.02)];
    // Both arms hold it, and they stay where they are.
    body.tube(plates, 12, JOINT.trunk, () => PAINT.holds, 5);
  }

  const { positions, normals, paints, joints, indices } = body;
  const [left, right] = shoulders as [Vec3, Vec3];
  return {
    ...{ positions, normals, paints, joints, indices, rods },
    pivots: { hips, neck, left, right },
  };
}

/** A shell round the head. Its lower edge is the hairline: high over the face and low behind it. */
function dressHair(
  body: Body,
  head: (x: number, y: number, z: number) => Vec3,
  slice: (y: number, w: number, d: number, z: number) => Ring,
  style: Hair,
): void {
  const { front, back, face, off } = CUTS[style];
  const top = 0.254 + off;
  const lowAt = (angle: number): number => {
    const fromNose = Math.abs(Math.atan2(Math.cos(angle), Math.sin(angle)));
    const t = clamp((fromNose - face) / 0.4, 0, 1);
    // Over the face the hairline is a flat arch.
    const arch = 0.022 * Math.min(1, fromNose / face) ** 2;
    return front - arch + (back - front + arch) * t * t * (3 - 2 * t);
  };
  /** From here up the head is round: a dome instead of a lid. */
  const round = 0.15;
  const domeAt = (y: number): number =>
    Math.sqrt(Math.max(0, 1 - (Math.max(0, y - round) / (top - round)) ** 2));
  // From the edge, which lies on the skin, up to the crown.
  const steps = [-1, 0, 0.14, 0.32, 0.52, 0.7, 0.84, 0.95, 1];
  body.sheath(steps.length, 20, JOINT.head, PAINT.hair, (step, angle) => {
    const share = steps[step]!;
    const low = lowAt(angle);
    const y = low + (top - low) * Math.max(0, share);
    const [w, d, z] = headAt(Math.min(y, round));
    const isEdge = share < 0;
    const [out, close] = [isEdge ? -0.012 : off, domeAt(y)];
    return head(
      (w + out) * Math.cos(angle) * close,
      y + (isEdge ? 0.004 : 0),
      z + (d + out) * Math.sin(angle) * close,
    );
  });
  if (style === 'scarf') {
    // It goes round the neck as well.
    body.tube(
      [
        slice(-0.05, 0.095, 0.085, -0.004),
        slice(-0.03, 0.1, 0.09, 0),
        slice(0.01, 0.078, 0.08, 0.004),
        slice(0.05, 0.075, 0.09, 0.008),
        slice(0.07, 0.066, 0.08, 0.01),
      ],
      12,
      JOINT.head,
      () => PAINT.hair,
    );
  }
  if (style !== 'cap') return;
  // The peak of the cap.
  const peak = (z: number, w: number, y: number, h: number): Ring => ({
    at: head(0, y, z),
    side: [w, 0, 0],
    front: sub(head(0, y + h, z), head(0, y, z)),
  });
  body.tube(
    [
      peak(0.07, 0.068, 0.186, 0.004),
      peak(0.11, 0.07, 0.184, 0.006),
      peak(0.15, 0.054, 0.176, 0.005),
      peak(0.172, 0.022, 0.17, 0.003),
      peak(0.175, 0.002, 0.169, 0.001),
    ],
    8,
    JOINT.head,
    () => PAINT.hair,
  );
}
