/** Class Bot Plus: one arm, a wrist that keeps the claw level, a two-finger claw. */
import { fromAxisAngle, type Vec3 } from '../shared/math';
import { ARM_MOTOR, DRIVE_MOTOR, SERVO } from '../spec/kit';
import { BLOCK } from '../spec/pieces';
import { CONTAINER } from '../spec/field';
import { degrees } from '../spec/units';
import { frame, WHEELS } from './chassis';
import { cover, largeGear } from './covers';
import type { Collider, Part, Pose, RobotDefinition } from './types';

const PIVOT: Vec3 = [0.02, 0.27, 0];
const ARM_LENGTH = 0.3;
const WRIST: Vec3 = [PIVOT[0] + ARM_LENGTH, PIVOT[1], 0];
/** From the wrist down to the lower edge of the pads. */
const CLAW_DROP = 0.165;
const PAD_HEIGHT = 0.03;
const PAD_ANGLE = degrees(15);

/** Arm angle that puts the lower edge of the pads at a height above the mat. */
const armAngleFor = (padHeight: number): number =>
  Math.asin((padHeight + CLAW_DROP - PIVOT[1]) / ARM_LENGTH);

/** How far the pads sit above the lower edge of the piece they hold. */
const GRIP_BLOCK_AT = 0.004;
const GRIP_CONE_AT = 0.04;
/** Pieces are let go this far above their support. */
const RELEASE_GAP = 0.002;

const pose = (padHeight: number, open: number): Pose => ({
  joints: { arm: armAngleFor(padHeight), wrist: 0 },
  open,
});

const OPEN_WIDE = 0.056;
const OPEN_IN_CONTAINER = 0.046;

/** One jaw: a finger with two pads in a shallow V, so that round pieces centre themselves. */
function jaw(side: 'left' | 'right'): Part {
  const out = side === 'left' ? -1 : 1;
  /** The small gear turns between both racks, one behind it and one in front. */
  const rack = side === 'left' ? 0.0275 : 0.049;
  const pad = (end: 1 | -1): Collider => ({
    shape: { type: 'box', size: [0.0207, PAD_HEIGHT, 0.005] },
    at: [end * 0.0106, PAD_HEIGHT / 2, out * -0.0003],
    rotation: fromAxisAngle([0, 1, 0], end * out * PAD_ANGLE),
    material: 'pad',
  });
  return {
    id: `jaw-${side}`,
    role: 'mechanism',
    mass: 0.06,
    at: [WRIST[0], WRIST[1] - CLAW_DROP, 0],
    colliders: [
      pad(1),
      pad(-1),
      {
        shape: { type: 'box', size: [0.02, 0.12, 0.005] },
        at: [0, PAD_HEIGHT + 0.06, out * 0.0025],
        material: 'aluminium',
      },
    ],
    // The foot that holds the pads, the slider on the rail, and the toothed rack with its holder.
    covers: [
      cover([-0.015, 0.028, out * 0.002], [0.015, 0.04, out * 0.0085]),
      cover([-0.0095, 0.1225, out * -0.0105], [0.026, 0.1525, out * 0.0035]),
      cover([0.0255, 0.1445, out * -0.009], [rack + 0.0055, 0.153, out * 0.0035]),
      cover([rack, 0.1445, out * -0.063], [rack + 0.0055, 0.153, out * 0.0035]),
    ],
  };
}

