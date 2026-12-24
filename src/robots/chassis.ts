/** The chassis that all robots share: a frame above the axles that passes the bumper, on 4 wheels. */
import { WHEEL } from '../spec/kit';
import type { Part, Wheel } from './types';

const UNDERSIDE = 0.0535;
const RAIL = 0.045;
const DECK = UNDERSIDE + RAIL;
const WHEELBASE = 0.273;
const TRACK = 0.37;

/** Frame, electronics, and a tower that carries the mechanism. */
export const frame = (options: {
  /** Middle of the tower, seen from the side. */
  readonly towerX: number;
  /** Height of its upper end above the floor. */
  readonly towerTop: number;
  readonly mass: number;
}): Part => {
  const tower = options.towerTop - DECK;
  return {
    id: 'frame',
    role: 'drivetrain',
    mass: options.mass,
    at: [0, 0, 0],
    centerOfMass: [-0.02, 0.105, 0],
    colliders: [
      {
        shape: { type: 'box', size: [0.38, RAIL, 0.3] },
        at: [0, UNDERSIDE + RAIL / 2, 0],
        material: 'aluminium',
      },
      // Control Hub and battery on the deck behind the tower.
      {
        shape: { type: 'box', size: [0.16, 0.06, 0.2] },
        at: [-0.1, DECK + 0.03, 0],
        material: 'plastic',
      },
      {
        shape: { type: 'box', size: [0.05, tower, 0.1] },
        at: [options.towerX, DECK + tower / 2, 0],
        material: 'aluminium',
      },
    ],
  };
};

/**
 * Grip wheels in front, omni wheels behind: the robot then turns about its front axle, close to the
 * claw, and small corrections move the claw only a little. Four grip wheels would drag each other
 * sideways: short key taps would do nothing and longer ones turn too far.
 */
const wheel = (end: 'front' | 'rear', side: 'left' | 'right'): Wheel => ({
  id: `wheel-${end}-${side}`,
  type: end === 'front' ? 'grip' : 'omni',
  side,
  at: [
    ((end === 'front' ? 1 : -1) * WHEELBASE) / 2,
    WHEEL.radius,
    ((side === 'left' ? -1 : 1) * TRACK) / 2,
  ],
  radius: WHEEL.radius,
  ...WHEEL[end === 'front' ? 'grip' : 'omni'],
});

export const WHEELS: readonly Wheel[] = [
  wheel('front', 'left'),
  wheel('front', 'right'),
  wheel('rear', 'left'),
  wheel('rear', 'right'),
];
