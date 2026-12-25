/** The chassis that all robots share: a frame above the axles that passes the bumper, on 4 wheels. */
import { fromAxisAngle, type Vec3 } from '../shared/math';
import { EXTRUSION, WHEEL } from '../spec/kit';
import type { Collider, Part, Wheel } from './types';

const UNDERSIDE = 0.0535;
/** From the underside of the bars to the electronics. */
const HEIGHT = 0.045;
const DECK = UNDERSIDE + HEIGHT;
const WHEELBASE = 0.273;
const TRACK = 0.37;
const LENGTH = 0.38;
const WIDTH = 0.3;

/** Chains run from each axle up to a motor, in the gap between the frame and the wheels. */
const MOTOR = { x: 0.062, y: DECK - HEIGHT / 2 + 0.001 } as const;
/** The motors lie across the robot, between the bars. */
const DRIVE = { size: 0.038, outside: 0.134, inside: 0.031 } as const;
const CHAIN = { radius: 0.0145, outside: 0.1665 } as const;
/** Bearings hang under the frame and carry the axles. */
const BEARING = { length: 0.027, bottom: 0.031, inside: 0.104 } as const;

const SIDES = [-1, 1] as const;

const chainCover = (side: 1 | -1, axleX: number): Collider => {
  const [along, up] = [MOTOR.x - axleX, MOTOR.y - WHEEL.radius];
  return {
    shape: {
      type: 'box',
      size: [Math.hypot(along, up) + 2 * CHAIN.radius, 2 * CHAIN.radius, CHAIN.outside - WIDTH / 2],
    },
    at: [
      (MOTOR.x + axleX) / 2,
      (MOTOR.y + WHEEL.radius) / 2,
      (side * (CHAIN.outside + WIDTH / 2)) / 2,
    ],
    rotation: fromAxisAngle([0, 0, 1], Math.atan(up / along)),
    material: 'chain',
  };
};

/** Bearing, axle and spacer, from below the frame to the wheel. */
const axleCover = (side: 1 | -1, axleX: number): Collider => {
  const outside = (TRACK - (axleX > 0 ? WHEEL.grip : WHEEL.omni).width) / 2;
  return {
    shape: {
      type: 'box',
      size: [BEARING.length, UNDERSIDE - BEARING.bottom, outside - BEARING.inside],
    },
    at: [axleX, (UNDERSIDE + BEARING.bottom) / 2, (side * (outside + BEARING.inside)) / 2],
    material: 'chain',
  };
};

const motorCover = (side: 1 | -1): Collider => ({
  shape: { type: 'box', size: [DRIVE.size, DRIVE.size, DRIVE.outside - DRIVE.inside] },
  at: [MOTOR.x, MOTOR.y, (side * (DRIVE.outside + DRIVE.inside)) / 2],
  material: 'aluminium',
});

/** The plates that hold the tower on its bar. */
const footCover = (side: 1 | -1, towerX: number): Collider => ({
  shape: { type: 'box', size: [0.024, EXTRUSION - 0.002, 0.006] },
  at: [towerX, UNDERSIDE + EXTRUSION / 2 + 0.001, side * 0.0525],
  material: 'aluminium',
});

const bar = (size: Vec3, x: number, z: number): Collider => ({
  shape: { type: 'box', size },
  at: [x, UNDERSIDE + EXTRUSION / 2, z],
  material: 'aluminium',
});

/** Two bars along the robot and five across, one of them under the tower. A cone fits in between. */
const bars = (towerX: number): Collider[] => {
  const end = (LENGTH - EXTRUSION) / 2;
  return [
    ...SIDES.map((side) =>
      bar([LENGTH, EXTRUSION, EXTRUSION], 0, (side * (WIDTH - EXTRUSION)) / 2),
    ),
    ...[-end, -0.095, towerX - 0.0145, 0.1, end].map((x) =>
      bar([EXTRUSION, EXTRUSION, WIDTH - 2 * EXTRUSION], x, 0),
    ),
  ];
};

/** Frame, electronics, and a tower that carries the mechanism. */
export const frame = (options: {
  /** Middle of the tower, seen from the side. */
  readonly towerX: number;
  /** Height of its upper end above the floor. */
  readonly towerTop: number;
  readonly mass: number;
  /** What the mechanism has on the tower. */
  readonly covers: readonly Collider[];
}): Part => {
  const tower = options.towerTop - DECK;
  return {
    id: 'frame',
    role: 'drivetrain',
    mass: options.mass,
    at: [0, 0, 0],
    centerOfMass: [-0.02, 0.105, 0],
    colliders: [
      // Nothing gets into the room between the bars and the electronics.
      {
        shape: { type: 'box', size: [LENGTH, HEIGHT - EXTRUSION, WIDTH] },
        at: [0, (UNDERSIDE + EXTRUSION + DECK) / 2, 0],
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
      ...bars(options.towerX),
    ],
    covers: [
      ...SIDES.flatMap((side) => [motorCover(side), footCover(side, options.towerX)]),
      ...SIDES.flatMap((side) =>
        [WHEELBASE / 2, -WHEELBASE / 2].flatMap((axleX) => [
          chainCover(side, axleX),
          axleCover(side, axleX),
        ]),
      ),
      ...options.covers,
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
