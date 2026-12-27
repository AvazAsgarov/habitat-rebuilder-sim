/** What all robots share: a frame of 15 mm extrusion, chains to the wheels, electronics, a tower. */
import type { BufferGeometry } from 'three';
import type { RobotDefinition } from '../../robots/types';
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import { chainOf } from '../../sim/robot/chains';
import type { Team } from '../../spec/field';
import { ALUMINIUM, BLACK_PART, CABLE, CABLE_RED, STEEL, TEAM_COLOR } from '../shade/palette';
import { roundedRect, Sculpt } from '../shade/sculpt';
import type { Steps } from '../steps';
import { boxesOf, type Box } from './colliders';
import {
  battery,
  bearing,
  bolt,
  bracket,
  chain,
  collar,
  COLLAR,
  controlHub,
  driveMotor,
  EXTRUSION,
  extrusion,
  FLANGE,
  flange,
  grid,
  looseChain,
  plate,
  shaft,
  sprockets,
} from './kit';
import { breakable, draws, type Draw } from './types';
import { running } from './running';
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
  /** What fills the room between the rails and the electronics. */
  readonly deck: Box;
  readonly electronics: Box;
  readonly tower: Box;
  readonly rails: readonly Box[];
  /** Underside of the rails and top of the deck. */
  readonly under: number;
  readonly top: number;
  /** Lower edge of the electronics. */
  readonly shelf: number;
}

export function chassisOf(robot: RobotDefinition): Chassis {
  const [deck, electronics, tower, ...rails] = boxesOf(robot, 'frame') as [Box, Box, Box, ...Box[]];
  return {
    deck,
    electronics,
    tower,
    rails,
    under: rails[0]!.at[1] - rails[0]!.size[1] / 2,
    top: deck.at[1] + deck.size[1] / 2,
    shelf: electronics.at[1] - electronics.size[1] / 2,
  };
}

/**
 * Everything below the mechanism: rails, wheels' axles, drive motors, hub, battery, team plates. In
 * steps, because it is most of a robot.
 */
export function* drawChassis(s: Sculpt, robot: RobotDefinition, team: Team): Steps<void> {
  const chassis = chassisOf(robot);
  yield* rails(s, chassis);
  yield* drivetrain(s, robot, chassis);
  yield* electronics(s, chassis);
  yield* teamPlates(s, chassis, team);
}

function* rails(s: Sculpt, { deck, rails, under }: Chassis): Steps<void> {
  const [length, , width] = deck.size;
  const rail = under + HALF;
  const side = width / 2 - HALF;
  const end = length / 2 - HALF;
  for (const { size, at } of rails) {
    if (size[0] > size[2]) extrusion(s, size[0], at, 'x', [-1, 1]);
    else extrusion(s, size[2], at, 'z');
    yield;
  }
  // Corner brackets on top.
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
    yield;
  }
}

const SPROCKET = 0.0125;
/** So many links of the chain go round with one turn of a wheel. */
const TEETH = 12;
const LINK_TURN = (2 * Math.PI) / TEETH;

/** Where the chains run: outside the rails, from the motor of each side to its two axles. */
function chainPlan({ wheels }: RobotDefinition, { deck }: Chassis) {
  const side = deck.size[2] / 2 - HALF;
  return {
    side,
    axleX: Math.max(...wheels.map(({ at }) => at[0])),
    axleY: wheels[0]!.at[1],
    motor: [0.062, deck.at[1] + 0.001],
    // The chains of the front and the rear wheels run next to each other.
    chainFront: side + SPROCKET,
    chainRear: side + 0.0195,
  } as const;
}

