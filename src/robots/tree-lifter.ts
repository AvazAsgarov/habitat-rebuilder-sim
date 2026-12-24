/** Tree Lifter: a lift that stays level and a tall claw. It stacks a whole tree and carries it. */
import { fromAxisAngle } from '../shared/math';
import { CONTAINER } from '../spec/field';
import { DRIVE_MOTOR } from '../spec/kit';
import { BLOCK } from '../spec/pieces';
import { degrees } from '../spec/units';
import { frame, WHEELS } from './chassis';
import { LIFT, liftAngle, liftJoints, liftParts } from './lift';
import type { Collider, Part, Pose, RobotDefinition } from './types';

/** From the lift to the middle of the claw. The rail stays this far behind the cone's tip. */
const AHEAD = 0.035;
const CLAW_X = LIFT.mount[0] + AHEAD;
/** Two blocks high: the pads then hold a finished stack at both blocks. */
const PAD_HEIGHT = 0.048;
const PAD_ANGLE = degrees(15);
/** Starts just above two blocks. A cone's base is 7 mm smaller than a block all around. */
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

/**
 * One jaw: tall soft pads in a shallow V, and a finger that leads up and back to the rail. Above
 * the pads sits a thicker cushion. It does not press: it keeps the cone from sliding off its block.
 */
function jaw(side: 'left' | 'right'): Part {
  const out = side === 'left' ? -1 : 1;
  const vee = (from: number, to: number, inward: number): Collider[] =>
    [1, -1].map((end) => ({
      shape: { type: 'box', size: [0.0207, to - from, 0.005] },
      at: [end * 0.0106, (from + to) / 2, out * (-0.0003 - inward)],
      rotation: fromAxisAngle([0, 1, 0], end * out * PAD_ANGLE),
      material: 'pad',
    }));
  return {
    id: `jaw-${side}`,
    role: 'mechanism',
    mass: 0.08,
    at: [CLAW_X, LIFT.mount[1] - LIFT.drop, 0],
    colliders: [
      ...vee(0, PAD_HEIGHT, 0),
      ...vee(CUSHION.from, CUSHION.to, CUSHION.inward),
      {
        shape: { type: 'box', size: [0.02, FINGER - PAD_HEIGHT, 0.005] },
        at: [0, (FINGER + PAD_HEIGHT) / 2, out * 0.0025],
        material: 'aluminium',
      },
      {
        shape: { type: 'box', size: [0.05, 0.02, 0.005] },
        at: [-0.015, FINGER + 0.01, out * 0.0025],
        material: 'aluminium',
      },
    ],
  };
}

export const treeLifter: RobotDefinition = {
  id: 'tree-lifter',
  name: 'Tree Lifter',
  summary:
    'A lift that stays level and a tall claw. It stacks a whole tree in the nursery and carries it in one trip.',
  strengths: ['A whole tree in one trip', 'Only one placement in the container'],
  weaknesses: ['Stacking needs exact driving', 'A tall load can fall on the way'],
  motors: 3,
  servos: 2,
  capacity: 3,
  parts: [
    frame({ towerX: LIFT.pivot[0], towerTop: LIFT.towerTop, mass: 4.95 }),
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
    },
    jaw('left'),
    jaw('right'),
  ],
  wheels: WHEELS,
  driveMotor: DRIVE_MOTOR,
  joints: [
    ...liftJoints('claw'),
    ...(['left', 'right'] as const).map((side) => ({
      id: `jaw-${side}`,
      type: 'slider' as const,
      parent: 'claw',
      child: `jaw-${side}`,
      anchor: LIFT.mount,
      axis: [0, 0, side === 'left' ? -1 : 1] as const,
      min: 0.012,
      max: 0.058,
      // Limited on purpose, so that the claw does not dent the foam.
      drive: { type: 'servo' as const, strength: 3 },
      speed: 0.17,
    })),
  ],
  gripper: {
    joints: ['jaw-left', 'jaw-right'],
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
