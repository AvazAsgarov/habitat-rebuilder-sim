/** Roller Tube: a lift that stays level and an upright tube that swallows pieces from above. */
import { fromAxisAngle, multiply, rotate, type Vec2, type Vec3 } from '../shared/math';
import { CONTAINER } from '../spec/field';
import { DRIVE_MOTOR, ROLLER_MOTOR, ROLLER_RADIUS } from '../spec/kit';
import { BLOCK } from '../spec/pieces';
import { degrees } from '../spec/units';
import { frame, WHEELS } from './chassis';
import { cover } from './covers';
import { LIFT, liftAngle, liftCovers, liftJoints, liftParts } from './lift';
import type { Collider, Joint, Part, Pose, RobotDefinition } from './types';

/** From the lift to the middle of the tube. */
const AHEAD = 0.035;
const TUBE_X = LIFT.mount[0] + AHEAD;
/** Height of the tube's mouth, its lowest point, with the lift level. */
const MOUTH_Y = LIFT.mount[1] - LIFT.drop;

/** The tube is a cage of eight posts, so the driver sees what is inside. */
const TUBE_RADIUS = BLOCK.radius + 0.003;
const POSTS = 8;
const POST = { from: 0.03, to: 0.17, width: 0.01, thickness: 0.003 } as const;
/** Above the last block they lean inwards and keep the tip of a cone in the middle. */
const LEAN = { from: 0.105, radius: 0.018 } as const;
/** At the mouth the posts bend outwards and lead a piece into the tube. */
const FLARE = { from: 0.006, radius: TUBE_RADIUS + 0.011 } as const;

/**
 * Room between each roller and the middle. A cone's base is 31 mm in radius: also when it stands to
 * one side of the tube, both rollers carry it.
 */
const CLOSED = 0.015;
/** Wide enough to let a whole tree go. At 41 mm the lowest block got stuck between them, tilted. */
const OPEN = 0.0425;
const ROLLER_LENGTH = 0.04;
const ROLLER_Y = ROLLER_RADIUS + 0.001;
/** Above a closed roller, the plates that carry it stay clear of the blocks in the tube. */
const PLATE_WIDTH = 0.0075;

/** The mouth never touches the floor. */
const GAP = 0.002;

const post = (index: number): Collider[] => {
  const angle = (index * 2 * Math.PI) / POSTS;
  const turn = fromAxisAngle([0, 1, 0], -angle);
  const strip = (from: Vec2, to: Vec2): Collider => {
    const [out, up] = [to[0] - from[0], to[1] - from[1]];
    const radius = (from[0] + to[0] + POST.thickness) / 2;
    return {
      shape: { type: 'box', size: [POST.thickness, Math.hypot(out, up), POST.width] },
      at: [Math.cos(angle) * radius, (from[1] + to[1]) / 2, Math.sin(angle) * radius],
      rotation: multiply(turn, fromAxisAngle([0, 0, 1], Math.atan2(-out, up))),
      material: 'plastic',
    };
  };
  const upper = [
    strip([TUBE_RADIUS, POST.from], [TUBE_RADIUS, LEAN.from]),
    strip([TUBE_RADIUS, LEAN.from], [LEAN.radius, POST.to]),
  ];
  // Above the rollers there is no room for a bend.
  const isOverRoller = Math.abs(Math.cos(angle)) > 0.99;
  if (isOverRoller) return upper;
  return [...upper, strip([FLARE.radius, FLARE.from], [TUBE_RADIUS, POST.from])];
};

/**
 * A small plate over the tube, and the short bar that holds it, seen from the middle of the mouth. A block that turned on its edge
 * pushed the cone up until its side was stuck between the posts. Now the tip meets the plate first.
 * Wide enough for a cone that leans, and high enough for the tip of a whole tree.
 */
export const STOP = {
  from: -0.0262,
  to: 0.02,
  y: 0.2315,
  thickness: 0.003,
  width: 0.044,
  bar: 0.015,
} as const;