/** One chain for each wheel. When it is off it hangs from the motor; the longer one lies on the floor. */
export const drawChains = (robot: RobotDefinition) =>
  robot.wheels.map((wheel) => {
    const out = Math.sign(wheel.at[2]);
    const isFront = wheel.at[0] > 0;
    const { axleX, axleY, motor, chainFront, chainRear } = chainPlan(robot, chassisOf(robot));
    const [x, y] = motor;
    const outside = Math.abs(wheel.at[2]) + wheel.width / 2;
    /** Its six sides look the same again after two links, like the chain. */
    const shaftEnd = (s: Sculpt, turned: number): void => {
      const turn = fromAxisAngle(Z_AXIS, turned * LINK_TURN);
      s.within([x, y, out * (chainRear + 0.002)], turn, () => shaft(s, 0.007, [0, 0, 0]));
    };
    const whole = (): BufferGeometry =>
      running((turned) => {
        const s = new Sculpt();
        if (isFront) chain(s, motor, [axleX, axleY], SPROCKET, out * chainFront, turned);
        else {
          chain(s, [-axleX, axleY], motor, SPROCKET, out * chainRear, turned);
          shaftEnd(s, turned);
        }
        return s.build({ occlusion: true, floor: 0 });
      });
    const broken = (): BufferGeometry => {
      const s = new Sculpt();
      if (isFront) {
        looseChain(s, [
          [x, y + SPROCKET, out * chainFront],
          [x + 0.014, y - 0.012, out * chainFront],
          [x + 0.012, 0.03, out * (chainFront + 0.004)],
          [x - 0.004, 0.016, out * (chainFront + 0.008)],
          [x - 0.015, 0.035, out * (chainFront + 0.002)],
          [x - 0.013, y - 0.01, out * chainFront],
        ]);
      } else {
        looseChain(s, [
          [x, y + SPROCKET, out * chainRear],
          [x + 0.013, y - 0.01, out * chainRear],
          [x + 0.008, 0.028, out * (chainRear + 0.012)],
          [x - 0.012, LYING, out * outside],
          [x - 0.06, LYING, out * (outside + 0.028)],
          [x - 0.105, LYING, out * (outside + 0.012)],
          [x - 0.09, LYING, out * (outside - 0.014)],
          [x - 0.045, LYING, out * (outside - 0.006)],
          [x - 0.018, 0.03, out * (chainRear + 0.006)],
          [x - 0.013, y - 0.01, out * chainRear],
        ]);
        shaftEnd(s, 0);
      }
      return s.build({ occlusion: true, floor: 0 });
    };
    const name = chainOf(wheel);
    // All robots stand on the same chassis.
    const key = [name, axleX, axleY, ...motor, chainFront, outside].join(' ');
    return breakable(
      name,
      'frame',
      (isBroken) => (isBroken ? draws(broken, { key: `${key} broken` }) : draws(whole, { key })),
      { by: wheel.id, pairs: TEETH / 2 },
    );
  });

/** A link that lies on the floor, from its middle down. */
const LYING = 0.0031;

