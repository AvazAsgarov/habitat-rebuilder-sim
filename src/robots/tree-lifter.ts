/** Tree Lifter: a lift that stays level and a tall claw. It stacks a whole tree and carries it. */
import type { Vec3 } from '../shared/math';
import { DRIVE_MOTOR } from '../spec/kit';
import { BLOCK } from '../spec/pieces';
import { degrees } from '../spec/units';
import { WHEELS } from './chassis';
import { clawPoses, CLOSED, fingerJoint, outOf, SIDES, vee, type Side } from './claw';
import { cover } from './covers';
import { LIFT, liftAngle, liftJoints, liftParts, liftPlate } from './lift';
import type { Collider, Part, RobotDefinition } from './types';

/** From the lift to the middle of the claw. The rail stays this far behind the cone's tip. */
const AHEAD = 0.035;
const CLAW_X = LIFT.mount[0] + AHEAD;
/** One pad for each block of a finished stack, seen from the lowest edge of the claw. */
const LOWER_PAD = { from: 0, to: 0.02 } as const;
const UPPER_PAD = { from: 0.0235, to: 0.0455 } as const;
/**
 * Starts just above two blocks. A cone's base is 7 mm smaller than a block all around. The cushion
 * does not press: it keeps the cone from sliding off its block.
 */
const CUSHION = { from: 0.053, to: 0.071, inward: 0.0065 } as const;
/** Upper end of the fingers above the lower edge of the pads: a whole tree fits in between. */
const FINGER = 0.18;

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
  summary: 'A lift with a tall claw that grips a whole tree.',
  catch:
    'It stacks the tree in the nursery. Nobody has said yet that this is allowed: ask before you build it.',
  stacksInNursery: true,
  motors: 3,
  servos: 2,
  capacity: 3,
  parts: [
    ...liftParts,
    {
      id: 'claw',
      role: 'mechanism',
      mass: 0.35,
      at: LIFT.mount,
      colliders: [
        liftPlate,
        // The rail that the fingers slide on.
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
    // Limited on purpose, so that the claw does not dent the foam: 3 N on each side.
    ...FINGERS.map(({ id, side }) => fingerJoint(id, side, LIFT.mount, 1.5)),
  ],
  gripper: {
    joints: FINGERS.map(({ id }) => id),
    closed: CLOSED,
    part: 'claw',
    toolPoint: [AHEAD, -LIFT.drop, 0],
  },
  // It builds its trees on the mat and from the top down, so it sets a cone on one block, not on two.
  // `place-2` is made for the container floor, which is 3 mm higher.
  poses: clawPoses(
    { lift: degrees(50) },
    (padHeight) => ({ lift: liftAngle(padHeight) }),
    BLOCK.height,
  ),
  keys: {
    ready: {
      'pickup-block': 'Down to grip a block or a whole stack',
      'pickup-cone': 'Down to grip a cone',
      carry: 'Up to carry',
      'place-1': 'Set the tree into the container',
      'place-2': 'Set what you hold on one block',
      'place-cone': 'Set a cone on one block',
    },
    grip: { text: 'Grip or let go', brief: 'Grip' },
    hand: [{ joints: ['lift'], text: 'Lift up, lift down', brief: 'Lift up / down' }],
  },
  recipe: [
    { over: 'cone', press: ['pickup-cone', 'grip', 'carry'], text: 'Take a cone' },
    {
      over: 'block',
      press: ['place-cone', 'grip', 'pickup-block', 'grip', 'carry'],
      text: 'Set it on a block, then take both',
    },
    {
      over: 'block',
      press: ['place-2', 'grip', 'pickup-block', 'grip', 'carry'],
      text: 'Set both on a block, then take all three',
    },
    {
      over: 'container',
      press: ['place-1', 'grip', 'carry'],
      text: 'Set the tree in a container',
      slowOverBumper: true,
    },
  ],
};
