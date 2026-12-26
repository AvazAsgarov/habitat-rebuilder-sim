/**
 * Arms and rollers of Roller Tube. Each arm slides away from the tube on a rail beside the cage: a
 * servo pushes it outwards, a rubber band pulls it back.
 *
 * All sizes here and in roller-drive.ts are in the frame of the mechanism: its origin is the tube's
 * mouth, the arms slide along z, the rail is on the side of -x and the gears on the side of +x.
 */
import type { BufferGeometry } from 'three';
import type { RobotDefinition } from '../../robots/types';
import { add, conjugate, fromAxisAngle, multiply, rotate, sub, type Vec3 } from '../../shared/math';
import { ALUMINIUM, BLACK_PART, CHARCOAL, HOLE, RUBBER_BAND, SOFT_WHEEL } from '../shade/palette';
import { circle, Sculpt, type Outline } from '../shade/sculpt';
import { boxesOf, partOf, type Box } from './colliders';
import {
  bolt,
  EXTRUSION,
  holes,
  pushing,
  rack,
  rackTooth,
  SERVO_GEAR_RADIUS,
  shaft,
  slider,
} from './kit';
import { ARM_SPROCKET } from './roller-drive';
import { draws, type Draw, type Gearing } from './types';

const HALF = EXTRUSION / 2;
const FACING_FRONT = fromAxisAngle([0, 1, 0], Math.PI / 2);
const FACING_DOWN = fromAxisAngle([1, 0, 0], Math.PI / 2);
const TEETH_OUT = fromAxisAngle([0, 0, 1], Math.PI / 2);

/**
 * Turns the mechanism into the frame of the robot. The gears come to the right side and the servos,
 * which cover more, to the left: the cameras near the claw look from the right.
 */
export const ACROSS = fromAxisAngle([0, 1, 0], -Math.PI / 2);
const toMechanism = (v: Vec3): Vec3 => rotate(conjugate(ACROSS), v);

/**
 * Rail beside the cage on which both arms slide. It is longer than anything the physics knows of, so
 * it stays above the rim when the tube stands on the floor of a container.
 */
export const RAIL = { x: -0.0505, y: 0.1325, length: 0.166 } as const;
/** The servos sit upside down over the rail, and each turns a small gear below. */
export const SERVO = { x: -0.0625, z: 0.036, gearX: -0.0525 } as const;
export const RACK = { x: SERVO.gearX + SERVO_GEAR_RADIUS, y: 0.1465 } as const;
const RACK_SIZE = 0.0046;
/** Outer radius of the hoops around the cage. The plate of each arm stays outside of it. */
export const HOOP = 0.0462;
const ARM_PLATE = 0.0354;
/** As long as the two racks can be without touching each other in the middle. */
const RACK_LENGTH = 0.0485;
const RACK_MIDDLE = ARM_PLATE + 0.002 - RACK_LENGTH / 2;
/** The band runs just in front of the hoops and just behind them. */
const BAND = { x: HOOP + 0.002, y: 0.0965, radius: 0.0015 } as const;

/** Top of the strips and the plate in front. */
const FRONT_TOP = 0.1285;
/**
 * How a strip goes on above the physical one, as (distance from the tube, height). `middle` is the
 * distance of the strip itself.
 */
const frontUpper = (middle: number): Outline => [
  [ARM_PLATE - 0.001, FRONT_TOP],
  [middle - 0.003, FRONT_TOP],
];
/** Behind, the bars of the raised lift come close. Only the shaft of the sprocket needs a hold. */
const rearUpper = (middle: number): Outline => [
  [middle + 0.0045, ARM_SPROCKET.y - 0.004],
  [middle + 0.0015, ARM_SPROCKET.y + 0.0035],
  [middle - 0.003, ARM_SPROCKET.y + 0.0035],
];

