/**
 * Tree Lifter: the shared lift with a tall claw. Two fingers on each side slide on a rail, one for
 * each block of a tree. The servo of that side moves both with a small gear and a rack.
 */
import type { BufferGeometry } from 'three';
import type { RobotDefinition } from '../../robots/types';
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import {
  ALUMINIUM,
  BLACK_PART,
  CABLE,
  CHARCOAL,
  CUSHION,
  ORANGE,
  PAD,
  STEEL,
} from '../shade/palette';
import { roundedRect, Sculpt, type Finish, type Outline } from '../shade/sculpt';
import { drawChains, drawWheels } from './chassis';
import { boxesOf, boxOf, partOf, type Box } from './colliders';
import {
  bolt,
  EXTRUSION,
  extrusion,
  drawServoGear,
  grid,
  holes,
  inSeat,
  pushing,
  rack,
  rackTooth,
  servo,
  SERVO_GEAR_RADIUS,
  servoGearShade,
  slider,
} from './kit';
import { drawHinge, drawLift, HINGE_FRONT, liftGears } from './lift';
import { allFittings, breakable, type Gearing, type RobotBuilder } from './types';

const HALF = EXTRUSION / 2;
const FLAT = fromAxisAngle([1, 0, 0], -Math.PI / 2);
const FACING_FRONT = fromAxisAngle([0, 1, 0], Math.PI / 2);

/** Middle of each servo's gear to the side, clear of the bars. */
const SERVO_Z = 0.0487;
/** Places in the frame of the claw. */
const RAIL_X = HINGE_FRONT + HALF;
const SLIDER_FRONT = RAIL_X + 0.0207;
const SLIDER_TOP = HALF + 0.0037;
const PITCH_LINE = SLIDER_TOP + 0.0046;
const GEAR_X = RAIL_X + 0.009;
/** Height of the servos and their gears. */
const GEAR_Y = PITCH_LINE + SERVO_GEAR_RADIUS;

const [RACK_FROM, RACK_TO] = [-0.0115, SERVO_Z - 0.0085];
/** The rack on each upper finger, outwards from the place of the finger. */
const RACK = { middle: (RACK_FROM + RACK_TO) / 2, length: RACK_TO - RACK_FROM } as const;

/** Places on a finger, outwards from its pads. */
const PAD_BACK = 0.0052;
const PLATE = 0.003;
const LOWER_PLATE = 0.008;
/** Length of the slider of a lower finger along the rail. */
const SLIDER_LENGTH = 0.0075;
const LEVER = { y: 0.166, z: 0.0145, thickness: 0.0025 } as const;

function claw(robot: RobotDefinition): BufferGeometry {
  const s = new Sculpt();
  const rail = boxOf(robot, 'claw', 1);
  // Long enough for the sliders of the lower fingers, which sit further out.
  const length = rail.size[2] + 0.012;
  drawHinge(s, robot, 'claw');
  extrusion(s, length, [RAIL_X, rail.at[1], 0], 'z', [-1, 1]);

  // Both servos look through a plate above the rail.
  const plate: Vec3 = [HINGE_FRONT + 0.001, GEAR_Y - 0.001, 0];
  s.within(plate, FACING_FRONT, () => {
    s.finish(BLACK_PART).prism(roundedRect(2 * SERVO_Z + 0.066, 0.029, 0.004, 3), 0.002);
    holes(s, grid(0.026, 0.018), 0.002);
  });
  for (const side of [-1, 1] as const) {
    if (side !== WEAK) fingerServo(s, side, false);
    servoGearShade(s, [GEAR_X, GEAR_Y, side * SERVO_Z], 'x');
    for (const y of [-0.006, 0.006]) {
      bolt(s, [plate[0] + 0.001, GEAR_Y + y, side * 0.021], 'x');
    }
    s.finish(CABLE).cable(
      [
        [HINGE_FRONT - 0.018, GEAR_Y, side * (SERVO_Z + 0.014)],
        [HINGE_FRONT - 0.026, GEAR_Y + 0.004, side * SERVO_Z],
        [HINGE_FRONT - 0.018, GEAR_Y + 0.012, side * 0.034],
        [HINGE_FRONT - 0.006, GEAR_Y + 0.006, side * 0.009],
        [0.0045, 0.006, side * 0.004 - 0.004],
        [0, -0.001, -0.008],
      ],
      0.0014,
    );
  }
  return s.build({ occlusion: true });
}

/** The side whose servo gives way in a hard crash. */
const WEAK = -1;

function fingerServo(s: Sculpt, side: 1 | -1, isBroken: boolean): void {
  const seat: Vec3 = [HINGE_FRONT - 0.0073, GEAR_Y, side * (SERVO_Z + 0.01)];
  inSeat(s, seat, isBroken, () => {
    // Output to the front, long side along the rail, output shaft towards the middle.
    s.within([0, 0, 0], fromAxisAngle([0, 0, 1], -Math.PI / 2), () => {
      s.within([0, 0, 0], fromAxisAngle([0, 1, 0], (side * Math.PI) / 2), () => servo(s));
    });
  });
}

