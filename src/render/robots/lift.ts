/**
 * The lift of Tree Lifter and Roller Tube. Two pairs of bars turn in the tower. A motor behind the
 * tower drives the lower pair through gears on the right side, where everybody can see them.
 */
import type { BufferGeometry } from 'three';
import { LIFT } from '../../robots/lift';
import type { RobotDefinition } from '../../robots/types';
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import type { Team } from '../../spec/field';
import { ARM_GEARS } from '../../spec/kit';
import { ALUMINIUM, BLACK_PART, CABLE, CHARCOAL } from '../shade/palette';
import { roundedRect, Sculpt } from '../shade/sculpt';
import type { Steps } from '../steps';
import {
  chassisOf,
  drawBearingPlate,
  drawChassis,
  drawTower,
  plateFace,
  POST_BEHIND,
  type Chassis,
} from './chassis';
import { boxOf, partOf } from './colliders';
import {
  bolt,
  collar,
  COLLAR,
  drawGear,
  driveMotor,
  EXTRUSION,
  extrusion,
  flange,
  FLANGE,
  gear,
  gearRadius,
  GEAR_WIDTH,
  grid,
  holes,
  loop,
  meshing,
  shaft,
} from './kit';
import { drawsInSteps, type Draw, type RobotLook } from './types';

const HALF = EXTRUSION / 2;
const BACKWARDS = fromAxisAngle([0, 1, 0], Math.PI);
const { small: SMALL_GEAR, large: LARGE_GEAR } = ARM_GEARS;

/** Behind and below the shaft it drives: there the motor clears the bars and the electronics. */
const GEAR_DISTANCE = gearRadius(SMALL_GEAR) + gearRadius(LARGE_GEAR);
const MOTOR: Vec3 = [
  LIFT.pivot[0] - GEAR_DISTANCE * Math.SQRT1_2,
  LIFT.pivot[1] - GEAR_DISTANCE * Math.SQRT1_2,
  0,
];
/** Outside the bearings of both shafts. */
const gearZ = (chassis: Chassis): number => plateFace(chassis) + FLANGE + 0.0005 + GEAR_WIDTH / 2;

/** Each pair of bars runs just inside the uprights. */
const barZ = ({ tower }: Chassis): number => tower.size[2] / 2 - EXTRUSION - HALF - 0.001;
const LINK = 0.002;
/** Thin ends, so that what hangs on the bars can sit close to their shafts. */
const LINK_END = 0.0062;

/** The parts that both robots share. */
export const drawLift = (robot: RobotDefinition, team: Team): Record<string, Draw> => ({
  frame: drawsInSteps(() => frame(robot, team), {
    painted: true,
    // All that `frame` reads from a robot.
    key: JSON.stringify(['lift frame', partOf(robot, 'frame').colliders, robot.wheels]),
  }),
  ...Object.fromEntries(
    (['lift-lower', 'lift-upper'] as const).map((id) => {
      // All that `bars` reads from a robot.
      const key = JSON.stringify([id, boxOf(robot, id, 0), chassisOf(robot).tower]);
      return [id, drawsInSteps(() => bars(robot, id), { key })];
    }),
  ),
});

/** The motor's gear turns while the bars swing. */
export const liftGears = (robot: RobotDefinition): Pick<RobotLook, 'gears' | 'gearing'> => ({
  gears: { motor: drawGear(SMALL_GEAR) },
  gearing: {
    motor: {
      on: 'frame',
      at: [MOTOR[0], MOTOR[1], gearZ(chassisOf(robot))],
      by: 'lift-lower',
      ...meshing(LARGE_GEAR, SMALL_GEAR, (-3 * Math.PI) / 4),
    },
  },
});

