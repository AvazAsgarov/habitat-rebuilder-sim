/**
 * Things that stand in the hall on the day, in true sizes and calm colours. Each one is drawn round
 * its own place on the floor and looks towards +z.
 */
import { fromAxisAngle, type Vec3 } from '../../../shared/math';
import { roundedRect, Sculpt, type Finish } from '../../shade/sculpt';
import { SEAT, TABLE } from './poses';

const matte = (color: number): Finish => ({ color, roughness: 1 });
const WHITE_TOP = matte(0xd4d3ce);
const EDGE = matte(0x6f7377);
const TUBE = matte(0x83888d);
const DARK = matte(0x3b4046);
const BIRCH = matte(0xc3a47a);
const CLOTH = matte(0x46525f);
const SCREEN = matte(0x8fa3ae);
const PAPER = matte(0xe4e2dc);
const BOX = matte(0x5c6b76);
const BOX_LID = matte(0x79868f);
const METAL = matte(0xa3a8ac);
const TIRE = matte(0x33363a);
const STRAP = matte(0x59636d);

/** Colours of the other teams: soft, because blue and red belong to the match. */
export const TEAM_TINTS = [0x6f8f7c, 0xa58a5c, 0x7d7396, 0x8f6f66, 0x5f8791, 0x8b8f62] as const;

type Draw = (sculpt: Sculpt) => void;

const tube = (s: Sculpt, from: Vec3, to: Vec3, radius: number, sides = 6): void => {
  s.cable([from, to], radius, 1, sides);
};

/** A folding table with its longer side to the front. */
export function table(width: number, depth: number, s: Sculpt): void {
  s.finish(WHITE_TOP).box([width, 0.028, depth], [0, TABLE - 0.014, 0], 0.006);
  s.finish(EDGE).box([width - 0.08, 0.04, depth - 0.08], [0, TABLE - 0.048, 0], 0.004);
  s.finish(TUBE);
  for (const x of [-1, 1]) {
    const at = x * (width / 2 - 0.16);
    for (const z of [-1, 1]) {
      const out = z * (depth / 2 - 0.07);
      s.box([0.028, TABLE - 0.07, 0.028], [at, (TABLE - 0.07) / 2, out], 0.004);
    }
    s.box([0.022, 0.022, depth - 0.16], [at, 0.12, 0], 0.004);
  }
}

/** A folding chair. Whoever sits on it looks along +z. */
export function chair(s: Sculpt): void {
  s.finish(DARK).box([0.41, 0.024, 0.38], [0, SEAT, 0.02], 0.008);
  s.within([0, 0.74, -0.215], fromAxisAngle([1, 0, 0], -0.14), () => {
    s.box([0.41, 0.2, 0.018], [0, 0, 0], 0.008);
  });
  s.finish(TUBE);
  for (const x of [-0.2, 0.2]) {
    tube(s, [x, 0, 0.24], [x, 0.84, -0.235], 0.0115);
    tube(s, [x, 0, -0.23], [x, SEAT, 0.12], 0.0115);
  }
}

export function laptop(s: Sculpt): void {
  s.finish(METAL).box([0.33, 0.014, 0.23], [0, 0.007, 0], 0.003);
  s.within([0, 0.012, -0.115], fromAxisAngle([1, 0, 0], -0.32), () => {
    s.finish(METAL).box([0.33, 0.22, 0.008], [0, 0.112, -0.004], 0.003);
    s.finish(SCREEN).sheet([-0.153, 0.014, 0.0012], [0.306, 0, 0], [0, 0.192, 0]);
  });
}

export function toolbox(s: Sculpt): void {
  s.finish(BOX).box([0.44, 0.15, 0.21], [0, 0.075, 0], 0.012);
  s.finish(BOX_LID).box([0.45, 0.055, 0.22], [0, 0.18, 0], 0.012);
  s.finish(DARK).box([0.2, 0.016, 0.022], [0, 0.243, 0], 0.005);
  for (const x of [-0.09, 0.09]) s.box([0.016, 0.04, 0.022], [x, 0.223, 0], 0.004);
}

/** Small things that lie about where a robot is being built. */
export function tools(s: Sculpt): void {
  s.finish(DARK).box([0.03, 0.026, 0.11], [0, 0.013, 0], 0.006);
  s.finish(METAL).box([0.007, 0.007, 0.13], [0, 0.013, 0.12], 0.001);
  s.within([0.1, 0, 0.03], fromAxisAngle([0, 1, 0], 0.5), () => {
    s.finish(BOX).box([0.036, 0.03, 0.12], [0, 0.015, 0], 0.008);
    s.finish(METAL).box([0.02, 0.012, 0.07], [0, 0.015, 0.09], 0.003);
  });
  s.finish(METAL);
  s.cylinder(0.036, 0.03, [0.24, 0.015, -0.02], 'y', 12, 0.002);
  s.finish(TIRE).cylinder(0.045, 0.03, [-0.14, 0.015, 0.05], 'y', 14, 0.004);
  s.finish(DARK).cylinder(0.018, 0.032, [-0.14, 0.016, 0.05], 'y', 8, 0.002);
}

