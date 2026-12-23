/** Building blocks that look like the parts of the REV kit. Sizes: docs/robots/rev-kit.md. */
import type { Wheel } from '../../robots/types';
import { fromAxisAngle, type Quat, type Vec3 } from '../../shared/math';
import {
  ALUMINIUM,
  BLACK_PART,
  CHARCOAL,
  HOLE,
  NYLON,
  ORANGE,
  STEEL,
  TIRE,
} from '../shade/palette';
import {
  circle,
  roundedRect,
  type Axis,
  type Finish,
  type Outline,
  type Sculpt,
} from '../shade/sculpt';

export const EXTRUSION = 0.015;
const M3 = 0.003;

const PROFILE: Outline = (() => {
  const h = EXTRUSION / 2;
  const c = 0.0006;
  // One face from corner to corner, with the slot in its middle.
  const face = [
    [h, -h + c],
    [h, -0.0029],
    [h - 0.0014, -0.0021],
    [h - 0.0042, -0.0021],
    [h - 0.0042, 0.0021],
    [h - 0.0014, 0.0021],
    [h, 0.0029],
    [h, h - c],
  ] as const;
  return [0, 1, 2, 3].flatMap((quarter) => {
    const [cos, sin] = (
      [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ] as const
    )[quarter]!;
    return face.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos] as const);
  });
})();

const ALONG: Record<Axis, Quat | null> = {
  x: fromAxisAngle([0, 1, 0], Math.PI / 2),
  y: fromAxisAngle([1, 0, 0], -Math.PI / 2),
  z: null,
};