/** What turns the rollers and moves the arms, as corners of boxes seen from the middle of the mouth. */
const TUBE_COVERS: readonly (readonly [Vec3, Vec3])[] = [
  // Left: the rail of both arms, and the servos above it.
  [
    [-0.086, 0.125, -0.058],
    [0.086, 0.14, -0.043],
  ],
  [
    [-0.047, 0.142, -0.089],
    [0.047, 0.187, -0.034],
  ],
  // Right: two chains, the two gears, and the motor in front of them.
  [
    [-0.089, 0.129, 0.039],
    [0.089, 0.165, 0.05],
  ],
  [
    [-0.046, 0.119, 0.048],
    [0.046, 0.167, 0.065],
  ],
  [
    [-0.001, 0.125, 0.065],
    [0.035, 0.21, 0.0905],
  ],
  // The two beams that the tube hangs on, and the plate between them. A cone's tip fits through it.
  [
    [-0.028, 0.174, -0.034],
    [0.038, 0.194, -0.0195],
  ],
  [
    [-0.028, 0.174, 0.0195],
    [0.038, 0.202, 0.05],
  ],
  [
    [0.0205, 0.174, -0.0195],
    [0.038, 0.178, 0.0195],
  ],
  // The joints to the lift, with the wires.
  [
    [-0.042, 0.19, -0.04],
    [-0.016, 0.245, 0.04],
  ],
  [
    [STOP.from, STOP.y, -STOP.width / 2],
    [STOP.to, STOP.y + STOP.thickness, STOP.width / 2],
  ],
  [
    [STOP.from, STOP.y + STOP.thickness, -STOP.bar / 2],
    [STOP.to, STOP.y + STOP.thickness + STOP.bar, STOP.bar / 2],
  ],
];
const fromMouth = ([x, y, z]: Vec3): Vec3 => [x + AHEAD, y - LIFT.drop, z];

/** Hoops join the posts. Below, they are open in front and behind, where the arms need the room. */
const SIDEWAYS = [67.5, 112.5, 247.5, 292.5];
const ALL_AROUND = [22.5, 157.5, 202.5, 337.5, ...SIDEWAYS];
const HOOPS = [
  { y: 0.0095, height: 0.006, radius: FLARE.radius + 0.0085, thickness: 0.005, at: SIDEWAYS },
  { y: 0.036, height: 0.007, radius: TUBE_RADIUS + 0.005, thickness: 0.005, at: SIDEWAYS },
  { y: 0.0985, height: 0.007, radius: TUBE_RADIUS + 0.005, thickness: 0.005, at: SIDEWAYS },
  { y: 0.118, height: 0.006, radius: TUBE_RADIUS + 0.002, thickness: 0.002, at: ALL_AROUND },
] as const;
const hoopCovers = HOOPS.flatMap(({ y, height, radius, thickness, at }) =>
  at.map((angle): Collider => {
    const turn = fromAxisAngle([0, 1, 0], degrees(-angle));
    return {
      shape: { type: 'box', size: [thickness, height, 0.75 * radius * degrees(45)] },
      at: fromMouth(rotate(turn, [radius - thickness / 2, y, 0])),
      rotation: turn,
      material: 'plastic',
    };
  }),
);

/**
 * One roller in front and one behind. Side by side, the opened arms were 15 cm wide along a
 * container and left no room for a second tree in it. Across the container nothing is in their way.
 */
const ENDS = ['front', 'back'] as const;
type End = (typeof ENDS)[number];
const outOf = (end: End): 1 | -1 => (end === 'front' ? 1 : -1);

/**
 * What joins both sides of an arm, its slider on the rail, and the end of its chain. The upper ends
 * leave some room: the base of a cone on two blocks comes up to there.
 */
const armCovers: Readonly<Record<End, readonly Collider[]>> = {
  front: [
    cover([0.0335, 0.079, -0.058], [0.0385, 0.13, 0.056]),
    cover([0.017, 0.114, -0.063], [0.038, 0.151, -0.035]),
    cover([0.01, 0.1, 0.035], [0.034, 0.133, 0.059]),
    ...[1, -1].map((side) => cover([0.0255, 0.09, side * 0.022], [0.0355, 0.129, side * 0.028])),
  ],
  back: [
    cover([-0.0385, 0.079, -0.058], [-0.0335, 0.1, 0.056]),
    cover([-0.038, 0.1, -0.063], [-0.017, 0.151, -0.035]),
    cover([-0.034, 0.1, 0.035], [-0.01, 0.133, 0.059]),
    cover([-0.0355, 0.09, 0.022], [-0.0255, 0.127, 0.028]),
  ],
};

/** Two plates that carry a roller, pulled inwards by a rubber band and outwards by a servo. */
const arm = (end: End): Part => ({
  id: `arm-${end}`,
  role: 'mechanism',
  mass: 0.07,
  at: [TUBE_X, MOUTH_Y, 0],
  colliders: [1, -1].map((side) => ({
    shape: { type: 'box', size: [PLATE_WIDTH, 0.08, 0.003] },
    at: [
      outOf(end) * (2 * ROLLER_RADIUS - PLATE_WIDTH / 2),
      ROLLER_Y + 0.036,
      side * (ROLLER_LENGTH / 2 + 0.004),
    ],
    material: 'aluminium',
  })),
  covers: armCovers[end],
});

const roller = (end: End): Part => ({
  id: `roller-${end}`,
  role: 'mechanism',
  mass: 0.05,
  at: [TUBE_X + outOf(end) * ROLLER_RADIUS, MOUTH_Y + ROLLER_Y, 0],
  colliders: [
    {
      shape: { type: 'cylinder', radius: ROLLER_RADIUS, length: ROLLER_LENGTH },
      at: [0, 0, 0],
      rotation: fromAxisAngle([1, 0, 0], Math.PI / 2),
      material: 'pad',
    },
  ],
});