/** A robot that is not finished: a frame on wheels, two uprights and an arm without its hand. */
export function openRobot(s: Sculpt): void {
  s.finish(METAL);
  for (const x of [-0.17, 0.17]) s.box([0.045, 0.045, 0.4], [x, 0.09, 0], 0.003);
  for (const z of [-0.17, 0.16]) s.box([0.3, 0.045, 0.045], [0, 0.09, z], 0.003);
  for (const x of [-0.06, 0.06]) s.box([0.03, 0.3, 0.03], [x, 0.26, -0.08], 0.003);
  s.within([0, 0.38, -0.08], fromAxisAngle([1, 0, 0], 0.5), () => {
    s.box([0.045, 0.045, 0.34], [0, 0, 0.13], 0.003);
  });
  s.finish(DARK).box([0.14, 0.03, 0.12], [0, 0.128, 0.05], 0.004);
  s.box([0.08, 0.05, 0.14], [0.07, 0.135, -0.16], 0.004);
  s.finish(TIRE);
  for (const x of [-0.215, 0.215]) {
    for (const z of [-0.14, 0.14]) s.cylinder(0.05, 0.028, [x, 0.05, z], 'x', 14, 0.004);
  }
}

export function clipboard(s: Sculpt): void {
  s.finish(BIRCH).box([0.23, 0.006, 0.32], [0, 0.003, 0], 0.002);
  s.finish(PAPER).box([0.21, 0.003, 0.27], [0, 0.0075, 0.015], 0.001);
  s.finish(METAL).box([0.08, 0.012, 0.022], [0, 0.011, -0.14], 0.002);
}

/** A school bag that leans against something. */
export const bag =
  (color: number): Draw =>
  (s) => {
    s.within([0, 0.21, 0], fromAxisAngle([1, 0, 0], -0.16), () => {
      s.finish(matte(color)).prism(roundedRect(0.31, 0.42, 0.11, 5), 0.16, { smooth: true });
      s.prism(
        roundedRect(0.24, 0.2, 0.05, 4).map(([x, y]) => [x, y - 0.08] as const),
        0.25,
        { smooth: true },
      );
      s.finish(DARK).box([0.09, 0.02, 0.02], [0, 0.22, -0.03], 0.006);
    });
  };

/** Two leaves on a stem, large and simple. It is the sign of nobody. */
function sprig(s: Sculpt, height: number, y: number, z: number): void {
  const leaf = (side: number): [number, number][] =>
    Array.from({ length: 13 }, (_, i): [number, number] => {
      const t = i / 6;
      const along = t <= 1 ? t : 2 - t;
      const width = 0.24 * Math.sin(Math.PI * along ** 0.8) * (t <= 1 ? 1 : -0.35);
      return [side * (0.04 + along * 0.55 + width * 0.6), along * 0.6 - width];
    }).slice(0, 12);
  const sized = (line: [number, number][], up: number): [number, number][] =>
    line.map(([a, b]) => [a * height, y + (b + up) * height]);
  s.within([0, 0, z], null, () => {
    s.face(sized(leaf(1), 0.12), [0.0001]);
    s.face(sized(leaf(-1), 0.3), [0.0001]);
    s.sheet([-0.02 * height, y - 0.35 * height, 0], [0.04 * height, 0, 0], [0, 0.75 * height, 0]);
  });
}

/** The roll-up banner of a team: its colour and its leaves. */
export const banner =
  (tint: number): Draw =>
  (s) => {
    const [width, height] = [0.85, 1.98];
    s.finish(METAL).box([width + 0.04, 0.07, 0.16], [0, 0.035, 0], 0.01);
    s.box([width + 0.01, 0.025, 0.02], [0, height + 0.01, 0], 0.004);
    s.finish(matte(tint));
    // In strips, so that the light can change from the floor to the top.
    for (let i = 0; i < 6; i++) {
      const [low, high] = [
        0.07 + ((height - 0.07) * i) / 6,
        0.07 + ((height - 0.07) * (i + 1)) / 6,
      ];
      s.sheet([-width / 2, low, 0.004], [width, 0, 0], [0, high - low, 0]);
      s.sheet([width / 2, low, -0.004], [-width, 0, 0], [0, high - low, 0]);
    }
    s.finish(PAPER);
    sprig(s, 0.42, 1.28, 0.008);
    s.sheet([-width / 2, 0.42, 0.007], [width, 0, 0], [0, 0.035, 0]);
    s.solid([width, height, 0.03], [0, height / 2, 0]);
  };