/** 15 mm aluminium extrusion with a slot in every face. */
export function extrusion(s: Sculpt, length: number, at: Vec3, axis: Axis): void {
  s.finish(ALUMINIUM).within(at, ALONG[axis], () => {
    s.prism(PROFILE, length, {
      divisions: Math.max(1, Math.round(length / 0.045)),
      dim: (x, y) => (Math.max(Math.abs(x), Math.abs(y)) < EXTRUSION / 2 - 0.0005 ? 0.22 : 1),
    });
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

/** Spur gear in the xy plane. The kit's teeth have module 0.8. */
export function gear(
  s: Sculpt,
  teeth: number,
  thickness: number,
  finish: Finish = BLACK_PART,
): void {
  const radius = (teeth * 0.0008) / 2;
  const outline: [number, number][] = [];
  for (let i = 0; i < teeth; i++) {
    for (const [share, r] of [
      [0, -0.0009],
      [0.25, -0.0009],
      [0.42, 0.0008],
      [0.72, 0.0008],
    ] as const) {
      const angle = ((i + share) / teeth) * 2 * Math.PI;
      outline.push([(radius + r) * Math.cos(angle), (radius + r) * Math.sin(angle)]);
    }
  }
  s.finish(finish).prism(outline, thickness, { solid: false });
  s.solid([radius * 1.7, radius * 1.7, thickness]);
  // A raised rim and hub, then rings of holes.
  for (const side of [-1, 1]) {
    s.within([0, 0, side * (thickness / 2)], fromAxisAngle([1, 0, 0], (side * Math.PI) / 2), () => {
      if (radius > 0.025) {
        const rim: Outline = [
          [radius - 0.002, 0],
          [radius - 0.0025, 0.0012],
          [radius - 0.0055, 0.0012],
          [radius - 0.0065, 0],
        ];
        s.lathe(rim, 48, 0.3);
      }
      s.lathe(
        [
          [0.0085, 0],
          [0.0075, 0.002],
          [0, 0.002],
        ],
        18,
        0.3,
      );
    });
  }
  const pattern: [number, number][] = [];
  for (let ring = 0.0125; ring < radius - 0.009; ring += 0.008) {
    const count = Math.round((2 * Math.PI * ring) / 0.0085);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * 2 * Math.PI;
      pattern.push([ring * Math.cos(angle), ring * Math.sin(angle)]);
    }
  }
  holes(s, pattern, thickness, 0.0021);
}

/** Hex shaft with a white clamping collar at each end. */
export function shaft(s: Sculpt, length: number, at: Vec3, axis: Axis = 'z'): void {
  s.finish(STEEL).within(at, ALONG[axis], () => {
    s.prism(circle(0.0029, 6), length, { solid: false });
  });
}

/** 37 mm motor with a two-stage planetary gearbox. The output looks along +z from the origin. */
export function driveMotor(s: Sculpt): void {
  const gearbox = 0.043;
  const can = 0.05;
  const block = roundedRect(0.038, 0.038, 0.011, 4);
  for (const [from, length, finish] of [
    [0, 0.011, CHARCOAL],
    [0.0115, 0.0145, BLACK_PART],
    [0.0265, 0.0145, BLACK_PART],
  ] as const) {
    s.finish(finish).within([0, 0, -from - length / 2], null, () => {
      s.prism(block, length, { smooth: true });
    });
  }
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
  s.finish(STEEL).cylinder(0.0055, 0.0092, [0, 0, 0], 'z', 14);
}

/** Sprocket pair with a roller chain between two shafts in the xy plane. */
export function chain(
  s: Sculpt,
  a: readonly [number, number],
  b: readonly [number, number],
  radius: number,
  z: number,
): void {
  const pitch = 0.00635;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const distance = Math.hypot(dx, dy);
  const slope = Math.atan2(dy, dx);
  const perimeter = 2 * distance + 2 * Math.PI * radius;
  const links = 2 * Math.round(perimeter / pitch / 2);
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
    const [x, y, angle] = at(i / links);
    s.finish(
      i % 2
        ? { color: 0x4a4b4e, roughness: 0.4, metalness: 1 }
        : { color: 0x77787b, roughness: 0.35, metalness: 1 },
    );
    s.within([x, y, z], fromAxisAngle([0, 0, 1], angle), () => {
      s.brick([pitch * 0.98, 0.0052, i % 2 ? 0.0062 : 0.0042]);
    });
  }
  for (const [x, y] of [a, b]) {
    s.within([x, y, z], null, () => {
      s.finish(BLACK_PART).prism(circle(radius - 0.0012, 20), 0.003, {
        solid: false,
        smooth: true,
      });
      s.finish(CHARCOAL).cylinder(0.0065, 0.01, [0, 0, 0], 'z', 14);
    });
  }
  s.within([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z], fromAxisAngle([0, 0, 1], slope), () => {
    s.solid([distance, 2 * radius, 0.005]);
  });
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
  s.finish(NYLON).box([0.006, 0.0465, 0.0455], [-0.0125, 0.023, 0], 0.004);
  // Hook-and-loop strap that holds it down.
  s.finish({ color: 0x141416, roughness: 0.95 }).box(
    [0.02, 0.0485, 0.048],
    [-0.038, 0.0238, 0],
    0.004,
  );
}

/** 90 mm grip wheel, axis along z. White six-spoke hub, so that its turning is easy to see. */
export function gripWheel(s: Sculpt, radius: number, width: number): void {
  const w = width / 2;
  const rim = radius - 0.0068;
  s.within([0, 0, 0], fromAxisAngle([1, 0, 0], Math.PI / 2), () => {
    s.finish(TIRE).lathe(
      [
        [rim, -w],
        [radius - 0.002, -w],
        [radius - 0.0005, -w + 0.0008],
        [radius, -w + 0.0025],
        [radius, -0.0016],
        [radius - 0.0011, -0.0008],
        [radius - 0.0011, 0.0008],
        [radius, 0.0016],
        [radius, w - 0.0025],
        [radius - 0.0005, w - 0.0008],
        [radius - 0.002, w],
        [rim, w],
      ],
      44,
      0.5,
    );
    s.finish(NYLON).lathe(
      [
        [rim - 0.0034, w - 0.0014],
        [rim - 0.0034, -w + 0.0014],
        [rim - 0.0026, -w + 0.0004],
        [rim, -w + 0.0004],
      ],
      40,
      0.5,
    );
    s.lathe(
      [
        [rim, w - 0.0004],
        [rim - 0.0026, w - 0.0004],
        [rim - 0.0034, w - 0.0014],
      ],
      40,
      0.5,
    );
  });
  // Shallow cuts across the tread.
  s.finish(HOLE);
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * 2 * Math.PI;
    s.within([0, 0, 0], fromAxisAngle([0, 0, 1], angle), () => {
      for (const side of [-1, 1]) {
        s.brick([0.0003, 0.0011, w - 0.0052], [radius, 0, side * (w / 2 + 0.0002)]);
      }
    });
  }
  const inner = 0.0105;
  const length = rim - 0.0022 - inner;
  s.finish(NYLON);
  for (let i = 0; i < 6; i++) {
    s.within([0, 0, 0], fromAxisAngle([0, 0, 1], (i / 6) * 2 * Math.PI), () => {
      for (const side of [-1, 1]) {
        s.within(
          [inner + length / 2, side * 0.0036, 0],
          fromAxisAngle([0, 0, 1], 0.2 * side + 0.16),
          () => {
            s.box([length + 0.003, 0.0021, width * 0.62], [0, 0, 0], 0.0005);
          },
        );
      }
      s.box([0.004, 0.012, width * 0.4], [rim - 0.0052, 0, 0], 0.0006);
    });
  }
  s.cylinder(0.0128, width * 0.72, [0, 0, 0], 'z', 24, 0.001);
  for (let i = 0; i < 6; i++) {
    const angle = ((i + 0.5) / 6) * 2 * Math.PI;
    for (const side of [1, -1] as const) {
      bolt(s, [0.0085 * Math.cos(angle), 0.0085 * Math.sin(angle), side * width * 0.36], 'z', side);
    }
  }
  s.finish(STEEL).prism(circle(0.0031, 6), width * 0.72 + 0.006, { solid: false });
  s.finish(CHARCOAL).cylinder(0.0055, 0.003, [0, 0, width * 0.36 + 0.0015], 'z', 14);
}