export const classBotPlus: RobotDefinition = {
  id: 'class-bot-plus',
  name: 'Class Bot Plus',
  summary: 'One arm, and a claw that stays level.',
  motors: 3,
  servos: 2,
  capacity: 1,
  parts: [
    frame({
      towerX: PIVOT[0],
      towerTop: PIVOT[1] + 0.0185,
      mass: 4.75,
      // Bearings on both sides of the tower, for the arm and for the shaft that drives it, and wires.
      covers: [
        cover([0.008, 0.252, -0.06], [0.032, 0.288, 0.06]),
        cover([0.008, 0.196, -0.06], [0.032, 0.217, 0.06]),
        cover([-0.015, 0.106, -0.065], [0.006, 0.129, -0.047]),
      ],
    }),
    {
      id: 'arm',
      role: 'mechanism',
      mass: 0.3,
      at: PIVOT,
      colliders: [
        {
          shape: { type: 'box', size: [ARM_LENGTH, 0.03, 0.03] },
          at: [ARM_LENGTH / 2, 0, 0],
          material: 'aluminium',
        },
      ],
      // The gear that lifts the arm.
      covers: [largeGear(0.0215)],
    },
    {
      id: 'claw',
      role: 'mechanism',
      mass: 0.35,
      at: WRIST,
      colliders: [
        {
          shape: { type: 'box', size: [0.05, 0.03, 0.13] },
          at: [0, -0.005, 0],
          material: 'aluminium',
        },
      ],
      // The servo that moves the fingers with its gear, and the holder of the servo at the wrist.
      covers: [
        cover([0.03, -0.017, -0.023], [0.053, 0.0235, 0.037]),
        cover([-0.0375, -0.012, -0.0385], [0.0175, 0.0125, -0.0245]),
      ],
    },
    jaw('left'),
    jaw('right'),
  ],
  wheels: WHEELS,
  driveMotor: DRIVE_MOTOR,
  joints: [
    {
      id: 'arm',
      type: 'hinge',
      parent: 'frame',
      child: 'arm',
      anchor: PIVOT,
      axis: [0, 0, 1],
      min: degrees(-25),
      max: degrees(60),
      // The program lets the arm sink by its own weight, so that it does not lift the robot when
      // the claw comes down on a piece.
      drive: { type: 'motor', motor: ARM_MOTOR, push: 0.3 },
      speed: degrees(100),
    },
    {
      id: 'wrist',
      type: 'hinge',
      parent: 'arm',
      child: 'claw',
      anchor: WRIST,
      axis: [0, 0, 1],
      min: degrees(-90),
      max: degrees(90),
      drive: { type: 'servo', strength: SERVO.stallTorque },
      speed: SERVO.speed,
      follows: { joint: 'arm', ratio: -1 },
    },
    ...(['left', 'right'] as const).map((side) => ({
      id: `jaw-${side}`,
      type: 'slider' as const,
      parent: 'claw',
      child: `jaw-${side}`,
      anchor: [WRIST[0], WRIST[1] - 0.02, 0] as Vec3,
      axis: [0, 0, side === 'left' ? -1 : 1] as Vec3,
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
    toolPoint: [0, -CLAW_DROP, 0],
  },
  poses: {
    // Everything inside the 20-inch cube.
    start: { joints: { arm: degrees(41), wrist: 0 }, open: OPEN_IN_CONTAINER },
    'pickup-block': pose(GRIP_BLOCK_AT, OPEN_WIDE),
    'pickup-cone': pose(GRIP_CONE_AT, OPEN_WIDE),
    // High enough to swing a cone over the container's rim.
    carry: pose(0.195, OPEN_WIDE),
    'place-1': pose(CONTAINER.floor + GRIP_BLOCK_AT + RELEASE_GAP, OPEN_IN_CONTAINER),
    'place-2': pose(
      CONTAINER.floor + BLOCK.height + GRIP_BLOCK_AT + RELEASE_GAP,
      OPEN_IN_CONTAINER,
    ),
    'place-cone': pose(
      CONTAINER.floor + 2 * BLOCK.height + GRIP_CONE_AT + RELEASE_GAP,
      OPEN_IN_CONTAINER,
    ),
  },
  keys: {
    ready: {
      'pickup-block': { text: 'Down to pick up a block', brief: 'Pick up block' },
      'pickup-cone': { text: 'Down to pick up a cone', brief: 'Pick up cone' },
      carry: { text: 'Up to carry', brief: 'Carry' },
      'place-1': { text: 'Place the first block', brief: 'First block' },
      'place-2': { text: 'Place the second block', brief: 'Second block' },
      'place-cone': { text: 'Place the cone', brief: 'Place cone' },
    },
    grip: { text: 'Grip or let go', brief: 'Grip / let go' },
    hand: [
      { joints: ['arm'], text: 'Arm up, arm down', brief: 'Arm up / down' },
      {
        joints: ['wrist'],
        text: 'Wrist up, wrist down',
        brief: 'Wrist up / down',
      },
    ],
  },
  recipe: [
    { over: 'block', press: ['pickup-block', 'grip', 'carry'], text: 'Take a block' },
    { over: 'container', press: ['place-1', 'grip', 'carry'], text: 'Set it on the floor' },
    { over: 'block', press: ['pickup-block', 'grip', 'carry'], text: 'Take a second block' },
    { over: 'container', press: ['place-2', 'grip', 'carry'], text: 'Set it on the first block' },
    { over: 'cone', press: ['pickup-cone', 'grip', 'carry'], text: 'Take a cone' },
    { over: 'container', press: ['place-cone', 'grip', 'carry'], text: 'Set it on top' },
  ],
};
