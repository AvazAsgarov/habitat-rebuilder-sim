/** What all robots share: a frame of 15 mm extrusion, chains to the wheels, electronics, a tower. */
import type { BufferGeometry } from 'three';
import type { RobotDefinition } from '../../robots/types';
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import type { Team } from '../../spec/field';
import {
  ALUMINIUM,
  BLACK_PART,
  CABLE,
  CABLE_RED,
  CHARCOAL,
  NYLON,
  STEEL,
  TEAM_COLOR,
} from '../shade/palette';
import { roundedRect, Sculpt } from '../shade/sculpt';
import { boxOf, type Box } from './colliders';
import {
  battery,
  bearing,
  bolt,
  bracket,
  chain,
  controlHub,
  driveMotor,
  EXTRUSION,
  extrusion,
  grid,
  plate,
  shaft,
} from './kit';
import { draws, type Draw } from './types';
import { wheelLook } from './wheels';

const HALF = EXTRUSION / 2;
const FLAG = {
  blue: { color: TEAM_COLOR.blue, roughness: 0.38 },
  red: { color: TEAM_COLOR.red, roughness: 0.38 },
} as const;
const STRIPE_COLOR: Record<Team, number> = { blue: TEAM_COLOR.blue, red: 0xf1f1ee };
const Z_AXIS: Vec3 = [0, 0, 1];
const FLAT = fromAxisAngle([1, 0, 0], -Math.PI / 2);
const BACK_TO_FRONT = fromAxisAngle([0, 1, 0], Math.PI);

/** Heights and places that mechanisms and their cables need. */
export interface Chassis {
  readonly deck: Box;
  readonly electronics: Box;
  readonly tower: Box;
  /** Underside of the rails and top of the deck. */
  readonly under: number;
  readonly top: number;
  /** Lower edge of the electronics. */
  readonly shelf: number;
}

export function chassisOf(robot: RobotDefinition): Chassis {
  const [deck, electronics, tower] = [0, 1, 2].map((i) => boxOf(robot, 'frame', i)) as [
    Box,
    Box,
    Box,
  ];
  return {
    deck,
    electronics,
    tower,
    under: deck.at[1] - deck.size[1] / 2,
    top: deck.at[1] + deck.size[1] / 2,
    shelf: electronics.at[1] - electronics.size[1] / 2,
  };
}

/** Everything below the mechanism: rails, wheels' axles, drive motors, hub, battery, team plates. */
export function drawChassis(s: Sculpt, robot: RobotDefinition, team: Team): void {
  const chassis = chassisOf(robot);
  rails(s, chassis);
  drivetrain(s, robot, chassis);
  electronics(s, chassis);
  teamPlates(s, chassis, team);
}

function rails(s: Sculpt, { deck, tower, under }: Chassis): void {
  const [length, , width] = deck.size;
  const rail = under + HALF;
  const side = width / 2 - HALF;
  const end = length / 2 - HALF;
  // Two long rails, five cross rails, corner brackets on top.
  for (const z of [-side, side]) extrusion(s, length, [0, rail, z], 'x');
  for (const x of [-end, -0.095, tower.at[0], 0.1, end]) {
    extrusion(s, width - 2 * EXTRUSION, [x, rail, 0], 'z');
  }
  for (const [x, sx] of [
    [-end, 1],
    [end, -1],
  ] as const) {
    for (const sz of [-1, 1]) {
      s.within([x, rail + HALF + 0.0015, sz * side], FLAT, () => {
        // In the bracket's frame x stays forward and y points to the left.
        const turn = sx === 1 ? (sz === 1 ? 0 : -Math.PI / 2) : sz === 1 ? Math.PI / 2 : Math.PI;
        s.within([0, 0, 0], fromAxisAngle(Z_AXIS, turn), () => bracket(s));
      });
    }
  }
}

