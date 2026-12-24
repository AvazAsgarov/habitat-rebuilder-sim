/**
 * The lift of Tree Lifter and Roller Tube. Two pairs of bars turn in the tower. A motor behind the
 * tower drives the lower pair through gears on the right side, where everybody can see them.
 */
import type { BufferGeometry } from 'three';
import { LIFT } from '../../robots/lift';
import type { RobotDefinition } from '../../robots/types';
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import type { Team } from '../../spec/field';
import { ALUMINIUM, BLACK_PART, CABLE, CHARCOAL, NYLON, STEEL } from '../shade/palette';
import { roundedRect, Sculpt } from '../shade/sculpt';
import { chassisOf, drawChassis, drawTower, type Chassis } from './chassis';
import { boxOf, partOf } from './colliders';
import {
  bolt,
  driveMotor,
  EXTRUSION,
  extrusion,
  gear,
  gearRadius,
  grid,
  holes,
  shaft,
} from './kit';
import { draws, type Draw } from './types';

const HALF = EXTRUSION / 2;
const SMALL_GEAR = 45;
const LARGE_GEAR = 125;
const GEAR_WIDTH = 0.008;

/** Behind and below the shaft it drives: there the motor clears the bars and the electronics. */
const GEAR_DISTANCE = gearRadius(SMALL_GEAR) + gearRadius(LARGE_GEAR);
const MOTOR: Vec3 = [
  LIFT.pivot[0] - GEAR_DISTANCE * Math.SQRT1_2,
  LIFT.pivot[1] - GEAR_DISTANCE * Math.SQRT1_2,
  0,
];
/** Outside the bearings and the ends of both shafts. */
const gearZ = ({ tower }: Chassis): number => tower.size[2] / 2 + 0.0135;

/** Each pair of bars runs just inside the uprights. */
const barZ = ({ tower }: Chassis): number => tower.size[2] / 2 - EXTRUSION - HALF - 0.001;
const LINK = 0.002;
/** Thin ends, so that what hangs on the bars can sit close to their shafts. */
const LINK_END = 0.0062;

/** The parts that both robots share. */
export const drawLift = (robot: RobotDefinition, team: Team): Record<string, Draw> => ({
  frame: draws(() => frame(robot, team), {
    painted: true,
    // All that `frame` reads from a robot.
    key: JSON.stringify(['lift frame', partOf(robot, 'frame').colliders, robot.wheels]),
  }),
  ...Object.fromEntries(
    (['lift-lower', 'lift-upper'] as const).map((id) => {
      // All that `bars` reads from a robot.
      const key = JSON.stringify([id, boxOf(robot, id, 0), chassisOf(robot).tower]);
      return [id, draws(() => bars(robot, id), { key })];
    }),
  ),
});

function frame(robot: RobotDefinition, team: Team): BufferGeometry {
  const s = new Sculpt();
  const chassis = chassisOf(robot);
  const upper: Vec3 = [LIFT.pivot[0], LIFT.pivot[1] + LIFT.gap, 0];
  drawChassis(s, robot, team);
  drawTower(s, chassis, [LIFT.pivot, upper], [-1]);

  // One plate carries both shafts and the motor.
  const side = chassis.tower.size[2] / 2;
  const [x, y] = LIFT.pivot;
  const [mx, my] = MOTOR;
  const plateZ = side + 0.0015;
  s.finish(BLACK_PART).within([0, 0, plateZ], null, () => {
    s.prism(
      [
        [mx - 0.02, my - 0.021],
        [mx + 0.021, my - 0.021],
        [x + 0.012, y - 0.032],
        [x + 0.012, upper[1] + 0.012],
        [x + 0.009, upper[1] + 0.015],
        [x - 0.009, upper[1] + 0.015],
        [x - 0.012, upper[1] + 0.012],
        [x - 0.012, y + 0.014],
        [mx - 0.02, my + 0.021],
      ],
      0.003,
    );
  });
  for (const at of [LIFT.pivot, upper]) {
    s.finish(CHARCOAL).cylinder(0.0082, 0.0045, [at[0], at[1], plateZ + 0.0008], 'z', 18);
  }
  for (const dy of [-0.024, 0.0225]) bolt(s, [x, y + dy, plateZ + 0.0015], 'z');
  for (const dx of [-0.0125, 0.0125]) {
    for (const dy of [-0.0125, 0.0125]) bolt(s, [mx + dx, my + dy, plateZ + 0.0015], 'z');
  }
  s.within([mx, my, side], null, () => driveMotor(s, 3));
  shaft(s, 0.024, [mx, my, side + 0.01]);
  s.within([mx, my, gearZ(chassis)], fromAxisAngle([0, 0, 1], 0.02), () =>
    gear(s, SMALL_GEAR, GEAR_WIDTH),
  );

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
  s.cable(
    [
      [electronics.at[0] + 0.069, shelf + 0.018, -0.05],
      [electronics.at[0] + 0.088, shelf + 0.022, -0.046],
      [tower.at[0] - 0.0095, shelf + 0.055, -(side - HALF)],
      [tower.at[0] - 0.0095, y - 0.03, -(side - HALF)],
      [x - 0.013, y + 0.002, -barZ(chassis)],
    ],
    0.0016,
  );
  s.finish(BLACK_PART);
  for (const at of [shelf + 0.06, y - 0.045]) {
    s.box([EXTRUSION + 0.0044, 0.0025, EXTRUSION + 0.0014], [x - 0.0012, at, -(side - HALF)], 5e-4);
  }
  return s.build({ occlusion: true, floor: 0 });
}