function weakServo(isBroken: boolean): BufferGeometry {
  const s = new Sculpt();
  fingerServo(s, WEAK, isBroken);
  return s.build({ occlusion: true });
}

/** The rail and the rack's height, seen from a finger. */
function railOf(robot: RobotDefinition, id: string): { x: number; y: number } {
  const { at: jawAt } = partOf(robot, id);
  const { at: clawAt } = partOf(robot, 'claw');
  return { x: clawAt[0] - jawAt[0] + RAIL_X, y: clawAt[1] - jawAt[1] };
}

/** The finger for the upper block and the cone. It carries the rack and the balance bar. */
function upperFinger(robot: RobotDefinition, id: string, out: 1 | -1): BufferGeometry {
  const s = new Sculpt();
  const [padA, padB, cushionA, cushionB, strip, shoulder] = boxesOf(robot, id) as [
    Box,
    Box,
    Box,
    Box,
    Box,
    Box,
  ];
  const rail = railOf(robot, id);

  // The slider sits on the inner side of the finger, so that it stays on the rail when it opens.
  const block = 0.0115;
  slider(s, block, SLIDER_FRONT - RAIL_X, [rail.x, rail.y, out * (PAD_BACK - block / 2 - 0.0002)]);
  const rackX = rail.x + GEAR_X - RAIL_X;
  s.within([rackX, rail.y + PITCH_LINE, out * RACK.middle], null, () =>
    rack(s, RACK.length, 0.0046, PITCH_LINE - SLIDER_TOP + 0.0004),
  );

  const [back, front] = [strip.at[0] - strip.size[0] / 2, strip.at[0] + strip.size[0] / 2];
  const bottom = padA.at[1] - padA.size[1] / 2 + 0.0005;
  const pads = cushionA.at[1] + cushionA.size[1] / 2;
  const top = shoulder.at[1] + shoulder.size[1] / 2 + 0.006;
  const wide = rail.x + HALF + 0.0025;
  const narrow = shoulder.at[1] - shoulder.size[1] / 2 - 0.004;
  s.within([0, 0, out * (PAD_BACK + PLATE / 2)], null, () => {
    s.finish(ALUMINIUM).prism(
      [
        [back, bottom],
        [front, bottom],
        [front, top - 0.004],
        [front - 0.004, top],
        [wide, top],
        [wide, narrow + 0.009],
        [back, narrow],
      ],
      PLATE,
      { divisions: 4 },
    );
    fingerHoles(s, strip.at[0], pads + 0.008, LEVER.y - 0.012);
    for (const y of [-0.0065, 0.0065]) {
      for (const x of [wide + 0.0055, front - 0.0055]) {
        bolt(s, [x, rail.y + y, (out * PLATE) / 2], 'z', out);
      }
    }
  });

  // Soft pads in a shallow V, and the thicker cushion above that keeps a cone on its block.
  backing(s, padA, out, CHARCOAL);
  backing(s, cushionA, out, CUSHION);
  for (const pad of [padA, padB]) ribbedPad(s, pad, out);
  for (const { at, size, rotation } of [cushionA, cushionB]) {
    s.finish(CUSHION).within(at, rotation ?? null, () => s.box(size, [0, 0, 0], 0.0014));
  }
  for (const y of [padA.at[1], cushionA.at[1]]) {
    for (const x of [-0.0055, 0.0055]) {
      bolt(s, [strip.at[0] + x, y, out * (PAD_BACK + PLATE)], 'z', out);
    }
  }
  balanceBar(s, out, strip.at[0], [rackX + 0.0025, rail.y + PITCH_LINE - 0.002]);
  return s.build({ occlusion: true });
}

/**
 * The rack pulls the middle of this bar, and each end pulls one finger. So both fingers press
 * equally, also when one meets its block a little earlier.
 */
function balanceBar(
  s: Sculpt,
  out: 1 | -1,
  reach: number,
  rackAt: readonly [number, number],
): void {
  const half = reach + 0.0045;
  const { y, z, thickness } = LEVER;
  s.finish(BLACK_PART).within([0, y, out * (z + thickness / 2)], null, () => {
    s.prism(roundedRect(2 * half, 0.0085, 0.004, 4), thickness);
  });
  for (const x of [-reach, reach]) {
    s.finish(STEEL).cylinder(0.002, z - PAD_BACK, [x, y, (out * (z + PAD_BACK)) / 2], 'z', 10);
    bolt(s, [x, y, out * (z + thickness)], 'z', out);
  }
  // Outside of the sliders a lever runs up to the rack.
  const lever = LOWER_PLATE + PLATE + SLIDER_LENGTH + 0.0008;
  s.finish(ORANGE).within([0, 0, out * (lever + 0.001)], null, () => {
    s.prism(
      [
        [-0.0035, y - 0.005],
        [0.0035, y - 0.005],
        [0.0045, y],
        [rackAt[0] + 0.009, rackAt[1] - 0.003],
        [rackAt[0] + 0.006, rackAt[1]],
        [rackAt[0], rackAt[1]],
        [rackAt[0], rackAt[1] - 0.018],
        [-0.0045, y],
      ],
      0.002,
    );
  });
  s.finish(STEEL).cylinder(0.002, lever - z, [0, y, (out * (lever + z)) / 2], 'z', 10);
  bolt(s, [0, y, out * (lever + 0.002)], 'z', out);
}