/** Belts along x, and this many posts from the left. A last belt can end at somebody else's post. */
export function barrier(width: number, spans: number, posts: number, s: Sculpt): void {
  const step = width / spans;
  for (let i = 0; i < posts; i++) {
    s.within([i * step - width / 2, 0, 0], null, () => {
      s.finish(DARK).lathe(
        [
          [0.165, 0],
          [0.165, 0.012],
          [0.05, 0.034],
          [0.027, 0.04],
          [0.027, 0.9],
          [0.034, 0.905],
          [0.034, 0.985],
          [0.024, 0.995],
          [0.001, 0.996],
        ],
        16,
      );
      s.solid([0.05, 0.98, 0.05], [0, 0.49, 0]);
    });
  }
  for (let i = 0; i < spans; i++) {
    const x = i * step - width / 2;
    // The belt hangs through by a hand's breadth.
    const steps = 6;
    s.finish(STRAP);
    for (let k = 0; k < steps; k++) {
      const drop = (t: number): number => 0.965 - 0.05 * 4 * t * (1 - t);
      const [a, b] = [k / steps, (k + 1) / steps];
      for (const side of [1, -1]) {
        const [t, u] = side > 0 ? [a, b] : [b, a];
        s.sheet(
          [x + 0.03 + t * (step - 0.06), drop(t) - 0.05, side * 0.001],
          [(u - t) * (step - 0.06), drop(u) - drop(t), 0],
          [0, 0.05, 0],
        );
      }
    }
  }
}

/** The referee's table, with a cloth down to the floor on the side of the field. */
export function judgesTable(s: Sculpt): void {
  const [width, depth] = [1.5, 0.62];
  table(width, depth, s);
  s.finish(CLOTH).box([width + 0.02, 0.008, depth + 0.02], [0, TABLE + 0.004, 0], 0.003);
  s.box([width + 0.02, TABLE - 0.03, 0.01], [0, TABLE / 2 + 0.015, depth / 2 + 0.008], 0.003);
  for (const x of [-1, 1]) {
    s.box([0.01, 0.3, depth], [x * (width / 2 + 0.006), TABLE - 0.15, 0], 0.003);
  }
  s.within([-0.3, TABLE + 0.008, -0.06], fromAxisAngle([0, 1, 0], Math.PI), () => laptop(s));
  s.within([0.22, TABLE + 0.008, -0.02], fromAxisAngle([0, 1, 0], 2.9), () => clipboard(s));
  s.finish(METAL).cylinder(0.032, 0.2, [0.58, TABLE + 0.108, 0.1], 'y', 12, 0.01);
}

/** Three wide steps to sit on, open to the front. */
export const STEP = { rise: 0.4, run: 0.78, count: 3 } as const;
export function tribune(width: number, s: Sculpt): void {
  const { rise, run, count } = STEP;
  for (let i = 0; i < count; i++) {
    const [y, z] = [rise * (i + 1), -run * i];
    const planks = Math.round(width / 1.5);
    for (let k = 0; k < planks; k++) {
      const [w, x] = [width / planks, ((k + 0.5) / planks - 0.5) * width];
      // The seat, and the lower part behind it for the feet of the next row.
      s.finish(BIRCH).box([w - 0.012, 0.04, 0.3], [x, y + 0.02, z - 0.15], 0.006);
      s.finish(EDGE).box(
        [w - 0.004, 0.03, run - 0.3],
        [x, y - 0.03, z - 0.3 - (run - 0.3) / 2],
        0.004,
      );
      s.finish(matte(0x8c9297)).box(
        [w - 0.004, rise - 0.1, 0.02],
        [x, y - rise / 2 - 0.02, z - 0.04],
        0.004,
      );
    }
    s.finish(TUBE);
    for (const side of [-1, 1]) {
      s.box([0.05, y, run], [side * (width / 2 - 0.02), y / 2, z - run / 2], 0.004);
    }
  }
}

/** Where the scoreboard shows its light: a sheet of this size, with its middle at this height. */
export const BOARD = { width: 2.2, height: 1.2, middle: 2.75, depth: 0.12 } as const;
export function boardStand(s: Sculpt): void {
  const { width, height, middle, depth } = BOARD;
  s.finish(DARK).box([width + 0.1, height + 0.1, depth], [0, middle, -depth / 2 - 0.004], 0.012);
  s.finish(TUBE);
  for (const x of [-1, 1]) {
    const at = x * (width / 2 - 0.25);
    for (const z of [-0.14, 0.02]) {
      s.box([0.04, middle, 0.04], [at, middle / 2, z - 0.12], 0.005);
    }
    for (let y = 0.35; y < middle - height / 2; y += 0.42) {
      s.box([0.022, 0.022, 0.14], [at, y, -0.18], 0.003);
    }
    s.box([0.08, 0.05, 1.1], [at, 0.025, -0.1], 0.008);
    tube(s, [at, 0.05, 0.4], [at, 0.75, -0.08], 0.014);
    tube(s, [at, 0.05, -0.6], [at, 0.75, -0.26], 0.014);
  }
  s.box([width - 0.5, 0.03, 0.03], [0, 0.9, -0.18], 0.004);
}