/** Soft plastic of an omni wheel's rollers, a little smoother than a tyre. */
const ROLLER: Finish = { color: 0x2b2c2f, roughness: 0.6 };
/** Nylon at the bottom of a recess, where less light arrives. */
const NYLON_DEEP: Finish = { color: 0xd0d0cb, roughness: 0.55 };

/** A strip between two outlines with the same number of points, at two heights along z. */
function band(
  s: Sculpt,
  from: Outline,
  fromZ: number,
  to: Outline,
  toZ: number,
  facing: 'out' | 'in' = 'out',
): void {
  const count = from.length;
  const sign = facing === 'out' ? 1 : -1;
  const rise = Math.abs(toZ - fromZ);
  const pairs = from.map(([x, y], i) => {
    const [ax, ay] = from[(i + count - 1) % count]!;
    const [bx, by] = from[(i + 1) % count]!;
    const l = Math.hypot(bx - ax, by - ay);
    const [nx, ny] = [(by - ay) / l, (ax - bx) / l];
    const [tx, ty] = to[i]!;
    const shrink = (x - tx) * nx + (y - ty) * ny;
    const lean = shrink * Math.sign(toZ - fromZ);
    const normal = [sign * nx * rise, sign * ny * rise, sign * lean] as const;
    return [s.vertex(x, y, fromZ, ...normal), s.vertex(tx, ty, toZ, ...normal)] as const;
  });
  pairs.forEach(([a, b], i) => {
    const [c, d] = pairs[(i + 1) % count]!;
    s.quad(a, c, d, b);
  });
}

/**
 * 90 mm omni wheel, axis along z: nine barrels that turn freely about the tangent of the rim, on a
 * closed nylon hub. Shape and sizes are measured in REV's drawing of part REV-41-1190; the depth of
 * the recesses is estimated from the pictures in REV's Class Bot guide.
 */
