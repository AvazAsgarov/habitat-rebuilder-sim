/** Every take of the films: which match, which moment, which camera. */
import type { Vec3 } from '../../../src/shared/math';
import { track } from './camera';
import type { Take } from './stage';

const CONE: Vec3 = [-0.52, 0.08, 0.88];

export const SCENES: Readonly<Record<string, Take>> = {
  /** The tube comes down over the first cone, pulls it in and lifts it. */
  cone: {
    game: { robot: 'roller-tube', seed: 5 },
    from: 1.6,
    seconds: 5,
    exposures: 24,
    camera: track([
      [0, { eye: [-0.03, 0.075, 1.25], at: [-0.55, 0.1, 0.86], fov: 30, focus: CONE, lens: 0.004 }],
      [
        2.2,
        { eye: [-0.07, 0.08, 1.24], at: [-0.54, 0.11, 0.86], fov: 30, focus: CONE, lens: 0.004 },
      ],
      [
        3.1,
        { eye: [-0.1, 0.1, 1.22], at: [-0.55, 0.16, 0.85], fov: 30, focus: CONE, lens: 0.0035 },
      ],
      [3.9, { eye: [-0.13, 0.15, 1.2], at: [-0.58, 0.28, 0.83], fov: 29, lens: 0.003 }],
      [5, { eye: [-0.18, 0.2, 1.16], at: [-0.63, 0.29, 0.79], fov: 28, lens: 0.003 }],
    ]),
  },
};
