/** Grip wheel and omni wheel. Sizes: docs/robots/rev-kit.md. */
import type { Wheel } from '../../robots/types';
import { fromAxisAngle } from '../../shared/math';
import type { Team } from '../../spec/field';
import { CHARCOAL, HOLE, NYLON, STEEL, TEAM_COLOR, TIRE } from '../shade/palette';
import { circle, type Finish, type Outline, type Sculpt } from '../shade/sculpt';
import { bolt, holes } from './kit';

export interface Hub {
  readonly plastic: Finish;
  /** The same at the bottom of a recess, where less light arrives. */
  readonly deep: Finish;
}
const WHITE_HUB: Hub = { plastic: NYLON, deep: { color: 0xd0d0cb, roughness: 0.55 } };
/** The red team paints its hubs. White against dark is easy to tell without seeing red. */
const HUB: Record<Team, Hub> = {
  blue: WHITE_HUB,
  red: {
    plastic: { color: TEAM_COLOR.red, roughness: 0.45 },
    deep: { color: 0xa8181e, roughness: 0.5 },
  },
};

/** 90 mm grip wheel, axis along z. White six-spoke hub, so that its turning is easy to see. */
export function gripWheel(s: Sculpt, radius: number, width: number, hub = WHITE_HUB): void {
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
    s.finish(hub.plastic).lathe(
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
  s.finish(hub.plastic);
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
export function omniWheel(s: Sculpt, radius: number, width: number, hub = WHITE_HUB): void {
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
  s.finish(hub.plastic).prism(rim, face * 2, { holes: [dish(0), ...hollow(0)], solid: false });
  const bend = width * 0.185;
  thick.forEach((outline, i) => {
    s.prism(outline, bend * 2, { solid: false });
    for (const side of [-1, 1]) band(s, outline, side * bend, thin[i]!, side * face);
  });
  for (const side of [-1, 1]) band(s, dish(0), side * face, dish(0.0007), side * web, 'in');
  s.finish(hub.deep).prism(circle(0.0304, 36), web * 2, { solid: false });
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
  s.finish(hub.plastic).prism(tubes(edge), face * 2, { holes: pockets, solid: false });
  band(s, tubes(0), edge - face, tubes(0), face - edge);
  for (const side of [-1, 1]) band(s, tubes(0), side * (face - edge), tubes(edge), side * face);
  s.solid([0.03, 0.03, face * 2]);
  holes(s, [...inner, ...corners, ...between], face * 2, 0.0017);

  // Only the collar around the shaft is as wide as the whole wheel.
  s.finish(hub.plastic).cylinder(0.00445, width - 0.0004, [0, 0, 0], 'z', 18, 0.0003);
  s.finish(STEEL).prism(circle(0.0031, 6), width - 0.0001, { solid: false });
}

/** The wheel that a definition asks for, with its outside away from the robot. */
export function wheelLook(s: Sculpt, { type, side, radius, width }: Wheel, team: Team): void {
  s.within([0, 0, 0], side === 'left' ? fromAxisAngle([0, 1, 0], Math.PI) : null, () => {
    (type === 'omni' ? omniWheel : gripWheel)(s, radius, width, HUB[team]);
  });
}