export function omniWheel(s: Sculpt, radius: number, width: number): void {
  const count = 9;
  const step = (2 * Math.PI) / count;
  /** Largest radius of a roller, and how far its axis is from the wheel's centre. */
  const belly = width * 0.457;
  const axle = radius - belly;
  /** Half the length of a roller, and of the pocket it turns in. */
  const half = 0.01005;
  const wall = 0.0104;
  /** Half the thickness of the ring and of the web inside it. */
  const face = width * 0.365;
  const web = width * 0.145;
  /** From a frame turned by `angle`, with x pointing outwards, to the wheel's own. */
  const turned = (angle: number, x: number, y: number): [number, number] => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return [x * cos - y * sin, x * sin + y * cos];
  };
  // One roller points straight down, so that the wheel rests on it.
  const rollers = Array.from({ length: count }, (_, i) => i * step - Math.PI / 2);

  // The side of a roller follows the circle of the whole wheel.
  const c = 0.0005;
  const barrel = [-1, -0.6, -0.2, 0.2, 0.6, 1].map((share): [number, number] => {
    const y = share * (half - c);
    return [Math.sqrt(radius ** 2 - y ** 2) - axle, y];
  });
  const end = barrel[0]![0] - c;
  for (const angle of rollers) {
    s.within([0, 0, 0], fromAxisAngle([0, 0, 1], angle), () => {
      s.finish(ROLLER).within([axle, 0, 0], null, () => {
        s.lathe([[0, -half], [end, -half], ...barrel, [end, half], [0, half]], 18, 0.5);
        s.solid([belly * 1.7, half * 2, belly * 1.7]);
      });
      s.solid([0.0034, wall * 2, face * 2], [0.0293, 0, 0]);
    });
  }

  // The ring has a pocket for every roller. The posts between the pockets get narrower towards both
  // faces of the wheel and are hollowed from there.
  const post = radius - 0.0018;
  const top = Math.sqrt(post ** 2 - wall ** 2);
  const floor = axle - belly - 0.0002;
  const posts = (taper: number): [number, number][][] =>
    rollers.map((angle) => [
      turned(angle, floor + 0.001, wall),
      turned(angle, top - taper * 0.6, wall + taper),
      turned(angle + step / 2, post - taper * 0.4, 0),
      turned(angle + step, top - taper * 0.6, -wall - taper),
      turned(angle + step, floor + 0.001, -wall),
    ]);
  const [thick, thin] = [posts(0), posts(0.001)];
  const rim = rollers.flatMap((angle, i) => [
    turned(angle, floor, -wall * 0.45),
    turned(angle, floor, wall * 0.45),
    ...thin[i]!,
  ]);
  const hollow = (grow: number): [number, number][][] =>
    rollers.map((angle) =>
      (
        [
          [0.0366 - grow, -0.001 - grow],
          [0.0419 + grow, -0.0026 - grow],
          [0.0419 + grow, 0.0026 + grow],
          [0.0366 - grow, 0.001 + grow],
        ] as const
      ).map(([x, y]) => turned(angle + step / 2, x, y)),
    );
  /** Edge of the recessed web: nine shallow arcs along the rollers. */
  const dish = (inset: number): [number, number][] =>
    rollers.flatMap((angle) =>
      [-1, -0.45, 0.45].map((share) =>
        turned(angle, 0.0274 + 0.0007 * share ** 2 - inset, share * (0.0102 - inset * 0.36)),
      ),
    );
  s.finish(NYLON).prism(rim, face * 2, { holes: [dish(0), ...hollow(0)], solid: false });
  const bend = width * 0.185;
  thick.forEach((outline, i) => {
    s.prism(outline, bend * 2, { solid: false });
    for (const side of [-1, 1]) band(s, outline, side * bend, thin[i]!, side * face);
  });
  for (const side of [-1, 1]) band(s, dish(0), side * face, dish(0.0007), side * web, 'in');
  s.finish(NYLON_DEEP).prism(circle(0.0304, 36), web * 2, { solid: false });
  s.solid([0.042, 0.042, web * 2]);
  for (const outline of hollow(0.0001)) s.prism(outline, face * 1.3, { solid: false });

  // Tubes for M3 screws, 8 mm apart, with small pockets between them.
  const inner = circle(0.008, 6);
  const corners = circle(0.016, 6);
  const between = circle(0.008 * Math.sqrt(3), 12).filter((_, i) => i % 2);
  const tubes = (inset: number): [number, number][] =>
    corners.flatMap((corner, i) => {
      const around = ([x, y]: readonly [number, number], out: number, bends: readonly number[]) =>
        bends.map((bend): [number, number] => {
          const [dx, dy] = turned(out + bend, 0.00345 - inset, 0);
          return [x + dx, y + dy];
        });
      const out = (i * Math.PI) / 3;
      return [
        ...around(corner, out, [-1.65, -1, -0.34, 0.34, 1, 1.65]),
        ...around(between[i]!, out + Math.PI / 6, [-1.15, -0.4, 0.4, 1.15]),
      ];
    });
  const pockets = corners.flatMap((_, i) => {
    const out = (i * Math.PI) / 3;
    const slot = [
      [0.0051, -0.00085],
      [0.0076, -0.00095],
      [0.00924, -0.0019],
      [0.01089, -0.00095],
      [0.01089, 0.00095],
      [0.00924, 0.0019],
      [0.0076, 0.00095],
      [0.0051, 0.00085],
    ] as const;
    return [
      slot.map(([x, y]) => turned(out + Math.PI / 6, x, y)),
      ...[-1, 1].map((side) => circle(0.0019, 6, ...turned(out, 0.012, side * 0.00231))),
    ];
  });
  const edge = 0.0004;
  s.finish(NYLON).prism(tubes(edge), face * 2, { holes: pockets, solid: false });
  band(s, tubes(0), edge - face, tubes(0), face - edge);
  for (const side of [-1, 1]) band(s, tubes(0), side * (face - edge), tubes(edge), side * face);
  s.solid([0.03, 0.03, face * 2]);
  holes(s, [...inner, ...corners, ...between], face * 2, 0.0017);

  // Only the collar around the shaft is as wide as the whole wheel.
  s.finish(NYLON).cylinder(0.00445, width - 0.0004, [0, 0, 0], 'z', 18, 0.0003);
  s.finish(STEEL).prism(circle(0.0031, 6), width - 0.0001, { solid: false });
}

/** The wheel that a definition asks for, with its outside away from the robot. */
export function wheelLook(s: Sculpt, { type, side, radius, width }: Wheel): void {
  s.within([0, 0, 0], side === 'left' ? fromAxisAngle([0, 1, 0], Math.PI) : null, () => {
    (type === 'omni' ? omniWheel : gripWheel)(s, radius, width);
  });
}