function drivetrain(
  s: Sculpt,
  { wheels }: RobotDefinition,
  { deck, electronics, under, top, shelf }: Chassis,
): void {
  // Axles in bearing blocks, chains outside the rails, one motor per side.
  const side = deck.size[2] / 2 - HALF;
  const axleY = wheels[0]!.at[1];
  const motor: readonly [number, number] = [0.062, deck.at[1] + 0.001];
  // The chains of the front and the rear wheels run next to each other.
  const chainFront = side + 0.0125;
  const chainRear = side + 0.0195;
  for (const wheel of wheels) {
    const out = Math.sign(wheel.at[2]);
    const middle = Math.abs(wheel.at[2]);
    const tip = middle + 0.0145;
    shaft(s, 0.085, [wheel.at[0], axleY, out * (tip - 0.0425)]);
    for (const z of [out * side, out * (side - 0.026)]) {
      s.within([wheel.at[0], axleY, z], null, () => bearing(s, under - axleY));
    }
    // A spacer fills the shaft from the sprocket to the wheel.
    const from = (wheel.at[0] > 0 ? chainFront : chainRear) + 0.005;
    const to = middle - wheel.width / 2 + 0.001;
    s.finish(NYLON).cylinder(
      0.0062,
      to - from,
      [wheel.at[0], axleY, (out * (from + to)) / 2],
      'z',
      14,
    );
    // A narrow wheel leaves room for a clamping collar at the end of the shaft.
    const outside = middle + wheel.width / 2;
    if (tip - outside > 0.006) {
      s.finish(CHARCOAL).cylinder(
        0.0068,
        0.005,
        [wheel.at[0], axleY, out * (outside + 0.0028)],
        'z',
        18,
      );
    }
  }
  for (const out of [-1, 1] as const) {
    const front = Math.max(...wheels.map((wheel) => wheel.at[0]));
    chain(s, motor, [front, axleY], 0.0125, out * chainFront);
    chain(s, [-front, axleY], motor, 0.0125, out * chainRear);
    s.within(
      [motor[0], motor[1], out * (side - HALF - 0.001)],
      out === 1 ? null : BACK_TO_FRONT,
      () => driveMotor(s),
    );
    shaft(s, 0.03, [motor[0], motor[1], out * (side + 0.01)]);
    // Plate that holds the motor on the rail.
    s.within([motor[0], deck.at[1] + 0.003, out * (side + HALF - 0.001)], null, () => {
      s.finish(ALUMINIUM).prism(roundedRect(0.05, 0.039, 0.005, 3), 0.002);
      for (const x of [-0.019, 0.019]) {
        for (const y of [-0.014, 0.014]) bolt(s, [x, y, out * 0.001], 'z', out);
      }
    });
    // Its thick wire from the hub.
    s.finish(CABLE).cable(
      [
        [electronics.at[0] + 0.07, shelf + 0.018, -0.03 + out * 0.012],
        [electronics.at[0] + 0.088, shelf + 0.022, -0.02 + out * 0.03],
        [electronics.at[0] + 0.1, top - 0.012, out * 0.05],
        [motor[0] - 0.02, top - 0.018, out * 0.052],
        [motor[0] - 0.004, motor[1] + 0.01, out * 0.045],
      ],
      0.0021,
    );
  }
}

function electronics(s: Sculpt, { electronics: box, under, top, shelf }: Chassis): void {
  // Deck plate on spacers with the Control Hub and the battery.
  const [length, , width] = box.size;
  s.within([box.at[0], shelf - 0.0015, 0], FLAT, () => {
    plate(s, length, width, 0.003, BLACK_PART, grid(length - 0.012, width - 0.012, 0.0095));
  });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const at: Vec3 = [box.at[0] + x * (length / 2 - 0.0075), 0, z * (width / 2 - 0.012)];
      s.finish(STEEL).cylinder(
        0.0032,
        top - under - EXTRUSION - 0.002,
        [at[0], (under + EXTRUSION + top) / 2, at[2]],
        'y',
        10,
      );
      bolt(s, [at[0], shelf, at[2]], 'y');
    }
  }
  s.within([box.at[0] + 0.003, shelf + 0.003, -0.0425], null, () => controlHub(s));
  s.within([box.at[0] + 0.004, shelf, 0.0545], null, () => battery(s));
  for (const [k, finish] of [CABLE, CABLE_RED].entries()) {
    s.finish(finish).cable(
      [
        [box.at[0] - 0.061, shelf + 0.03, 0.05 + k * 0.005],
        [box.at[0] - 0.074, shelf + 0.036, 0.04 + k * 0.004],
        [box.at[0] - 0.073, shelf + 0.033, 0.012 + k * 0.004],
        [box.at[0] - 0.06, shelf + 0.021, -0.004 + k * 0.004],
      ],
      0.0018,
    );
  }
  // Main switch.
  s.within([box.at[0] + 0.062, shelf, 0.018], null, () => {
    s.finish(BLACK_PART).box([0.022, 0.016, 0.018], [0, 0.008, 0], 0.002);
    s.finish(CABLE_RED).box([0.012, 0.003, 0.009], [0, 0.0172, 0], 0.001);
  });
}

/**
 * Plates in the team's colour around the electronics. The red ones have white stripes as well. On
 * the blue ones the stripes are blue and hidden in the plate, so that both teams have the same shape.
 */