function* drivetrain(s: Sculpt, robot: RobotDefinition, chassis: Chassis): Steps<void> {
  const { wheels } = robot;
  const { electronics, under, top, shelf } = chassis;
  // Axles in bearing blocks, one motor per side.
  const { side, axleX, axleY, motor, chainFront, chainRear } = chainPlan(robot, chassis);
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
    s.finish(BLACK_PART).cylinder(
      0.0058,
      to - from,
      [wheel.at[0], axleY, (out * (from + to)) / 2],
      'z',
      14,
    );
    // A narrow wheel leaves room for a clamping collar at the end of the shaft.
    const outside = middle + wheel.width / 2;
    if (tip - outside > 0.006) {
      collar(s, [wheel.at[0], axleY, out * (outside + 0.0028)]);
    }
    yield;
  }
  for (const out of [-1, 1] as const) {
    sprockets(s, motor, [axleX, axleY], SPROCKET, out * chainFront);
    sprockets(s, [-axleX, axleY], motor, SPROCKET, out * chainRear);
    yield;
    s.within(
      [motor[0], motor[1], out * (side - HALF - 0.001)],
      out === 1 ? null : BACK_TO_FRONT,
      () => driveMotor(s),
    );
    yield;
    // Its end turns, so it belongs to the outer chain.
    shaft(s, 0.024, [motor[0], motor[1], out * (side + 0.007)]);
    // Plate that holds the motor on the rail.
    s.within([motor[0], motor[1] + 0.002, out * (side + HALF - 0.001)], null, () => {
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
    yield;
  }
}

function* electronics(s: Sculpt, { electronics: box, under, top, shelf }: Chassis): Steps<void> {
  // Deck plate on spacers with the Control Hub and the battery.
  const [length, , width] = box.size;
  s.within([box.at[0], shelf - 0.0015, 0], FLAT, () => {
    plate(s, length, width, 0.003, BLACK_PART, grid(length - 0.012, width - 0.012, 0.0095));
  });
  yield;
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
  yield;
  s.within([box.at[0] + 0.003, shelf + 0.003, -0.0425], null, () => controlHub(s));
  yield;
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
 * the blue ones the stripes are blue, so that both teams have the same shape.
 */
function* teamPlates(s: Sculpt, { electronics: box, shelf }: Chassis, team: Team): Steps<void> {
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
    yield;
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
  s.finish({ ...FLAG[team], color: STRIPE_COLOR[team] });
  for (const x of [-0.038, 0, 0.038]) {
    s.prism(
      [
        [x - wide - slant, -half],
        [x + wide - slant, -half],
        [x + wide + slant, half],
        [x - wide + slant, half],
      ],
      0.0024,
      { solid: false },
    );
  }
}

/**
 * The shafts of the mechanism run past the uprights, just in front of them: nobody drills a 9 mm
 * hole through a 15 mm extrusion. A plate on each upright reaches forward and holds the bearing.
 */
export const POST_BEHIND = 0.0145;
const PLATE = 0.003;

/** Distance from the middle to the outer face of the plates that carry the shafts. */
export const plateFace = ({ tower }: Chassis): number => tower.size[2] / 2 + PLATE;

/** Two uprights with gussets. */
export function drawTower(s: Sculpt, { tower, under }: Chassis): void {
  const bottom = tower.at[1] - tower.size[1] / 2;
  const top = tower.at[1] + tower.size[1] / 2;
  const upright = tower.size[2] / 2 - HALF;
  const foot = under + EXTRUSION;
  const x = tower.at[0] - POST_BEHIND;
  for (const z of [-1, 1] as const) {
    extrusion(s, top - foot, [x, (top + foot) / 2, z * upright], 'y', [1]);
    // Behind the upright there is no room: the electronics begin there.
    s.within([x, foot + 0.008, z * (upright + HALF + PLATE / 2)], null, () => {
      s.finish(BLACK_PART).prism(
        [
          [-HALF, -0.02],
          [0.027, -0.02],
          [0.027, -0.008],
          [HALF, 0.03],
          [-HALF, 0.03],
        ],
        PLATE,
      );
      for (const [boltX, y] of [
        [0, -0.013],
        [0.02, -0.013],
        [0, 0.006],
        [0, 0.022],
      ] as const) {
        bolt(s, [boltX, y, (z * PLATE) / 2], 'z', z);
      }
    });
  }
  extrusion(s, 2 * upright - EXTRUSION, [x, bottom + 0.022, 0], 'z');
}

/** A plate that carries one shaft beside an upright; left is -1, right is 1. */
export function drawBearingPlate(
  s: Sculpt,
  chassis: Chassis,
  [x, y]: readonly [x: number, y: number, z: number],
  side: 1 | -1,
): void {
  const [back, front] = [-POST_BEHIND - HALF, 0.0085];
  s.within([x, y, side * (plateFace(chassis) - PLATE / 2)], null, () => {
    s.finish(BLACK_PART).within([(back + front) / 2, 0, 0], null, () => {
      s.prism(roundedRect(front - back, 0.036, 0.005, 3), PLATE);
    });
    for (const dy of [-0.0125, 0.0125]) {
      bolt(s, [-POST_BEHIND, dy, (side * PLATE) / 2], 'z', side);
    }
  });
  drawShaftEnd(s, [x, y, side * plateFace(chassis)], side);
}

/** The end of a shaft in a plate: bearing, clamping collar, and a bit of the shaft. */
export function drawShaftEnd(s: Sculpt, [x, y, z]: Vec3, side: 1 | -1): void {
  flange(s, [x, y, z + (side * FLANGE) / 2]);
  collar(s, [x, y, z + side * (FLANGE + COLLAR / 2)]);
  shaft(s, 0.008, [x, y, z + side * (FLANGE + COLLAR - 0.0025)]);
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