function* frame(robot: RobotDefinition, team: Team): Steps<BufferGeometry> {
  const s = new Sculpt();
  const chassis = chassisOf(robot);
  const upper: Vec3 = [LIFT.pivot[0], LIFT.pivot[1] + LIFT.gap, 0];
  yield* drawChassis(s, robot, team);
  drawTower(s, chassis);
  yield;
  for (const at of [LIFT.pivot, upper]) drawBearingPlate(s, chassis, at, -1);
  yield;

  // On the right one plate carries both shafts and the motor.
  const side = chassis.tower.size[2] / 2;
  const face = plateFace(chassis);
  const [x, y] = LIFT.pivot;
  const [mx, my] = MOTOR;
  const [back, front] = [x - POST_BEHIND - HALF, x + 0.0085];
  s.finish(BLACK_PART).within([0, 0, (side + face) / 2], null, () => {
    s.prism(
      [
        [mx - 0.02, my - 0.021],
        [back + EXTRUSION, my - 0.021],
        [back + EXTRUSION, y - 0.02],
        [front, y - 0.012],
        [front, upper[1] + 0.009],
        [front - 0.003, upper[1] + 0.012],
        [back + 0.003, upper[1] + 0.012],
        [back, upper[1] + 0.009],
        [back, y + 0.012],
        [mx - 0.02, my + 0.021],
      ],
      face - side,
    );
  });
  for (const at of [LIFT.pivot, upper]) flange(s, [at[0], at[1], face + FLANGE / 2]);
  for (const dy of [-0.055, -0.03, LIFT.gap / 2, LIFT.gap]) {
    bolt(s, [x - POST_BEHIND, y + dy, face], 'z');
  }
  for (const dx of [-0.0125, 0.0125]) {
    for (const dy of [-0.0125, 0.0125]) bolt(s, [mx + dx, my + dy, face], 'z');
  }
  yield;
  // The upper shaft ends behind the large gear.
  for (const at of [LIFT.pivot, upper]) shaft(s, 2 * face + FLANGE, at);
  s.within([mx, my, side], null, () => driveMotor(s, 3));
  const tip = gearZ(chassis) + GEAR_WIDTH / 2 + COLLAR;
  shaft(s, tip + 0.0015 - side, [mx, my, (side + tip + 0.0015) / 2]);
  collar(s, [mx, my, tip - COLLAR / 2]);

  yield;

  // Wires: a thick one to the motor, a thin one up the left upright to the hand.
  const { electronics, shelf, tower } = chassis;
  s.finish(CABLE);
  s.cable(
    [
      [electronics.at[0] + 0.069, shelf + 0.018, -0.062],
      [electronics.at[0] + 0.082, shelf + 0.034, -0.07],
      [mx + 0.004, my - 0.022, -0.074],
      [mx, my, -0.066],
    ],
    0.0021,
  );
  // It runs down the inner side of the upright, from the loop around the shaft.
  const [post, inside] = [tower.at[0] - POST_BEHIND, -(side - EXTRUSION - WIRE)];
  s.cable(
    [
      [electronics.at[0] + 0.069, shelf + 0.018, -0.05],
      [post - 0.004, shelf + 0.03, -0.043],
      [post, shelf + 0.055, inside],
      [post, y - 0.036, inside],
      [x - 0.0125, y - 0.017, -0.021],
      [x - WIRE_LOOP, y, wireZ(chassis)],
    ],
    WIRE,
  );
  s.finish(BLACK_PART);
  for (const at of [shelf + 0.06, y - 0.045]) {
    s.box([EXTRUSION + 0.0014, 0.0025, EXTRUSION + 0.0046], [post, at, -(side - HALF)], 5e-4);
  }
  yield;
  return s.build({ occlusion: true, floor: 0 });
}

/** The hand's wire is this thick, and goes once around the shaft: so it lasts when the lift moves. */
const WIRE = 0.0016;
const WIRE_LOOP = 0.0078;
const wireZ = (chassis: Chassis): number => -(barZ(chassis) - HALF - LINK - HUB - 0.003);
/** Thickness of the clamping hubs on the driven shaft. */
const HUB = 0.004;

function* bars(robot: RobotDefinition, id: 'lift-lower' | 'lift-upper'): Steps<BufferGeometry> {
  const s = new Sculpt();
  const chassis = chassisOf(robot);
  const length = boxOf(robot, id, 0).size[0];
  const z = barZ(chassis);
  const inset = 0.0125;
  for (const side of [-1, 1] as const) {
    yield;
    extrusion(s, length - 2 * inset, [length / 2, 0, side * z], 'x', [-1, 1]);
    // Thin plates at both ends hold the shafts, so that no hole weakens the bar.
    for (const [x, turn] of [
      [0, BACKWARDS],
      [length, null],
    ] as const) {
      s.within([x, 0, side * z], turn, () => {
        for (const face of [-1, 1] as const) {
          s.within([0, 0, face * (HALF + LINK / 2)], null, () => {
            s.finish(BLACK_PART).prism(linkEnd(), LINK);
            for (const dx of [-0.034, -0.02]) {
              bolt(s, [dx, 0, (face * LINK) / 2], 'z', face);
            }
          });
        }
        // Between the plates a spacer keeps the shaft in the middle.
        s.finish(CHARCOAL).cylinder(0.0046, EXTRUSION - 0.0004, [0, 0, 0], 'z', 14);
      });
    }
  }
  // Where the camera looks through between the bars, there is only this one tie.
  extrusion(s, 2 * (z - HALF), [length * 0.4, 0, 0], 'z');
  if (id === 'lift-upper') {
    for (const side of [-1, 1]) collar(s, [0, 0, side * (z - HALF - LINK - COLLAR / 2)]);
    return s.build({ occlusion: true });
  }
  yield;
  lowerShaft(s, chassis, z);
  yield;
  // The hand's wire, tied to the left bar.
  const top = HALF + WIRE;
  const at = wireZ(chassis);
  s.finish(CABLE);
  s.cable(
    [
      ...loop(WIRE_LOOP, at, at),
      [0.012, top, at - 0.004],
      [0.04, top, -z + 0.002],
      [length * 0.45, top, -z - 0.001],
      [length - 0.06, top, -z],
      [length - 0.03, top - 0.003, -z + 0.011],
      [length, -0.001, -0.008],
    ],
    WIRE,
    46,
  );
  s.finish(BLACK_PART);
  for (const x of [0.055, 0.115, length - 0.062]) {
    s.box([0.0025, EXTRUSION + 0.0046, EXTRUSION + 0.0014], [x, 0.0012, -z], 0.0006);
  }
  return s.build({ occlusion: true });
}

