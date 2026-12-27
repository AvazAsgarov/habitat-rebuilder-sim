/**
 * The lift of Tree Lifter and Roller Tube: a parallel four-bar. Two bars of the same length turn
 * side by side, so whatever hangs on their front ends stays level without a motor of its own.
 *
 * The bars are level where pieces are stacked. There the hand moves almost straight up and down:
 * over the height of two blocks it shifts forward and back by less than 2 mm.
 */
import type { Vec3 } from '../shared/math';
import { LIFT_MOTOR } from '../spec/kit';
import { degrees } from '../spec/units';
import { frame } from './chassis';
import { cover, largeGear } from './covers';
import type { Collider, Joint, Part } from './types';

const LENGTH = 0.27;
/** Between the lower and the upper bar. */
const GAP = 0.045;
/** From the lower bar's front end down to the lowest point of the hand. */
const DROP = 0.195;
/** Height of the hand above the floor when the bars are level. */
const LEVEL = 0.036;
const PIVOT: Vec3 = [0.005, LEVEL + DROP, 0];

export const LIFT = {
  pivot: PIVOT,
  length: LENGTH,
  gap: GAP,
  drop: DROP,
  /** Where the hand is mounted: the front end of the lower bar. */
  mount: [PIVOT[0] + LENGTH, PIVOT[1], 0] as Vec3,
  towerTop: PIVOT[1] + GAP + 0.013,
} as const;

/** Lift angle that puts the lowest point of the hand at a height above the floor. */
export const liftAngle = (height: number): number => Math.asin((height - LEVEL) / LENGTH);

/** On the tower: the motor with its small gear, and the plate that carries both shafts. */
const towerCovers: readonly Collider[] = [
  cover([-0.064, 0.162, -0.076], [-0.021, 0.221, 0.073]),
  cover([-0.024, 0.2, -0.057], [0.018, 0.293, 0.057]),
];

const bar = (id: string, y: number, covers: readonly Collider[] = []): Part => ({
  id,
  role: 'mechanism',
  mass: 0.12,
  at: [PIVOT[0], PIVOT[1] + y, 0],
  colliders: [
    {
      shape: { type: 'box', size: [LENGTH, 0.015, 0.075] },
      at: [LENGTH / 2, 0, 0],
      material: 'aluminium',
    },
  ],
  covers,
});

/** The frame with its tower, and both bars. */
export const liftParts: readonly Part[] = [
  frame({ towerX: PIVOT[0], towerTop: LIFT.towerTop, mass: 4.95, covers: towerCovers }),
  bar('lift-lower', 0, [largeGear(0.063)]),
  bar('lift-upper', GAP),
];

/** The plate that joins the front ends of both bars, seen from the mount. It belongs to the hand. */
export const liftPlate: Collider = {
  shape: { type: 'box', size: [0.006, GAP + 0.02, 0.06] },
  at: [0.003, GAP / 2, 0],
  material: 'aluminium',
};

/** `hand` is the part on the front end of the bars. */
export const liftJoints = (hand: string): readonly Joint[] => {
  const turning = {
    type: 'hinge',
    axis: [0, 0, 1],
    min: degrees(-20),
    max: degrees(60),
  } as const;
  // An estimate: 100 N at the lowest point of the hand turn it by 6 degrees.
  const link = { type: 'link', stiffness: 200 } as const;
  return [
    {
      ...turning,
      id: 'lift',
      parent: 'frame',
      child: 'lift-lower',
      anchor: PIVOT,
      speed: degrees(100),
      // The program lets the lift sink by its own weight. With its full strength it would push the
      // robot off its front wheels as soon as the hand comes down on a piece.
      drive: { type: 'motor', motor: LIFT_MOTOR, push: 0.3 },
    },
    {
      ...turning,
      id: 'upper-bar',
      parent: 'frame',
      child: 'lift-upper',
      anchor: [PIVOT[0], PIVOT[1] + GAP, 0],
      drive: link,
      follows: { joint: 'lift', ratio: 1 },
    },
    {
      ...turning,
      id: 'level',
      parent: 'lift-lower',
      child: hand,
      anchor: LIFT.mount,
      min: degrees(-62),
      max: degrees(20),
      drive: link,
      follows: { joint: 'lift', ratio: -1 },
    },
  ];
};