function teamPlates(s: Sculpt, { electronics: box, shelf }: Chassis, team: Team): void {
  const [length, , width] = box.size;
  const flag = FLAG[team];
  const height = 0.044;
  const y = shelf + height / 2 + 0.006;
  const back = box.at[0] - length / 2;
  s.within([back - 0.001, y, 0], fromAxisAngle([0, 1, 0], Math.PI / 2), () => {
    s.finish(flag).prism(roundedRect(width - 0.004, height, 0.006, 4), 0.0022);
    stripes(s, height, team);
    for (const x of [-1, 1]) {
      bolt(s, [x * (width / 2 - 0.012), 0.012, -0.0011], 'z', -1);
      bolt(s, [x * (width / 2 - 0.012), -0.012, -0.0011], 'z', -1);
    }
  });
  for (const z of [-1, 1] as const) {
    s.within([box.at[0], y, z * (width / 2)], null, () => {
      s.finish(flag).prism(roundedRect(length * 0.86, height, 0.006, 4), 0.0022);
      stripes(s, height, team);
      for (const x of [-1, 1]) bolt(s, [x * length * 0.37, 0, z * 0.0011], 'z', z);
    });
  }
}

/** Slanted stripes across a plate, wide enough to be seen from the driver's place. */
function stripes(s: Sculpt, height: number, team: Team): void {
  const [half, wide, slant] = [height / 2, 0.011, 0.012];
  const thickness = team === 'red' ? 0.0027 : 0.0017;
  s.finish({ ...FLAG[team], color: STRIPE_COLOR[team] });
  for (const x of [-0.038, 0, 0.038]) {
    s.prism(
      [
        [x - wide - slant, -half],
        [x + wide - slant, -half],
        [x + wide + slant, half],
        [x - wide + slant, half],
      ],
      thickness,
      { solid: false },
    );
  }
}

/** Two uprights with gussets, and bearing plates where shafts turn in them. */
export function drawTower(
  s: Sculpt,
  { tower, under }: Chassis,
  /** Middle of each shaft; all of them lie in the tower. */
  shafts: readonly Vec3[],
  /** Sides that get bearing plates: left is -1, right is 1. */
  bearings: readonly (1 | -1)[] = [-1, 1],
): void {
  const bottom = tower.at[1] - tower.size[1] / 2;
  const top = tower.at[1] + tower.size[1] / 2;
  const upright = tower.size[2] / 2 - HALF;
  const foot = under + EXTRUSION;
  for (const z of [-1, 1] as const) {
    extrusion(s, top - foot, [tower.at[0], (top + foot) / 2, z * upright], 'y');
    const outside = z * (upright + HALF + 0.0015);
    s.within([tower.at[0], foot + 0.008, outside], z === 1 ? null : BACK_TO_FRONT, () => {
      s.finish(BLACK_PART).prism(
        [
          [-0.024, -0.02],
          [0.024, -0.02],
          [0.024, -0.008],
          [0.0075, 0.03],
          [-0.0075, 0.03],
          [-0.024, -0.008],
        ],
        0.003,
      );
      for (const [x, y] of [
        [-0.017, -0.013],
        [0.017, -0.013],
        [0, 0.006],
        [0, 0.022],
      ] as const) {
        bolt(s, [x, y, 0.0015], 'z');
      }
    });
    for (const at of bearings.includes(z) ? shafts : []) {
      s.within([at[0], at[1], outside], z === 1 ? null : BACK_TO_FRONT, () => {
        s.finish(BLACK_PART).prism(roundedRect(0.024, 0.036, 0.005, 3), 0.003);
        s.finish(CHARCOAL).cylinder(0.0082, 0.0045, [0, 0, 0.0008], 'z', 18);
        for (const y of [-0.0135, 0.0135]) bolt(s, [0, y, 0.0015], 'z');
      });
    }
  }
  extrusion(s, 2 * upright - EXTRUSION, [tower.at[0], bottom + 0.022, 0], 'z');
  for (const at of shafts) {
    shaft(s, tower.size[2] + 0.012, at);
    for (const z of [-1, 1]) {
      s.finish(NYLON).cylinder(
        0.0062,
        0.004,
        [at[0], at[1], z * (tower.size[2] / 2 + 0.005)],
        'z',
        14,
      );
    }
  }
}

export const drawWheels = (robot: RobotDefinition, team: Team): Record<string, Draw> =>
  Object.fromEntries(
    robot.wheels.map((wheel) => {
      const key = ['wheel', wheel.type, wheel.side, wheel.radius, wheel.width].join(' ');
      const draw = (): BufferGeometry => {
        const s = new Sculpt();
        wheelLook(s, wheel, team);
        return s.build({ occlusion: true });
      };
      return [wheel.id, draws(draw, { key, painted: true })];
    }),
  );
