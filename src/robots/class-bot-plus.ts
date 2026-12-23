/** Class Bot Plus: one arm, a wrist that keeps the claw level, a two-finger claw. */
import { fromAxisAngle, type Vec3 } from '../shared/math';
import { ARM_MOTOR, DRIVE_MOTOR, SERVO, WHEEL } from '../spec/kit';
import { BLOCK } from '../spec/pieces';
import { CONTAINER } from '../spec/field';
import { degrees } from '../spec/units';
import type { Collider, Part, Pose, RobotDefinition, Wheel } from './types';

const UNDERSIDE = 0.0535;
const WHEELBASE = 0.273;
const TRACK = 0.37;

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
  };
}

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

export const classBotPlus: RobotDefinition = {
  id: 'class-bot-plus',
  name: 'Class Bot Plus',
  summary: 'One arm, a wrist that keeps the claw level, and a two-finger claw. One piece per trip.',
  strengths: ['Simple to understand and to build', 'Sees and reaches every spot in a container'],
  weaknesses: ['One piece per trip', 'Many trips over the bumper'],
  motors: 3,
  servos: 2,
  capacity: 1,
  parts: [
    {
      id: 'frame',
      role: 'drivetrain',
      mass: 4.75,
      at: [0, 0, 0],
      centerOfMass: [-0.02, 0.105, 0],
      colliders: [
        {
          shape: { type: 'box', size: [0.38, 0.045, 0.3] },
          at: [0, UNDERSIDE + 0.0225, 0],
          material: 'aluminium',
        },
        // Control Hub and battery on the deck behind the arm.
        {
          shape: { type: 'box', size: [0.16, 0.06, 0.2] },
          at: [-0.1, UNDERSIDE + 0.045 + 0.03, 0],
          material: 'plastic',
        },
        // Tower that carries the arm.
        {
          shape: { type: 'box', size: [0.05, 0.19, 0.1] },
          at: [PIVOT[0], UNDERSIDE + 0.045 + 0.095, 0],
          material: 'aluminium',
        },
      ],
    },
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
    },
    jaw('left'),
    jaw('right'),
  ],
  wheels: [
    wheel('front', 'left'),
    wheel('front', 'right'),
    wheel('rear', 'left'),
    wheel('rear', 'right'),
  ],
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
      drive: { type: 'motor', motor: ARM_MOTOR },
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
      levels: 'arm',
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
    start: { joints: { arm: degrees(40), wrist: 0 }, open: OPEN_IN_CONTAINER },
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
};
