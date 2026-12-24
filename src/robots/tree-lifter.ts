/** Tree Lifter: a lift that stays level and a tall claw. It stacks a whole tree and carries it. */
import { fromAxisAngle, type Vec3 } from '../shared/math';
import { CONTAINER } from '../spec/field';
import { DRIVE_MOTOR } from '../spec/kit';
import { BLOCK } from '../spec/pieces';
import { degrees } from '../spec/units';
import { frame, WHEELS } from './chassis';
import { cover } from './covers';
import { LIFT, liftAngle, liftCovers, liftJoints, liftParts } from './lift';
import type { Collider, Joint, Part, Pose, RobotDefinition } from './types';

/** From the lift to the middle of the claw. The rail stays this far behind the cone's tip. */
const AHEAD = 0.035;
const CLAW_X = LIFT.mount[0] + AHEAD;
/** One pad for each block of a finished stack, seen from the lowest edge of the claw. */
const LOWER_PAD = { from: 0, to: 0.02 } as const;
const UPPER_PAD = { from: 0.0235, to: 0.0455 } as const;
const PAD_ANGLE = degrees(15);
/**
 * Starts just above two blocks. A cone's base is 7 mm smaller than a block all around. The cushion
 * does not press: it keeps the cone from sliding off its block.
 */
const CUSHION = { from: 0.053, to: 0.071, inward: 0.0065 } as const;
/** Upper end of the fingers above the lower edge of the pads: a whole tree fits in between. */
const FINGER = 0.18;

/** How far the pads sit above the lower edge of the piece they hold. */
const GRIP_BLOCK_AT = 0.004;
const GRIP_CONE_AT = 0.04;
/** Pieces are let go this far above their support. */
const RELEASE_GAP = 0.002;

const pose = (padHeight: number, open: number): Pose => ({
  joints: { lift: liftAngle(padHeight) },
  open,
});

const OPEN_WIDE = 0.056;
const OPEN_IN_CONTAINER = 0.046;

const SIDES = ['left', 'right'] as const;
type Side = (typeof SIDES)[number];
const outOf = (side: Side): 1 | -1 => (side === 'left' ? -1 : 1);

/** Two soft strips in a shallow V, so that round pieces stay in the middle. */
const vee = (
  side: Side,
  { from, to }: { readonly from: number; readonly to: number },
  inward = 0,
): Collider[] =>
  [1, -1].map((end) => ({
    shape: { type: 'box', size: [0.0207, to - from, 0.005] },
    at: [end * 0.0106, (from + to) / 2, outOf(side) * (-0.0003 - inward)],
    rotation: fromAxisAngle([0, 1, 0], end * outOf(side) * PAD_ANGLE),
    material: 'pad',
  }));

const strip = (size: Vec3, at: Vec3): Collider => ({
  shape: { type: 'box', size },
  at,
  material: 'aluminium',
});

/** The finger that holds the upper block of a stack, with a cushion above for the cone. */
const upperFinger = (side: Side): Collider[] => [
  ...vee(side, UPPER_PAD),
  ...vee(side, CUSHION, CUSHION.inward),
  strip(
    [0.02, FINGER - UPPER_PAD.to, 0.005],
    [0.0105, (FINGER + UPPER_PAD.to) / 2, outOf(side) * 0.0025],
  ),
  strip([0.05, 0.02, 0.005], [-0.015, FINGER + 0.01, outOf(side) * 0.0025]),
];

/** The finger that holds the lower block. It runs up behind the other one, a little further out. */
const lowerFinger = (side: Side): Collider[] => [
  ...vee(side, LOWER_PAD),
  strip([0.02, LOWER_PAD.to, 0.006], [-0.0105, LOWER_PAD.to / 2, outOf(side) * 0.005]),
  strip([0.02, FINGER, 0.005], [-0.0105, FINGER / 2, outOf(side) * 0.0085]),
];

/**
 * Two fingers on each side of the claw. The servo of that side pulls both through a balance bar, so
 * each block of a stack gets its share of the squeeze, also when the two do not stand exactly on top
 * of each other. With one stiff finger for both, a block 3 mm further back was left behind.
 */
const FINGERS = SIDES.flatMap((side) => [
  {
    id: `jaw-${side}`,
    side,
    colliders: upperFinger(side),
    // The plate that carries the pads, the toothed rack, and the balance bar.
    covers: [
      cover([0, 0.024, outOf(side) * 0.002], [0.021, 0.202, outOf(side) * 0.0085]),
      cover([-0.026, 0.183, outOf(side) * -0.012], [0.003, 0.213, outOf(side) * 0.041]),
      cover([-0.016, 0.16, outOf(side) * 0.005], [0.016, 0.185, outOf(side) * 0.023]),
    ],
  },
  {
    id: `jaw-low-${side}`,
    side,
    colliders: lowerFinger(side),
    // The slider on the rail.
    covers: [cover([-0.026, 0.183, outOf(side) * 0.0075], [0.001, 0.206, outOf(side) * 0.019])],
  },
]);