const armJoints: readonly Joint[] = ENDS.map((end) => ({
  id: `arm-${end}`,
  type: 'slider',
  parent: 'tube',
  child: `arm-${end}`,
  anchor: LIFT.mount,
  axis: [outOf(end), 0, 0],
  min: 0.012,
  max: 0.045,
  // A rubber band's worth: the rollers must give way to a piece.
  drive: { type: 'servo', strength: 1.5 },
  speed: 0.17,
}));
/** Positive turns pull a piece up into the tube. */
const rollerJoints: readonly Joint[] = ENDS.map((end) => ({
  id: `roller-${end}`,
  type: 'hinge',
  parent: `arm-${end}`,
  child: `roller-${end}`,
  anchor: [TUBE_X + outOf(end) * ROLLER_RADIUS, MOUTH_Y + ROLLER_Y, 0],
  axis: [0, 0, -outOf(end)],
  min: -Infinity,
  max: Infinity,
  drive: { type: 'motor', motor: ROLLER_MOTOR },
  speed: 10,
}));

const pose = (mouthHeight: number, rolls?: Pose['rolls']): Pose => ({
  joints: { lift: liftAngle(mouthHeight) },
  open: OPEN,
  ...(rolls && { rolls }),
});
const down = pose(GAP, { 'roller-front': 1, 'roller-back': 1 });

export const rollerTube: RobotDefinition = {
  id: 'roller-tube',
  name: 'Roller Tube',
  summary: 'A lift with a tube. Rollers at its mouth pull pieces in.',
  catch:
    'It builds the tree inside its tube, in the nursery. Ask first if that is allowed. It uses all four motors, so none is left for your own ideas.',
  stacksInNursery: true,
  motors: 4,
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
      id: 'tube',
      role: 'mechanism',
      mass: 0.6,
      at: LIFT.mount,
      colliders: [
        {
          shape: { type: 'box', size: [0.006, LIFT.gap + 0.02, 0.06] },
          at: [0.003, LIFT.gap / 2, 0],
          material: 'aluminium',
        },
        ...Array.from({ length: POSTS }, (_, i) => post(i))
          .flat()
          .map((collider) => ({
            ...collider,
            at: [collider.at[0] + AHEAD, collider.at[1] - LIFT.drop, collider.at[2]] as const,
          })),
      ],
      covers: [
        ...TUBE_COVERS.map(([from, to]) => cover(fromMouth(from), fromMouth(to))),
        ...hoopCovers,
      ],
    },
    ...ENDS.map(arm),
    ...ENDS.map(roller),
  ],
  wheels: WHEELS,
  driveMotor: DRIVE_MOTOR,
  joints: [...liftJoints('tube'), ...armJoints, ...rollerJoints],
  gripper: {
    joints: armJoints.map(({ id }) => id),
    closed: CLOSED,
    part: 'tube',
    toolPoint: [AHEAD, -LIFT.drop, 0],
    closedByBand: true,
  },
  poses: {
    // Everything inside the 20-inch cube.
    start: { joints: { lift: degrees(50) }, open: OPEN },
    'pickup-block': down,
    'pickup-cone': down,
    // High enough to leave a finished tree without touching its tip.
    carry: pose(0.215),
    'place-1': pose(CONTAINER.floor + GAP),
    'place-2': pose(CONTAINER.floor + BLOCK.height + GAP),
    'place-cone': pose(CONTAINER.floor + 2 * BLOCK.height + GAP),
  },
  keys: {
    ready: {
      'pickup-block': 'Down over a block, pull it in',
      'pickup-cone': 'Down over a cone, pull it in',
      carry: 'Up to carry',
      'place-1': 'Down into the container',
      'place-2': 'Down on top of one block',
      'place-cone': 'Down on top of two blocks',
    },
    grip: { text: 'Close or open the rollers', brief: 'Grip' },
    hand: [
      { joints: ['lift'], text: 'Lift up, lift down', brief: 'Lift up / down' },
      {
        joints: rollerJoints.map(({ id }) => id),
        text: 'Rollers in, rollers out',
        brief: 'Rollers in / out',
      },
    ],
  },
  recipe: [
    {
      over: 'cone',
      press: ['pickup-cone', 'grip', 'carry'],
      text: 'Go down over a cone and close',
    },
    { over: 'block', press: ['pickup-block', 'carry'], text: 'Press down over a block' },
    { over: 'block', press: ['pickup-block', 'carry'], text: 'Press down over another block' },
    {
      over: 'container',
      press: ['place-1', 'grip', 'carry'],
      text: 'Go down into a container and open',
    },
  ],
};