/** Outline of the plate at the front end of a bar, round about the shaft. */
function linkEnd(): [number, number][] {
  const nose = Array.from({ length: 7 }, (_, i): [number, number] => {
    const angle = ((i / 6 - 0.5) * 150 * Math.PI) / 180;
    return [LINK_END * Math.cos(angle), LINK_END * Math.sin(angle)];
  });
  return [[-0.042, -HALF], [-0.011, -HALF], ...nose, [-0.011, HALF], [-0.042, HALF]];
}

/** The driven shaft turns with the lower bars: clamping hubs inside, the large gear outside. */
function lowerShaft(s: Sculpt, chassis: Chassis, z: number): void {
  const inside = z - HALF - LINK;
  for (const side of [-1, 1] as const) {
    s.finish(BLACK_PART).cylinder(0.0105, HUB, [0, 0, side * (inside - HUB / 2)], 'z', 20);
    for (const x of [-0.0072, 0.0072]) {
      bolt(s, [x, 0, side * (inside - HUB)], 'z', -side as 1 | -1);
    }
  }
  const at = gearZ(chassis);
  s.within([0, 0, at], null, () => gear(s, LARGE_GEAR));
  const end = at + GEAR_WIDTH / 2;
  collar(s, [0, 0, end + COLLAR / 2]);
  shaft(s, 0.008, [0, 0, end + COLLAR - 0.0025]);
}

/** Front of the plate that joins both pairs of bars, in the frame of the hand. */
export const HINGE_FRONT = 0.0088;
const HINGE_PLATE = 0.002;

/**
 * What the front ends of the bars turn in: an upright plate with two cheeks, and a shaft for each
 * pair. `drop` lengthens the plate downwards.
 */
export function drawHinge(s: Sculpt, robot: RobotDefinition, hand: string, drop = 0): void {
  const plate = boxOf(robot, hand, 0);
  const z = barZ(chassisOf(robot));
  const [, height, width] = plate.size;
  const middle: Vec3 = [HINGE_FRONT - HINGE_PLATE / 2, plate.at[1] - drop / 2, 0];
  s.within(middle, fromAxisAngle([0, 1, 0], Math.PI / 2), () => {
    s.finish(ALUMINIUM).prism(roundedRect(width, height + drop, 0.003, 3), HINGE_PLATE);
    holes(s, grid(width - 0.012, height + drop - 0.01), HINGE_PLATE);
  });
  const cheek = z - HALF - LINK - 0.0022;
  for (const side of [-1, 1] as const) {
    s.finish(ALUMINIUM).within([0, 0, side * cheek], null, () => {
      s.prism(
        [
          [-0.0075, -0.0045],
          [-0.0045, -0.0075],
          [HINGE_FRONT - HINGE_PLATE, -0.0075],
          [HINGE_FRONT - HINGE_PLATE, LIFT.gap + 0.0075],
          [-0.0045, LIFT.gap + 0.0075],
          [-0.0075, LIFT.gap + 0.0045],
        ],
        0.0025,
      );
    });
  }
  const end = z + HALF + LINK;
  for (const y of [0, LIFT.gap]) {
    shaft(s, 2 * (end + COLLAR) + 0.003, [0, y, 0]);
    for (const side of [-1, 1]) {
      collar(s, [0, y, side * (end + COLLAR / 2)]);
    }
  }
}
