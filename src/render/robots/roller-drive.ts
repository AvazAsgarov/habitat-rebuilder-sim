/**
 * What turns the rollers of Roller Tube, in the frame of the tube's mouth. One motor turns two
 * equal gears against each other. Each gear drives a chain along the front, and the sprocket of an
 * arm runs under its chain wherever the arm slides.
 */
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import { BLACK_PART, CHARCOAL } from '../shade/palette';
import type { Outline, Sculpt } from '../shade/sculpt';
import { bolt, chain, coreHexMotor, gear, gearRadius, shaft } from './kit';

const FACING_FRONT = fromAxisAngle([0, 1, 0], Math.PI / 2);
const TEETH = 45;
/** Height of both gears and of the chains: just above the rim of a container. */
const Y = 0.133;
const INNER_Z = gearRadius(TEETH);
const OUTER_Z = 0.076;
const SPROCKET = { radius: 0.0103, teeth: 10 } as const;
const CHAIN_X = 0.0456;
const GEAR = { x: 0.0517, width: 0.005 } as const;
const PLATE = { x: 0.0405, thickness: 0.002 } as const;
const MOTOR: Vec3 = [0.0675, Y, -INNER_Z];

/** Back of the plate in front of the cage, and the middle of the motor. */
export const FRONT_PLATE = { x: PLATE.x - PLATE.thickness / 2, motor: MOTOR } as const;
/** The sprocket on each arm, under the lower run of its chain. */
export const ARM_SPROCKET = { ...SPROCKET, x: CHAIN_X, y: Y - 2 * SPROCKET.radius } as const;

export function drawRollerDrive(s: Sculpt): void {
  const front = PLATE.x + PLATE.thickness / 2;
  const right: Outline = [
    [0, Y - 0.0125],
    [OUTER_Z + 0.004, Y - 0.0125],
    [OUTER_Z + 0.0085, Y - 0.008],
    [OUTER_Z + 0.0085, Y + 0.008],
    [OUTER_Z + 0.004, Y + 0.0125],
    [0.05, Y + 0.0145],
    [0.034, Y + 0.027],
    [0.034, 0.1885],
    [0.031, 0.1915],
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
    s.within([GEAR.x, Y, out * INNER_Z], FACING_FRONT, () => {
      // Half a tooth further on one side, so that the teeth mesh.
      const turn = out === 1 ? 0 : Math.PI / TEETH;
      s.within([0, 0, 0], fromAxisAngle([0, 0, 1], turn), () => gear(s, TEETH, GEAR.width));
    });
    for (const z of [INNER_Z, OUTER_Z]) {
      const length = z === INNER_Z ? 0.024 : 0.013;
      shaft(s, length, [PLATE.x - 0.003 + length / 2, Y, out * z], 'x');
    }
    bolt(s, [front, 0.1815, out * 0.0255], 'x');
    s.finish(CHARCOAL).cylinder(0.0056, 0.004, [GEAR.x + 0.0062, Y, out * INNER_Z], 'x', 16);
  }
  // The motor stands upright on three spacers.
  s.within(MOTOR, FACING_FRONT, () => {
    s.within([0, 0, 0], fromAxisAngle([0, 0, 1], Math.PI), () => coreHexMotor(s));
  });
  const back = MOTOR[0] - 0.012;
  for (const [y, z] of [
    [Y + 0.026, -0.009],
    [Y + 0.026, 0.009],
    [Y + 0.052, 0],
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
