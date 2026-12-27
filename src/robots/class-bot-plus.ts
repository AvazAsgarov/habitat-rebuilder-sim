/** Class Bot Plus: one arm, a wrist that keeps the claw level, a two-finger claw. */
import type { Vec3 } from '../shared/math';
import { ARM_MOTOR, DRIVE_MOTOR, SERVO } from '../spec/kit';
import { BLOCK } from '../spec/pieces';
import { CONTAINER } from '../spec/field';
import { degrees } from '../spec/units';
import { frame, WHEELS } from './chassis';
import { clawPoses, CLOSED, fingerJoint, outOf, SIDES, vee, type Side } from './claw';
import { cover, largeGear } from './covers';
import type { Part, RobotDefinition } from './types';

const PIVOT: Vec3 = [0.02, 0.27, 0];
const ARM_LENGTH = 0.3;
const WRIST: Vec3 = [PIVOT[0] + ARM_LENGTH, PIVOT[1], 0];
/** From the wrist down to the lower edge of the pads. */
const CLAW_DROP = 0.165;
const PAD_HEIGHT = 0.03;

/** Arm angle that puts the lower edge of the pads at a height above the mat. */
const armAngleFor = (padHeight: number): number =>
  Math.asin((padHeight + CLAW_DROP - PIVOT[1]) / ARM_LENGTH);

/** One jaw: a finger with two pads in a shallow V, so that round pieces centre themselves. */
function jaw(side: Side): Part {
  const out = outOf(side);
  /** The small gear turns between both racks, one behind it and one in front. */
  const rack = side === 'left' ? 0.0275 : 0.049;
  return {
    id: `jaw-${side}`,
    role: 'mechanism',
    mass: 0.06,
    at: [WRIST[0], WRIST[1] - CLAW_DROP, 0],
    colliders: [
      ...vee(side, { from: 0, to: PAD_HEIGHT }),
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
  catch: 'It carries one piece at a time, so every tree takes three trips.',
  stacksInNursery: false,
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
    // Limited on purpose, so that the claw does not dent the foam.
    ...SIDES.map((side) => fingerJoint(`jaw-${side}`, side, [WRIST[0], WRIST[1] - 0.02, 0], 3)),
  ],
  gripper: {
    joints: ['jaw-left', 'jaw-right'],
    closed: CLOSED,
    part: 'claw',
    toolPoint: [0, -CLAW_DROP, 0],
  },
  poses: clawPoses(
    { arm: degrees(41), wrist: 0 },
    (padHeight) => ({ arm: armAngleFor(padHeight), wrist: 0 }),
    CONTAINER.floor + 2 * BLOCK.height,
  ),
  keys: {
    ready: {
      'pickup-block': 'Down to pick up a block',
      'pickup-cone': 'Down to pick up a cone',
      carry: 'Up to carry',
      'place-1': 'Place the first block',
      'place-2': 'Place the second block',
      'place-cone': 'Place the cone',
    },
    grip: { text: 'Grip or let go', brief: 'Grip' },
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
    { over: 'container', press: ['place-1', 'grip', 'carry'], text: 'Set it into a container' },
    { over: 'block', press: ['pickup-block', 'grip', 'carry'], text: 'Take a second block' },
    { over: 'container', press: ['place-2', 'grip', 'carry'], text: 'Set it on the first block' },
    { over: 'cone', press: ['pickup-cone', 'grip', 'carry'], text: 'Take a cone' },
    { over: 'container', press: ['place-cone', 'grip', 'carry'], text: 'Set it on top' },
  ],
};
