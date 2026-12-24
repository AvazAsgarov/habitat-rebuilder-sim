/**
 * What turns the rollers of Roller Tube, in the frame of the mechanism (see roller-arm.ts). One
 * motor turns two equal gears against each other. Each gear drives a chain along the side of the
 * cage, and the sprocket of an arm runs under its chain wherever the arm slides.
 */
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import { BLACK_PART, CHARCOAL } from '../shade/palette';
import type { Outline, Sculpt } from '../shade/sculpt';
import {
  bolt,
  chain,
  collar,
  COLLAR,
  coreHexMotor,
  gear,
  gearRadius,
  GEAR_WIDTH,
  shaft,
} from './kit';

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
    // Local x of the chain looks to the left.
    s.within([CHAIN_X, 0, 0], FACING_FRONT, () => {
      const [a, b] = [-out * INNER_Z, -out * OUTER_Z];
      chain(s, [Math.max(a, b), Y], [Math.min(a, b), Y], SPROCKET.radius, 0);
    });
    s.within([GEAR_X, Y, out * INNER_Z], FACING_FRONT, () => {
      // Half a tooth further on one side, so that the teeth mesh.
      const turn = out === 1 ? 0 : Math.PI / TEETH;
      s.within([0, 0, 0], fromAxisAngle([0, 0, 1], turn), () => gear(s, TEETH));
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
