/**
 * What turns the rollers of Roller Tube, in the frame of the mechanism (see roller-arm.ts). One
 * motor turns two equal gears against each other. Each gear drives a chain along the side of the
 * cage, and the sprocket of an arm runs under its chain wherever the arm slides.
 */
import { add, fromAxisAngle, type Vec3 } from '../../shared/math';
import { BLACK_PART, CHARCOAL } from '../shade/palette';
import { Sculpt, type Outline } from '../shade/sculpt';
import {
  bolt,
  chain,
  collar,
  COLLAR,
  coreHexMotor,
  drawGear,
  gearRadius,
  GEAR_WIDTH,
  shaft,
} from './kit';
import { running } from './running';
import type { Fittings, Gearing, RobotLook } from './types';

const FACING_FRONT = fromAxisAngle([0, 1, 0], Math.PI / 2);
const TEETH = 45;
/**
 * Height of both gears and of the chains. The lowest part of the drive, the motor, stays above the
 * rim when the tube stands on the floor of a container.
 */
const Y = 0.143;
const INNER_Z = gearRadius(TEETH);
const OUTER_Z = 0.076;
const SPROCKET = { radius: 0.0103, teeth: 10 } as const;
const CHAIN_X = 0.0456;
const GEAR_X = CHAIN_X + 0.0034 + GEAR_WIDTH / 2;
const PLATE = { x: 0.0405, thickness: 0.002 } as const;
const MOTOR: Vec3 = [GEAR_X + GEAR_WIDTH / 2 + 0.0145, Y, -INNER_Z];

/** Inner face of the plate that carries all this, and the middle of the motor. */
export const DRIVE = { inside: PLATE.x - PLATE.thickness / 2, motor: MOTOR } as const;
/** Height and distance of the two bolts that hold the plate. */
export const DRIVE_BOLTS = { y: 0.1845, z: 0.016 } as const;
/** The sprocket on each arm, under the lower run of its chain. */
export const ARM_SPROCKET = {
  ...SPROCKET,
  x: CHAIN_X,
  y: Y - 2 * SPROCKET.radius,
} as const;

/** The rollers turn against each other. One motor drives both, so everything goes with this one. */
const ROLLER = 'roller-front';

/**
 * Both gears, seen from the tube, whose mouth is given. The gear of a roller turns against it. The
 * number of teeth is odd, so that two gears which stand alike fit into each other.
 */
export const rollerGears = (mouth: Vec3): Pick<RobotLook, 'gears' | 'gearing'> => {
  const gearing = (out: 1 | -1): Gearing => ({
    on: 'tube',
    at: add(mouth, [-out * INNER_Z, Y, GEAR_X]),
    by: ROLLER,
    turn: 0,
    ratio: out,
  });
  return {
    gears: { 'drive-front': drawGear(TEETH), 'drive-back': drawGear(TEETH) },
    gearing: { 'drive-front': gearing(-1), 'drive-back': gearing(1) },
  };
};

export const rollerChains = ([x, y]: Vec3): Fittings => ({
  fittings: {
    'drive-chains': () =>
      running((turned) => {
        const s = new Sculpt();
        for (const out of [-1, 1] as const) {
          const [a, b] = [x - out * INNER_Z, x - out * OUTER_Z];
          const [right, left] = [Math.max(a, b), Math.min(a, b)];
          chain(s, [right, y + Y], [left, y + Y], SPROCKET.radius, CHAIN_X, out * turned);
        }
        return s.build({ occlusion: true });
      }),
  },
  fitting: {
    'drive-chains': {
      on: 'tube',
      isBroken: false,
      run: { by: ROLLER, pairs: SPROCKET.teeth / 2 },
    },
  },
});

export function drawRollerDrive(s: Sculpt): void {
  const front = PLATE.x + PLATE.thickness / 2;
  const right: Outline = [
    [0, Y - 0.0125],
    [OUTER_Z + 0.004, Y - 0.0125],
    [OUTER_Z + 0.0085, Y - 0.008],
    [OUTER_Z + 0.0085, Y + 0.008],
    [OUTER_Z + 0.004, Y + 0.0125],
    [0.05, Y + 0.0145],
    [0.034, Y + 0.02],
    [0.0255, Y + 0.03],
    [0.0255, 0.1885],
    [0.0225, 0.1915],
  ];
  s.finish(BLACK_PART).within([PLATE.x, 0, 0], FACING_FRONT, () => {
    s.prism([...right, ...right.map(([z, y]) => [-z, y] as const).reverse()], PLATE.thickness, {
      divisions: 1,
    });
  });
  for (const out of [-1, 1] as const) {
    // The shade of what runs and turns by itself.
    s.within([0, Y, out * INNER_Z], null, () => {
      s.solid([GEAR_WIDTH, 1.7 * INNER_Z, 1.7 * INNER_Z], [GEAR_X, 0, 0]);
      const long = OUTER_Z - INNER_Z;
      s.solid([0.005, 2 * SPROCKET.radius, long], [CHAIN_X, 0, (out * long) / 2]);
    });
    const end = GEAR_X + GEAR_WIDTH / 2 + COLLAR;
    collar(s, [end - COLLAR / 2, Y, out * INNER_Z], 'x');
    for (const [z, to] of [
      [INNER_Z, end + 0.0015],
      [OUTER_Z, PLATE.x + 0.01],
    ] as const) {
      const from = PLATE.x - 0.003;
      shaft(s, to - from, [(from + to) / 2, Y, out * z], 'x');
    }
    bolt(s, [front, DRIVE_BOLTS.y, out * DRIVE_BOLTS.z], 'x');
  }
  // The motor stands upright on three spacers.
  s.within(MOTOR, FACING_FRONT, () => {
    s.within([0, 0, 0], fromAxisAngle([0, 0, 1], Math.PI), () => coreHexMotor(s));
  });
  const back = MOTOR[0] - 0.012;
  for (const [y, z] of [
    [Y + 0.026, -0.009],
    [Y + 0.026, 0.009],
    [Y + 0.035, 0],
  ] as const) {
    s.finish(CHARCOAL).cylinder(
      0.0032,
      back - front,
      [(back + front) / 2, y, MOTOR[2] + z],
      'x',
      12,
    );
  }
}