function bars(robot: RobotDefinition, id: 'lift-lower' | 'lift-upper'): BufferGeometry {
  const s = new Sculpt();
  const chassis = chassisOf(robot);
  const length = boxOf(robot, id, 0).size[0];
  const z = barZ(chassis);
  const [from, to] = [-0.0085, length - 0.0125];
  for (const side of [-1, 1] as const) {
    extrusion(s, to - from, [(from + to) / 2, 0, side * z], 'x');
    for (const face of [-1, 1] as const) {
      s.within([length, 0, side * z + face * (HALF + LINK / 2)], null, () => {
        s.finish(BLACK_PART).prism(linkEnd(), LINK, { smooth: false });
        for (const x of [-0.034, -0.02]) {
          bolt(s, [x, 0, (face * LINK) / 2], 'z', face);
        }
      });
    }
    // Between the plates a spacer keeps the shaft in the middle.
    s.finish(NYLON).cylinder(0.0046, EXTRUSION - 0.0004, [length, 0, side * z], 'z', 14);
  }
  // Where the camera looks through between the bars, there is only this one tie.
  extrusion(s, 2 * (z - HALF), [length * 0.4, 0, 0], 'z');
  if (id === 'lift-lower') lowerShaft(s, chassis, z);
  else {
    for (const side of [-1, 1]) {
      s.finish(STEEL).cylinder(0.0055, 0.0008, [0, 0, side * (z - HALF - 0.0004)], 'z', 14, 1e-4);
    }
  }
  if (id === 'lift-upper') return s.build({ occlusion: true });
  // The hand's wire, tied to the left bar.
  const top = HALF + 0.0017;
  s.finish(CABLE).cable(
    [
      [-0.013, 0.002, -z],
      [-0.004, top + 0.0015, -z],
      [0.05, top, -z + 0.0012],
      [length * 0.45, top, -z - 0.001],
      [length - 0.06, top, -z],
      [length - 0.03, top - 0.003, -z + 0.011],
      [length, -0.001, -0.008],
    ],
    0.0016,
    30,
  );
  s.finish(BLACK_PART);
  for (const x of [0.045, 0.115, length - 0.062]) {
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
  for (const side of [-1, 1] as const) {
    s.finish(CHARCOAL).cylinder(0.0105, 0.004, [0, 0, side * (z - HALF - 0.002)], 'z', 20);
    bolt(s, [0.0072, 0, side * (z - HALF - 0.004)], 'z', -side as 1 | -1);
    bolt(s, [-0.0072, 0, side * (z - HALF - 0.004)], 'z', -side as 1 | -1);
  }
  const at = gearZ(chassis);
  s.within([0, 0, at], null, () => gear(s, LARGE_GEAR, GEAR_WIDTH));
  shaft(s, 0.018, [0, 0, at]);
  s.finish(NYLON).cylinder(0.0068, 0.004, [0, 0, at + GEAR_WIDTH / 2 + 0.004], 'z', 16);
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
    shaft(s, 2 * end + 0.007, [0, y, 0]);
    for (const side of [-1, 1]) {
      s.finish(CHARCOAL).cylinder(0.006, 0.003, [0, y, side * (end + 0.0018)], 'z', 16);
    }
  }
}