/** The finger for the lower block. It runs up behind the other one. */
function lowerFinger(robot: RobotDefinition, id: string, out: 1 | -1): BufferGeometry {
  const s = new Sculpt();
  const [padA, padB, , strip] = boxesOf(robot, id) as [Box, Box, Box, Box];
  const rail = railOf(robot, id);
  const [back, front] = [strip.at[0] - strip.size[0] / 2, strip.at[0] + strip.size[0] / 2];
  const under = rail.y - SLIDER_TOP - 0.0006;
  const wide = rail.x + HALF + 0.001;
  slider(s, SLIDER_LENGTH, -wide + 0.0005 + HALF + 0.001, [
    rail.x,
    rail.y,
    out * (LOWER_PLATE + PLATE + SLIDER_LENGTH / 2),
  ]);
  s.within([0, 0, out * (LOWER_PLATE + PLATE / 2)], null, () => {
    s.finish(ALUMINIUM).prism(
      [
        [back, 0.003],
        [front, 0.003],
        [front, rail.y + HALF],
        [wide, rail.y + HALF],
        [wide, under],
        [back, under],
      ],
      PLATE,
      { divisions: 4 },
    );
    fingerHoles(s, strip.at[0], padA.size[1] + 0.012, LEVER.y - 0.012);
  });
  backing(s, padA, out, CHARCOAL);
  for (const pad of [padA, padB]) ribbedPad(s, pad, out);
  const height = padA.size[1] - 0.001;
  s.finish(CHARCOAL).box(
    [strip.size[0] - 0.001, height, LOWER_PLATE - PAD_BACK + 0.0004],
    [strip.at[0], padA.at[1], (out * (LOWER_PLATE + PAD_BACK)) / 2],
    0.0006,
  );
  for (const x of [-0.0055, 0.0055]) {
    bolt(s, [strip.at[0] + x, padA.at[1], out * (LOWER_PLATE + PLATE)], 'z', out);
  }
  return s.build({ occlusion: true });
}

/** A row of holes along the middle of a finger's plate. */
function fingerHoles(s: Sculpt, x: number, from: number, to: number): void {
  const count = Math.floor((to - from) / 0.008) + 1;
  holes(
    s,
    Array.from({ length: count }, (_, i) => [x, from + i * 0.008] as const),
    PLATE,
    0.0021,
  );
}

/** Fills the V between two pads and the flat finger behind them. */
function backing(s: Sculpt, { at, size, rotation }: Box, out: 1 | -1, finish: Finish): void {
  const slope = Math.tan(2 * Math.asin(Math.abs(rotation?.[1] ?? 0)));
  const reach = Math.abs(at[0]) + size[0] / 2 - 0.0004;
  /** Back of the pads, at a distance from the middle of the finger. */
  const back = (x: number): number =>
    out * at[2] + (Math.abs(at[0]) - x) * slope + size[2] / 2 - 0.0006;
  const outline: Outline = [
    [-reach, -out * back(reach)],
    [0, -out * back(0)],
    [reach, -out * back(reach)],
    [reach, -out * PAD_BACK],
    [-reach, -out * PAD_BACK],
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

/** The servo of each side pushes the upper finger. A strip of plastic takes the lower one along. */
const servoGearing = (robot: RobotDefinition, out: 1 | -1): Gearing =>
  pushing(robot, {
    on: 'claw',
    at: [GEAR_X, GEAR_Y, out * SERVO_Z],
    seat: FACING_FRONT,
    by: out > 0 ? 'jaw-right' : 'jaw-left',
    towards: [0, -1, 0],
    slide: [0, 0, 1],
    tooth: rackTooth(RACK.length) + out * (RACK.middle - SERVO_Z),
  });

export const buildTreeLifter: RobotBuilder = (robot, team) => ({
  parts: {
    ...drawLift(robot, team),
    claw: () => claw(robot),
    'jaw-left': () => upperFinger(robot, 'jaw-left', -1),
    'jaw-right': () => upperFinger(robot, 'jaw-right', 1),
    'jaw-low-left': () => lowerFinger(robot, 'jaw-low-left', -1),
    'jaw-low-right': () => lowerFinger(robot, 'jaw-low-right', 1),
  },
  wheels: drawWheels(robot, team),
  gears: { ...liftGears(robot).gears, 'servo-left': drawServoGear, 'servo-right': drawServoGear },
  gearing: {
    ...liftGears(robot).gearing,
    'servo-left': servoGearing(robot, -1),
    'servo-right': servoGearing(robot, 1),
  },
  ...allFittings([
    ...drawChains(robot),
    breakable('hand', 'claw', (isBroken) => () => weakServo(isBroken)),
  ]),
});