/** The gear of the servo that moves this arm, as seen from the tube. */
export function servoGearing(robot: RobotDefinition, id: string): Gearing {
  const out = partOf(robot, id.replace('arm', 'roller')).at[0] < partOf(robot, id).at[0] ? 1 : -1;
  return pushing(robot, {
    on: 'tube',
    at: add(robot.gripper.toolPoint, rotate(ACROSS, [SERVO.gearX, RACK.y, out * SERVO.z])),
    seat: multiply(ACROSS, FACING_DOWN),
    by: id,
    towards: rotate(ACROSS, [1, 0, 0]),
    slide: rotate(ACROSS, [0, 0, 1]),
    tooth: rackTooth(RACK_LENGTH) + out * (RACK_MIDDLE - SERVO.z),
  });
}

export function drawArm(robot: RobotDefinition, id: string): BufferGeometry {
  const s = new Sculpt();
  s.within([0, 0, 0], ACROSS, () => arm(s, robot, id));
  return s.build({ occlusion: true });
}

function arm(s: Sculpt, robot: RobotDefinition, id: string): void {
  const strips = boxesOf(robot, id).map((box): Box => {
    const [x, y, z] = box.size;
    return { ...box, at: toMechanism(box.at), size: [z, y, x] };
  });
  const axle = toMechanism(
    sub(partOf(robot, id.replace('arm', 'roller')).at, partOf(robot, id).at),
  );
  const out = axle[2] < 0 ? -1 : 1;
  const [axleY, axleZ] = [axle[1], Math.abs(axle[2])];

  const [{ at, size }] = strips as [Box];
  const [thickness, height, depth] = size;
  const middle = Math.abs(at[2]);
  const [bottom, top] = [at[1] - height / 2, at[1] + height / 2];
  const isRear = partOf(robot, id.replace('arm', 'roller')).at[0] < partOf(robot, id).at[0];
  const front = Math.max(...strips.map((strip) => strip.at[0]));
  for (const strip of strips) {
    const x = strip.at[0];
    const end = Math.sign(x) as 1 | -1;
    // From the roller's shaft outwards, then up along the side of the cage.
    const upper = isRear ? (x === front ? rearUpper(middle) : []) : frontUpper(middle);
    s.finish(ALUMINIUM).within([x, 0, 0], FACING_FRONT, () => {
      const line: Outline = [
        [axleZ - 0.0055, axleY - 0.003],
        [axleZ - 0.003, axleY - 0.0055],
        [middle + depth / 2 - 0.004, axleY - 0.0055],
        [middle + depth / 2, bottom + 0.004],
        [middle + depth / 2, top],
        [ARM_PLATE - 0.001, top],
        ...upper,
        [middle - 0.003, top],
        [middle - depth / 2, top],
        [middle - depth / 2, axleY + 0.0135],
        [axleZ + 0.002, axleY + 0.0065],
        [axleZ - 0.0055, axleY + 0.0035],
      ];
      s.prism(
        line.map(([z, y]) => [-out * z, y] as const),
        thickness,
      );
      if (end === -1) {
        holes(
          s,
          Array.from({ length: 6 }, (_, i) => [-out * middle, 0.034 + i * 0.008] as const),
          thickness,
        );
      }
    });
    s.finish(CHARCOAL).cylinder(0.0052, thickness + 0.0016, [x, axleY, out * axleZ], 'x', 16);
  }

  // The front strip carries the last chain, inside a flat case.
  s.finish(BLACK_PART).within([front, 0, 0], FACING_FRONT, () => {
    s.prism(
      (
        [
          [middle - depth / 2 - 0.0008, 0.034],
          [middle - depth / 2 + 0.002, 0.03],
          [middle + depth / 2 - 0.002, 0.03],
          [middle + depth / 2 + 0.0008, 0.034],
          [middle + depth / 2 + 0.0008, top - 0.004],
          [middle + depth / 2 - 0.002, top],
          [middle - depth / 2 + 0.002, top],
          [middle - depth / 2 - 0.0008, top - 0.004],
        ] as const
      ).map(([z, y]) => [-out * z, y] as const),
      thickness + 0.0022,
    );
  });
  for (const y of [0.037, 0.06, top - 0.007]) {
    bolt(s, [front + thickness / 2 + 0.0011, y, out * middle], 'x');
  }
  shaft(s, 0.03, [front + 0.01, ARM_SPROCKET.y, out * middle], 'x');
  s.within([ARM_SPROCKET.x, ARM_SPROCKET.y, out * middle], FACING_FRONT, () => sprocket(s));

  (isRear ? rearPlate : frontPlate)(s, out);
  slider(s, 0.0162, HALF + 0.002, [RAIL.x, RAIL.y, out * (ARM_PLATE - 0.001 - 0.0081)]);
  s.within([RACK.x, RACK.y, out * RACK_MIDDLE], TEETH_OUT, () =>
    rack(s, RACK_LENGTH, RACK_SIZE, RACK_SIZE),
  );
  rubberBand(s, robot, id, out);
}

