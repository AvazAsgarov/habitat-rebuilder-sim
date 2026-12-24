/**
 * Tree Lifter: the shared lift with a tall claw. Two sliders run on a rail, and each servo pushes its
 * slider with a small gear and a rack. The fingers are long enough for a whole tree.
 */
import type { BufferGeometry } from 'three';
import type { RobotDefinition } from '../../robots/types';
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import { ALUMINIUM, BLACK_PART, CABLE, CHARCOAL, CUSHION, ORANGE, PAD } from '../shade/palette';
import { roundedRect, Sculpt, type Outline } from '../shade/sculpt';
import { drawWheels } from './chassis';
import { boxesOf, boxOf, partOf, type Box } from './colliders';
import {
  bolt,
  endCaps,
  EXTRUSION,
  extrusion,
  gear,
  gearRadius,
  grid,
  holes,
  rack,
  servo,
  slider,
} from './kit';
import { drawBars, drawHinge, drawLiftFrame, HINGE_FRONT } from './lift';
import type { RobotBuilder } from './types';

const HALF = EXTRUSION / 2;
const FLAT = fromAxisAngle([1, 0, 0], -Math.PI / 2);
const FACING_FRONT = fromAxisAngle([0, 1, 0], Math.PI / 2);

const SERVO_GEAR = 24;
/** Middle of each servo's gear to the side, clear of the bars. */
const SERVO_Z = 0.0487;
/** Places in the frame of the claw. */
const RAIL_X = HINGE_FRONT + HALF;
const SLIDER_FRONT = RAIL_X + 0.0207;
const SLIDER_TOP = HALF + 0.0037;
const PITCH_LINE = SLIDER_TOP + 0.0046;
const GEAR_X = RAIL_X + 0.009;

function claw(robot: RobotDefinition): BufferGeometry {
  const s = new Sculpt();
  const rail = boxOf(robot, 'claw', 1);
  const length = rail.size[2];
  drawHinge(s, robot, 'claw');
  extrusion(s, length, [RAIL_X, rail.at[1], 0], 'z');
  endCaps(s, length, [RAIL_X, rail.at[1], 0]);

  // Both servos look through a plate above the rail.
  const gearY = PITCH_LINE + gearRadius(SERVO_GEAR);
  const plate: Vec3 = [HINGE_FRONT + 0.001, gearY - 0.001, 0];
  s.within(plate, FACING_FRONT, () => {
    s.finish(BLACK_PART).prism(roundedRect(2 * SERVO_Z + 0.066, 0.029, 0.004, 3), 0.002);
    holes(s, grid(0.026, 0.018), 0.002);
  });
  for (const side of [-1, 1] as const) {
    s.within([HINGE_FRONT - 0.0073, gearY, side * (SERVO_Z + 0.01)], null, () => {
      // Output to the front, long side along the rail, output shaft towards the middle.
      s.within([0, 0, 0], fromAxisAngle([0, 0, 1], -Math.PI / 2), () => {
        s.within([0, 0, 0], fromAxisAngle([0, 1, 0], (side * Math.PI) / 2), () => servo(s));
      });
    });
    s.within([GEAR_X, gearY, side * SERVO_Z], FACING_FRONT, () =>
      gear(s, SERVO_GEAR, 0.004, ORANGE),
    );
    bolt(s, [GEAR_X + 0.004, gearY, side * SERVO_Z], 'x');
    for (const y of [-0.006, 0.006]) {
      bolt(s, [plate[0] + 0.001, gearY + y, side * 0.021], 'x');
    }
    s.finish(CABLE).cable(
      [
        [HINGE_FRONT - 0.018, gearY, side * (SERVO_Z + 0.014)],
        [HINGE_FRONT - 0.026, gearY + 0.004, side * SERVO_Z],
        [HINGE_FRONT - 0.018, gearY + 0.012, side * 0.034],
        [HINGE_FRONT - 0.006, gearY + 0.006, side * 0.009],
        [0.0045, 0.006, side * 0.004 - 0.004],
        [0, -0.001, -0.008],
      ],
      0.0014,
    );
  }
  return s.build({ occlusion: true });
}