export const treeLifter: RobotDefinition = {
  id: 'tree-lifter',
  name: 'Tree Lifter',
  summary:
    'A lift that stays level and a tall claw. It stacks a whole tree in the nursery and carries it in one trip.',
  strengths: ['A whole tree in one trip', 'No more motors and servos than Class Bot Plus'],
  weaknesses: ['More moving parts than Class Bot Plus', 'Order matters: the cone goes in first'],
  motors: 3,
  servos: 2,
  capacity: 3,
  parts: [
    frame({
      towerX: LIFT.pivot[0],
      towerTop: LIFT.towerTop,
      mass: 4.95,
      covers: liftCovers,
    }),
    ...liftParts,
    {
      id: 'claw',
      role: 'mechanism',
      mass: 0.35,
      at: LIFT.mount,
      colliders: [
        // Plate that joins both bars, and the rail that the fingers slide on.
        {
          shape: { type: 'box', size: [0.006, LIFT.gap + 0.02, 0.06] },
          at: [0.003, LIFT.gap / 2, 0],
          material: 'aluminium',
        },
        {
          shape: { type: 'box', size: [0.015, 0.02, 0.14] },
          at: [0.0075, 0, 0],
          material: 'aluminium',
        },
      ],
      // The ends of the rail, and a servo with its gear on each side.
      covers: [
        cover([0.008, -0.009, -0.078], [0.025, 0.009, 0.078]),
        ...SIDES.map((side) =>
          cover([-0.018, 0.009, outOf(side) * 0.015], [0.03, 0.041, outOf(side) * 0.084]),
        ),
      ],
    },
    ...FINGERS.map(({ id, colliders, covers }): Part => ({
      id,
      role: 'mechanism',
      mass: 0.04,
      at: [CLAW_X, LIFT.mount[1] - LIFT.drop, 0],
      colliders,
      covers,
    })),
  ],
  wheels: WHEELS,
  driveMotor: DRIVE_MOTOR,
  joints: [
    ...liftJoints('claw'),
    ...FINGERS.map(({ id, side }): Joint => ({
      id,
      type: 'slider',
      parent: 'claw',
      child: id,
      anchor: LIFT.mount,
      axis: [0, 0, outOf(side)],
      min: 0.012,
      max: 0.058,
      // Limited on purpose, so that the claw does not dent the foam: 3 N on each side.
      drive: { type: 'servo', strength: 1.5 },
      speed: 0.17,
    })),
  ],
  gripper: {
    joints: FINGERS.map(({ id }) => id),
    closed: 0.014,
    part: 'claw',
    toolPoint: [AHEAD, -LIFT.drop, 0],
  },
  poses: {
    // Everything inside the 20-inch cube.
    start: { joints: { lift: degrees(50) }, open: OPEN_IN_CONTAINER },
    'pickup-block': pose(GRIP_BLOCK_AT, OPEN_WIDE),
    'pickup-cone': pose(GRIP_CONE_AT, OPEN_WIDE),
    // High enough to swing a cone over the container's rim.
    carry: pose(0.195, OPEN_WIDE),
    'place-1': pose(CONTAINER.floor + GRIP_BLOCK_AT + RELEASE_GAP, OPEN_IN_CONTAINER),
    // Made for the container floor, which is 3 mm higher than the mat.
    'place-2': pose(
      CONTAINER.floor + BLOCK.height + GRIP_BLOCK_AT + RELEASE_GAP,
      OPEN_IN_CONTAINER,
    ),
    // On one block, not on two: this robot builds its trees from the top down.
    'place-cone': pose(BLOCK.height + GRIP_CONE_AT + RELEASE_GAP, OPEN_IN_CONTAINER),
  },
  keys: {
    ready: {
      'pickup-block': { text: 'Down to grip a block or a whole stack', brief: 'Grip lowest block' },
      'pickup-cone': { text: 'Down to grip a cone', brief: 'Grip cone' },
      carry: { text: 'Up to carry', brief: 'Carry' },
      'place-1': { text: 'Set the tree into the container', brief: 'Into container' },
      'place-2': { text: 'Set what you hold on one block', brief: 'Block on block' },
      'place-cone': { text: 'Set a cone on one block', brief: 'Cone on block' },
    },
    grip: { text: 'Grip or let go', brief: 'Grip / let go' },
    hand: [{ joints: ['lift'], text: 'Lift up, lift down', brief: 'Lift up / down' }],
  },
  recipe: [
    { over: 'cone', press: ['pickup-cone', 'grip', 'carry'], text: 'Take a cone' },
    {
      over: 'block',
      press: ['place-cone', 'grip', 'pickup-block', 'grip', 'carry'],
      text: 'Set it on a block, then slide down and take both',
    },
    {
      over: 'block',
      press: ['place-2', 'grip', 'pickup-block', 'grip', 'carry'],
      text: 'Set both on a second block and take the whole tree',
    },
    { over: 'container', press: ['place-1', 'grip', 'carry'], text: 'Set the tree down' },
  ],
};