const PLATE_THICKNESS = 0.002;
/** Where the rubber band is tied, and the column beside the cage that holds slider and rack. */
const PIN = BAND.x + 0.004;
const [TIE_LOW, TIE_HIGH] = [BAND.y - 0.0045, BAND.y + 0.0045];
const COLUMN = {
  back: RAIL.x - HALF - 0.0005,
  inner: RACK.x + RACK_SIZE + 0.0006,
  top: RACK.y + 0.0034,
} as const;
/** The end of the plate over the tie at the right, and from the column down to the one at the left. */
const RIGHT_TIE: Outline = [
  [0.032, TIE_LOW],
  [PIN - 0.003, TIE_LOW],
  [PIN, TIE_LOW + 0.003],
  [PIN, TIE_HIGH - 0.003],
  [PIN - 0.003, TIE_HIGH],
];
const LEFT_TIE: Outline = [
  [COLUMN.inner, COLUMN.top],
  [COLUMN.back + 0.002, COLUMN.top],
  [COLUMN.back, COLUMN.top - 0.002],
  [COLUMN.back, TIE_HIGH],
  [-PIN, TIE_HIGH - 0.003],
  [-PIN, TIE_LOW + 0.003],
  [-PIN + 0.003, TIE_LOW],
  [-0.032, TIE_LOW],
];

/** Joins both strips, the slider on the rail and the ends of the rubber band. */
function frontPlate(s: Sculpt, out: 1 | -1): void {
  const outline: Outline = [
    [-0.026, 0.083],
    [0.026, 0.083],
    ...RIGHT_TIE,
    [0.034, TIE_HIGH],
    [0.0265, TIE_HIGH + 0.008],
    [0.0265, FRONT_TOP - 0.002],
    [0.0245, FRONT_TOP],
    [-0.026, FRONT_TOP],
    [COLUMN.inner, FRONT_TOP + 0.007],
    ...LEFT_TIE,
  ];
  const round = [-0.0125, 0.0085].map((x) => circle(0.0062, 16, x, 0.1055));
  armPlate(s, out, outline, round, [0.0875, 0.124]);
}

/** The same behind, but low enough for the bars of the lift to pass when it is all the way up. */
function rearPlate(s: Sculpt, out: 1 | -1): void {
  const top = 0.0995;
  const outline: Outline = [
    [-0.026, 0.083],
    [0.026, 0.083],
    ...RIGHT_TIE,
    [0.036, top],
    [COLUMN.inner - 0.002, top],
    [COLUMN.inner, top + 0.002],
    ...LEFT_TIE,
  ];
  const round = [-0.0125, 0.0005, 0.0135].map((x) => circle(0.004, 14, x, 0.0915));
  armPlate(s, out, outline, round, [0.0875]);
}

function armPlate(
  s: Sculpt,
  out: 1 | -1,
  outline: Outline,
  round: readonly Outline[],
  boltRows: readonly number[],
): void {
  const face = (out * PLATE_THICKNESS) / 2;
  s.finish(ALUMINIUM).within([0, 0, out * ARM_PLATE], null, () => {
    s.prism(outline, PLATE_THICKNESS, { holes: round });
    for (const x of [-0.0235, 0.0225]) {
      for (const y of boltRows) bolt(s, [x, y, face], 'z', out);
    }
    for (const y of [-0.005, 0.005]) bolt(s, [RAIL.x, RAIL.y + y, face], 'z', out);
  });
}