function jaw(robot: RobotDefinition, id: 'jaw-left' | 'jaw-right'): BufferGeometry {
  const s = new Sculpt();
  const out = id === 'jaw-left' ? -1 : 1;
  const [padA, padB, cushionA, cushionB, finger, shoulder] = boxesOf(robot, id) as [
    Box,
    Box,
    Box,
    Box,
    Box,
    Box,
  ];
  // The claw's own frame, seen from the jaw.
  const { at: jawAt } = partOf(robot, id);
  const { at: clawAt } = partOf(robot, 'claw');
  const behind = clawAt[0] - jawAt[0];
  const railY = clawAt[1] - jawAt[1];

  // The slider sits on the inner side of the finger, so that it stays on the rail when it opens.
  const block = 0.0115;
  const inner = 0.0052;
  slider(s, block, SLIDER_FRONT - RAIL_X, [
    behind + RAIL_X,
    railY,
    out * (inner - block / 2 - 0.0002),
  ]);
  const rackFrom = -0.0115;
  const rackTo = SERVO_Z - 0.0085;
  s.within([behind + GEAR_X, railY + PITCH_LINE, (out * (rackFrom + rackTo)) / 2], null, () =>
    rack(s, rackTo - rackFrom, 0.0046, PITCH_LINE - SLIDER_TOP + 0.0004),
  );

  // Finger: a plate with folded edges, wider where it is screwed to the slider.
  const [width] = finger.size;
  const thickness = 0.003;
  const top = shoulder.at[1] + shoulder.size[1] / 2 + 0.006;
  const wide = behind + RAIL_X + HALF + 0.0025;
  const narrow = shoulder.at[1] - shoulder.size[1] / 2 - 0.004;
  s.within([0, 0, out * (inner + thickness / 2)], null, () => {
    s.finish(ALUMINIUM).prism(
      [
        [-width / 2, 0.003],
        [width / 2, 0.003],
        [width / 2, top - 0.004],
        [width / 2 - 0.004, top],
        [wide, top],
        [wide, narrow + 0.005],
        [-width / 2, narrow - 0.004],
      ],
      thickness,
      { divisions: 4 },
    );
    const pads = cushionA.at[1] + cushionA.size[1] / 2;
    const rows = Math.floor((narrow - pads - 0.012) / 0.008);
    holes(
      s,
      Array.from({ length: rows + 1 }, (_, i) => [0, pads + 0.008 + i * 0.008] as const),
      thickness,
      0.0021,
    );
    for (const x of [wide + 0.0055, width / 2 - 0.0055]) {
      for (const y of [-0.0065, 0.0065]) {
        bolt(s, [x, railY + y, (out * thickness) / 2], 'z', out);
      }
    }
  });
  const fold = { from: cushionA.at[1] + cushionA.size[1] / 2 + 0.004, to: narrow - 0.006 };
  s.finish(ALUMINIUM);
  for (const x of [-1, 1]) {
    s.box(
      [0.0018, fold.to - fold.from, 0.005],
      [x * (width / 2 - 0.0009), (fold.from + fold.to) / 2, out * (inner + thickness + 0.0022)],
      0.0005,
    );
  }

  // Soft pads in a shallow V, and the thicker cushion above that keeps a cone on its block.
  backing(s, padA, out, inner, CHARCOAL);
  backing(s, cushionA, out, inner, CUSHION);
  for (const pad of [padA, padB]) ribbedPad(s, pad, out);
  for (const { at, size, rotation } of [cushionA, cushionB]) {
    s.finish(CUSHION).within(at, rotation ?? null, () => s.box(size, [0, 0, 0], 0.0014));
  }
  for (const x of [-0.0065, 0.0065]) {
    for (const y of [0.01, 0.038]) bolt(s, [x, y, out * (inner + thickness)], 'z', out);
  }
  return s.build({ occlusion: true });
}

/** Fills the V between two pads and the flat finger behind them. */
function backing(
  s: Sculpt,
  { at, size, rotation }: Box,
  out: 1 | -1,
  inner: number,
  finish: typeof PAD,
): void {
  const slope = Math.tan(2 * Math.asin(Math.abs(rotation?.[1] ?? 0)));
  const reach = Math.abs(at[0]) + size[0] / 2 - 0.0004;
  /** Back of the pads, at a distance from the middle of the finger. */
  const back = (x: number): number =>
    out * at[2] + (Math.abs(at[0]) - x) * slope + size[2] / 2 - 0.0006;
  const outline: Outline = [
    [-reach, -out * back(reach)],
    [0, -out * back(0)],
    [reach, -out * back(reach)],
    [reach, -out * inner],
    [-reach, -out * inner],
  ];
  s.finish(finish).within([0, at[1], 0], FLAT, () => s.prism(outline, size[1] - 0.0006));
}

/** A soft pad with ribs that grip. */
function ribbedPad(s: Sculpt, { at, size, rotation }: Box, out: 1 | -1): void {
  const [width, height, depth] = size;
  const ribs = Math.round(height / 0.0055);
  s.within(at, rotation ?? null, () => {
    s.finish(PAD).box([width, height, depth], [0, 0, 0], 0.0012);
    for (let i = 0; i < ribs; i++) {
      s.box(
        [width - 0.0016, 0.0022, 0.0008],
        [0, -height / 2 + 0.003 + (i * (height - 0.006)) / (ribs - 1), (-out * depth) / 2],
        0.0003,
      );
    }
  });
}

export const buildTreeLifter: RobotBuilder = (robot, team) => ({
  parts: {
    frame: drawLiftFrame(robot, team),
    ...drawBars(robot),
    claw: claw(robot),
    'jaw-left': jaw(robot, 'jaw-left'),
    'jaw-right': jaw(robot, 'jaw-right'),
  },
  wheels: drawWheels(robot),
});