/**
 * Rubber tubing from arm to arm. Each arm draws its half and a bit more, so the halves slide into
 * each other when the arms move.
 */
function rubberBand(s: Sculpt, robot: RobotDefinition, id: string, out: 1 | -1): void {
  const widest = robot.joints.find((joint) => joint.id === id)!.max;
  const from = ARM_PLATE + 0.004;
  const to = -widest - 0.002;
  const thinner = out === 1 ? 0 : 0.0001;
  for (const x of [-BAND.x, BAND.x]) {
    s.finish(RUBBER_BAND).cylinder(
      BAND.radius - thinner,
      from - to,
      [x, BAND.y, (out * (from + to)) / 2],
      'z',
      10,
      0.0004,
    );
    s.finish(CHARCOAL).cylinder(0.0026, 0.003, [x, BAND.y, out * (from + 0.0008)], 'z', 12);
  }
}

function sprocket(s: Sculpt): void {
  const { radius, teeth } = ARM_SPROCKET;
  const outline = Array.from({ length: teeth }, (_, i) =>
    (
      [
        [0, -0.0024],
        [0.22, -0.0024],
        [0.48, 0.0012],
        [0.74, 0.0012],
      ] as const
    ).map(([share, r]): [number, number] => {
      const angle = ((i + share) / teeth) * 2 * Math.PI;
      return [(radius + r) * Math.cos(angle), (radius + r) * Math.sin(angle)];
    }),
  ).flat();
  s.finish(BLACK_PART).prism(outline, 0.0026, { solid: false });
  s.finish(CHARCOAL).cylinder(0.0058, 0.007, [0, 0, 0], 'z', 14);
}

/** Two soft grip wheels side by side on a hex shaft. Their ribs make the turning easy to see. */
export function drawRoller(robot: RobotDefinition, id: string): Draw {
  const { shape } = partOf(robot, id).colliders[0]!;
  if (shape.type !== 'cylinder') throw new Error(`${id} is not a cylinder`);
  const { radius, length } = shape;
  const draw = (): BufferGeometry => {
    const s = new Sculpt();
    s.within([0, 0, 0], ACROSS, () => roller(s, radius, length));
    return s.build({ occlusion: true });
  };
  return draws(draw, { key: `roller ${radius} ${length}` });
}

function roller(s: Sculpt, radius: number, length: number): void {
  const ribs = 9;
  const tread = Array.from({ length: ribs }, (_, i) =>
    (
      [
        [0, -0.0026],
        [0.16, -0.0026],
        [0.24, -0.0009],
        [0.4, 0],
        [0.58, 0.0001],
        [0.76, 0],
        [0.92, -0.0009],
      ] as const
    ).map(([share, r]): [number, number] => {
      const angle = ((i + share) / ribs) * 2 * Math.PI;
      return [(radius + r) * Math.cos(angle), (radius + r) * Math.sin(angle)];
    }),
  ).flat();
  const wide = length / 2 - 0.0012;
  for (const end of [-1, 1] as const) {
    s.within([(end * length) / 4, 0, 0], FACING_FRONT, () => {
      s.finish(SOFT_WHEEL).prism(tread, wide, {
        smooth: true,
        solid: false,
        dim: (x, y) => (Math.hypot(x, y) < radius - 0.0015 ? 0.1 : 1),
      });
      s.solid([radius * 1.6, radius * 1.6, wide]);
      for (const face of [-1, 1]) {
        s.finish(CHARCOAL).cylinder(0.0062, 0.0008, [0, 0, (face * wide) / 2], 'z', 18, 0.0003);
        s.finish(HOLE);
        for (let i = 0; i < 5; i++) {
          const angle = (i / 5) * 2 * Math.PI;
          s.cylinder(
            0.0012,
            0.0003,
            [0.0088 * Math.cos(angle), 0.0088 * Math.sin(angle), face * (wide / 2 + 0.0001)],
            'z',
            8,
            0,
          );
        }
      }
    });
  }
  shaft(s, length + 0.0145, [0, 0, 0], 'x');
}
