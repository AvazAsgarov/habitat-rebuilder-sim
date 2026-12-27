/**
 * Class Bot Plus as a team would build it: a geared arm on the shared chassis, and a claw that
 * slides on a rail. The places of all big parts come from the robot definition; this file only adds
 * what a collider does not show.
 */
import type { BufferGeometry } from 'three';
import { fromAxisAngle, multiply, type Vec3 } from '../../shared/math';
import type { RobotDefinition } from '../../robots/types';
import type { Team } from '../../spec/field';
import { ARM_GEARS } from '../../spec/kit';
import { ALUMINIUM, BLACK_PART, CABLE, CHARCOAL, ORANGE, PAD } from '../shade/palette';
import { roundedRect, Sculpt, type Outline } from '../shade/sculpt';
import type { Steps } from '../steps';
import {
  chassisOf,
  drawBearingPlate,
  drawChains,
  drawChassis,
  drawShaftEnd,
  drawTower,
  drawWheels,
  plateFace,
  POST_BEHIND,
} from './chassis';
import { boxOf, partOf } from './colliders';
import {
  bolt,
  collar,
  COLLAR,
  coreHexMotor,
  drawGear,
  EXTRUSION,
  extrusion,
  gear,
  drawServoGear,
  gearRadius,
  pushing,
  rackTooth,
  GEAR_WIDTH,
  holes,
  inSeat,
  loop,
  meshing,
  rack,
  servo,
  SERVO_GEAR_RADIUS,
  servoGearShade,
  shaft,
  slider,
} from './kit';
import { allFittings, breakable, drawsInSteps, type Gearing, type RobotBuilder } from './types';

const HALF = EXTRUSION / 2;
const FLAT = fromAxisAngle([1, 0, 0], -Math.PI / 2);
const FACING_DOWN = fromAxisAngle([1, 0, 0], Math.PI / 2);
const DOWN = fromAxisAngle([1, 0, 0], Math.PI);
const FACING_RIGHT = fromAxisAngle([1, 0, 0], Math.PI / 2);

const { small: SMALL_GEAR, large: LARGE_GEAR } = ARM_GEARS;
/** The motor sits straight below the pivot. */
const DRIVE_DOWN = gearRadius(SMALL_GEAR) + gearRadius(LARGE_GEAR);
/** Outer face of the black plates on the arm. */
const ARM_FACE = HALF + 0.003;
/** The gears have just enough room between the arm and the right upright. */
const GEAR_Z = 0.0215;
const MOTOR_Z = -0.0222;

/** The wire to the servos goes once around the shaft on the left side of the arm. */
const WIRE = 0.0016;
const LOOP = { radius: 0.0082, start: -0.0215, end: -0.0165 } as const;

function* frame(robot: RobotDefinition, team: Team): Steps<BufferGeometry> {
  const s = new Sculpt();
  const chassis = chassisOf(robot);
  const pivot = partOf(robot, 'arm').at;
  const [x, y] = pivot;
  const drive: Vec3 = [x, y - DRIVE_DOWN, 0];
  yield* drawChassis(s, robot, team);
  drawTower(s, chassis);
  yield;
  for (const at of [pivot, drive]) {
    for (const side of [-1, 1] as const) drawBearingPlate(s, chassis, at, side);
    shaft(s, 2 * plateFace(chassis), at);
    yield;
  }
  const post = chassis.tower.size[2] / 2 - EXTRUSION;
  collar(s, [x, y, COLLAR / 2 - post]);

  // The arm's motor is screwed to the left upright.
  s.within([drive[0], drive[1], MOTOR_Z], null, () => coreHexMotor(s));
  yield;
  const { electronics, tower, top, shelf } = chassis;
  s.finish(CABLE).cable(
    [
      [electronics.at[0] + 0.069, shelf + 0.018, -0.052],
      [electronics.at[0] + 0.092, shelf + 0.03, -0.05],
      [tower.at[0] - 0.013, top + 0.05, -0.03],
      [tower.at[0] - 0.012, drive[1] - 0.05 - 0.012, -0.026],
      [drive[0] - 0.004, drive[1] - 0.064, MOTOR_Z],
    ],
    0.0019,
  );
  // The servos' wire runs up the front of that upright to the loop around the shaft.
  const [front, middle] = [tower.at[0] - POST_BEHIND + HALF + WIRE, -(post + HALF)];
  s.cable(
    [
      [electronics.at[0] + 0.069, shelf + 0.018, -0.06],
      [electronics.at[0] + 0.095, shelf + 0.03, -0.062],
      [front - 0.012, top + 0.028, -0.057],
      [front, top + 0.05, middle],
      [front, drive[1] - 0.03, middle],
      [front, y - 0.034, middle],
      [x - LOOP.radius + 0.001, y - 0.016, -0.03],
      [x - LOOP.radius, y, LOOP.start],
    ],
    WIRE,
    34,
  );
  s.finish(BLACK_PART);
  for (const at of [top + 0.058, drive[1] - 0.026, y - 0.04]) {
    s.box([EXTRUSION + 0.0046, 0.0025, EXTRUSION + 0.0014], [front - HALF, at, middle], 0.0006);
  }
  yield;
  return s.build({ occlusion: true, floor: 0 });
}

/** Plate around the pivot. It carries the arm, because a hole in the bars would weaken them. */
const ROOT_END = 0.052;
/** The fork at the wrist gets narrow, so that the claw can stay level when the arm goes up. */
const forkOf = (length: number, height: number): Outline => [
  [length - 0.054, -height / 2],
  [length - 0.027, -height / 2],
  [length - 0.004, -0.0085],
  [length + 0.0045, -0.007],
  [length + 0.0085, 0],
  [length + 0.0045, 0.007],
  [length - 0.004, 0.0085],
  [length - 0.027, height / 2],
  [length - 0.054, height / 2],
];

function* arm(robot: RobotDefinition): Steps<BufferGeometry> {
  const s = new Sculpt();
  const beam = boxOf(robot, 'arm', 0);
  const [length, height] = beam.size;
  // Two extrusions on top of each other, between the plates of the pivot and those of the wrist.
  const [from, to] = [0.0125, length - 0.026];
  for (const y of [-HALF, HALF]) extrusion(s, to - from, [(from + to) / 2, y, 0], 'x', [-1, 1]);
  for (const z of [-1, 1] as const) {
    yield;
    const screws = (xs: readonly number[]): void => {
      for (const x of xs) for (const y of [-HALF, HALF]) bolt(s, [x, y, 0.0015 * z], 'z', z);
    };
    s.within([0, 0, z * (ARM_FACE - 0.0015)], null, () => {
      const back = -0.0125;
      s.finish(BLACK_PART).within([(back + ROOT_END) / 2, 0, 0], null, () => {
        s.prism(roundedRect(ROOT_END - back, height, 0.01, 4), 0.003);
      });
      if (z < 0) screws([0.022, 0.044]);
      s.finish(BLACK_PART).prism(forkOf(length, height), 0.003);
      screws([length - 0.048, length - 0.034]);
      s.finish(BLACK_PART).within([length / 2, 0, 0], null, () => {
        s.prism(roundedRect(0.032, height, 0.004, 3), 0.003);
      });
      screws([length / 2 - 0.0095, length / 2 + 0.0095]);
    });
  }
  yield;
  // The large gear is bolted to the arm, on spacers.
  const face = GEAR_Z - GEAR_WIDTH / 2;
  s.within([0, 0, GEAR_Z], null, () => gear(s, LARGE_GEAR));
  for (const [x, y] of [
    [0.022, 0.0075],
    [0.022, -0.0075],
    [0.038, 0.0075],
    [0.038, -0.0075],
  ] as const) {
    const gap = face - ARM_FACE;
    s.finish(CHARCOAL).cylinder(0.0032, gap, [x, y, ARM_FACE + gap / 2], 'z', 8);
    bolt(s, [x, y, GEAR_Z + GEAR_WIDTH / 2], 'z');
  }
  yield;
  // The shaft of the wrist. On the left the servo holds the claw.
  shaft(s, 0.031, [length, 0, 0.0075]);

  // The servos' wire lies on top of the bars and ends in a loop at both ends.
  const top = height / 2 + WIRE;
  s.finish(CABLE).cable(
    [
      ...loop(LOOP.radius, LOOP.start, LOOP.end),
      [0.012, 0.0125, -0.0145],
      [0.032, top, -0.006],
      [0.1, top + 0.0003, 0.001],
      [length - 0.075, top, 0.0012],
      [length - 0.045, top, 0.004],
      [length - 0.022, height / 2 - 0.001, WRIST_WIRE.z],
      [length - 0.006, WRIST_WIRE.radius, WRIST_WIRE.z],
    ],
    WIRE,
    56,
  );
  s.finish(BLACK_PART);
  for (const x of [0.07, 0.115, 0.19, length - 0.064]) {
    s.box([0.0025, height + 0.0052, EXTRUSION + 0.0014], [x, 0.0012, 0], 0.0006);
  }
  return s.build({ occlusion: true });
}

/** Between the fork and the right bracket of the claw there is room for one turn of wire. */
const WRIST_WIRE = { radius: 0.0075, z: ARM_FACE + 0.0019 } as const;

/** Measures of the claw, from the axis of the wrist. */
const CLAW = {
  /** The rail lies in front of the wrist: behind it the arm needs room when it is up. */
  rail: { x: 0.0147, y: -0.0195 },
  /** The plate on the rail that carries both servos. */
  deck: { y: -0.011, thickness: 0.002 },
  /** The small gear that pushes both fingers, between two racks. */
  pinion: { y: -0.0145, thickness: 0.004 },
} as const;
const PINION_X = CLAW.rail.x + HALF + 0.0098 + SERVO_GEAR_RADIUS;
const DECK_TOP = CLAW.deck.y + CLAW.deck.thickness / 2;

function claw(robot: RobotDefinition): BufferGeometry {
  const s = new Sculpt();
  const width = boxOf(robot, 'claw', 0).size[2];
  const { rail, deck, pinion } = CLAW;
  extrusion(s, width, [rail.x, rail.y, 0], 'z', [-1, 1]);
  // The arm moves in the gap at the back of the plate.
  const gap = 0.0125;
  const back = rail.x - HALF;
  const front = PINION_X + 0.012;
  s.finish(BLACK_PART).within([0, deck.y, 0], FLAT, () => {
    s.prism(
      [
        [front, -0.036],
        [front, 0.022],
        [front - 0.004, 0.026],
        [rail.x + HALF, 0.036],
        [rail.x + HALF, 0.0375],
        [-0.0375, 0.0375],
        [-0.0375, 0.0235],
        [back, 0.0235],
        [back, -gap],
        [-0.011, -gap],
        [-0.011, -0.03],
        [back, -0.036],
      ],
      deck.thickness,
    );
  });
  for (const z of [-0.031, 0, 0.031]) bolt(s, [rail.x, DECK_TOP, z], 'y');

  // The servo of the wrist holds the claw on the left, a bearing holds it on the right.
  const seat = -0.027;
  s.within([-0.01, 0, -ARM_FACE - 0.0247], FACING_RIGHT, () => servo(s, CHARCOAL));
  s.finish(ALUMINIUM).within([0, 0, seat], null, () => {
    const outline: Outline = [
      [-0.0375, DECK_TOP],
      [0.0175, DECK_TOP],
      [0.0175, 0.0125],
      [-0.0375, 0.0125],
    ];
    const body: Outline = [
      [-0.0301, -0.0097],
      [0.0101, -0.0097],
      [0.0101, 0.0101],
      [-0.0301, 0.0101],
    ];
    s.prism(outline, 0.002, { holes: [body] });
    for (const x of [-0.0337, 0.0137]) bolt(s, [x, 0, 0.001], 'z');
  });
  const right = ARM_FACE + 0.0046;
  s.finish(ALUMINIUM).within([0, 0, right], null, () => {
    s.prism(
      [
        [-0.0105, DECK_TOP],
        [0.02, DECK_TOP],
        [0.02, -0.004],
        [0.0085, 0.0085],
        [0.004, 0.0115],
        [-0.004, 0.0115],
        [-0.0085, 0.009],
        [-0.0105, 0.0055],
      ],
      0.0025,
    );
    bolt(s, [0.0145, -0.0055, 0.00125], 'z');
  });
  drawShaftEnd(s, [0, 0, right + 0.00125], 1);

  // The servo of the claw stands on two posts. Its gear turns below the plate.
  for (const z of [-0.0137, 0.0337]) {
    const height = 0.0205 - 0.006 - 0.00125;
    s.finish(CHARCOAL).cylinder(0.0032, height, [PINION_X, DECK_TOP + height / 2, z], 'y', 8);
    bolt(s, [PINION_X, DECK_TOP + height + 0.0025, z], 'y');
  }
  servoGearShade(s, [PINION_X, pinion.y, 0], 'y');

  // Wires of both servos to the loop at the wrist.
  s.finish(CABLE);
  s.cable(
    [
      [0.0095, 0.002, -0.041],
      [0.0145, 0.001, -0.04],
      [0.022, -0.004, -0.032],
      [0.0225, 0.003, -0.016],
      [0.0165, 0.007, -0.002],
      [0.0135, 0.004, 0.008],
      [WRIST_WIRE.radius, 0, WRIST_WIRE.z],
    ],
    0.0012,
  );
  s.cable(
    [
      [PINION_X - 0.0095, 0.002, 0.006],
      [0.0225, 0.0015, 0.004],
      [0.017, 0.005, -0.001],
    ],
    0.0012,
  );
  const turn = Array.from({ length: 13 }, (_, i): Vec3 => {
    const angle = (i / 12) * 2 * Math.PI;
    return [WRIST_WIRE.radius * Math.cos(angle), WRIST_WIRE.radius * Math.sin(angle), WRIST_WIRE.z];
  });
  s.cable(turn, 0.0012, 20);
  return s.build({ occlusion: true });
}

/** A servo with its output down, and its long side across the robot. */
const UPSIDE_DOWN = multiply(fromAxisAngle([0, 1, 0], Math.PI / 2), DOWN);

/** The servo that closes the claw. Broken, it has come off its posts. */
function clawServo(isBroken: boolean): BufferGeometry {
  const s = new Sculpt();
  const seat: Vec3 = [PINION_X, DECK_TOP + 0.0205, 0];
  inSeat(s, seat, isBroken, () =>
    s.within([0, 0, 0], UPSIDE_DOWN, () => s.within([-0.01, 0, 0], null, () => servo(s))),
  );
  return s.build({ occlusion: true });
}

/** The rack of a finger reaches from one end of its way to the other. */
function rackOf(robot: RobotDefinition, id: string): { middle: number; length: number } {
  const joint = robot.joints.find(({ child }) => child === id)!;
  const [from, to] = [-0.0035, joint.max + 0.005];
  return { middle: (from + to) / 2, length: to - from };
}

function jaw(robot: RobotDefinition, id: string): BufferGeometry {
  const s = new Sculpt();
  const part = partOf(robot, id);
  const out = id.endsWith('left') ? -1 : 1;
  const finger = part.colliders[2]!;
  if (finger.shape.type !== 'box') throw new Error(`${id} has no finger`);
  const [width, length, thickness] = finger.shape.size;
  // The slider grips the rail from below, because the plate with the servos lies on top.
  const wrist = robot.joints.find(({ child }) => child === 'claw')!.anchor[1];
  const rail: Vec3 = [CLAW.rail.x, wrist - part.at[1] + CLAW.rail.y, 0];
  const reach = HALF + 0.004;
  const block = rail[1] - reach;
  s.within([rail[0], rail[1], out * -0.0035], fromAxisAngle([0, 0, 1], -Math.PI / 2), () => {
    slider(s, 0.014, reach);
  });
  s.finish(ORANGE).box([0.034, 0.012, 0.0065], [0.0075, block - 0.0055, out * -0.0025], 0.0012);
  // Its arm carries the rack that the small gear pushes.
  const { y: pinionY, thickness: rackHeight } = CLAW.pinion;
  const rackX = PINION_X + out * SERVO_GEAR_RADIUS;
  const rackY = rail[1] + pinionY - CLAW.rail.y;
  const edge = rail[0] + HALF + 0.0035;
  const under = rackY - rackHeight / 2;
  const reachTo = rackX + 0.0045;
  s.finish(ORANGE).box(
    [reachTo - edge, 0.0036, 0.011],
    [(edge + reachTo) / 2, under - 0.0018, out * -0.0035],
    0.0008,
  );
  const { middle, length: long } = rackOf(robot, id);
  s.within([rackX, rackY, -out * middle], fromAxisAngle([0, 0, 1], (out * Math.PI) / 2), () =>
    rack(s, long, rackHeight, 0.0042),
  );

  // Finger plate with a wider shoulder at the slider.
  const low = finger.at[1] - length / 2;
  const tall = block - low;
  s.within([finger.at[0], low + tall / 2, finger.at[2]], null, () => {
    s.finish(ALUMINIUM).prism(
      [
        [-width / 2, -tall / 2],
        [width / 2, -tall / 2],
        [width / 2, tall / 2 - 0.026],
        [width / 2 + 0.004, tall / 2 - 0.018],
        [width / 2 + 0.004, tall / 2],
        [-width / 2, tall / 2],
      ],
      thickness * 0.6,
      { divisions: 3 },
    );
    holes(
      s,
      Array.from({ length: 10 }, (_, i) => [0, -tall / 2 + 0.014 + i * 0.008] as const),
      thickness * 0.6,
      0.0021,
    );
    for (const x of [-0.006, 0.01]) {
      bolt(s, [x, tall / 2 - 0.006, out * thickness * 0.3], 'z', out as 1 | -1);
    }
  });
  // Soft pads on a rounded holder, with ribs that grip.
  for (const pad of part.colliders.slice(0, 2)) {
    if (pad.shape.type !== 'box') continue;
    const [padWidth, padHeight, padDepth] = pad.shape.size;
    s.within(pad.at, pad.rotation ?? null, () => {
      s.finish(PAD).box([padWidth, padHeight, padDepth], [0, 0, 0], 0.0012);
      for (let i = 0; i < 6; i++) {
        s.box(
          [padWidth - 0.0016, 0.0022, 0.0008],
          [0, -padHeight / 2 + 0.003 + i * ((padHeight - 0.006) / 5), (-out * padDepth) / 2],
          0.0003,
        );
      }
    });
  }
  s.finish(CHARCOAL).box(
    [0.03, 0.012, 0.0045],
    [0, finger.at[1] - length / 2 + 0.004, out * 0.0045],
    0.0012,
  );
  for (const x of [-0.011, 0.011]) {
    bolt(s, [x, finger.at[1] - length / 2 + 0.004, out * 0.0067], 'z', out as 1 | -1);
  }
  return s.build({ occlusion: true });
}

/** One small gear moves both fingers. It meets the rack of the right one at its front. */
function servoGearing(robot: RobotDefinition): Gearing {
  const { middle, length } = rackOf(robot, 'jaw-right');
  return pushing(robot, {
    on: 'claw',
    at: [PINION_X, CLAW.pinion.y, 0],
    seat: FACING_DOWN,
    by: 'jaw-right',
    towards: [1, 0, 0],
    slide: [0, 0, 1],
    tooth: rackTooth(length) - middle,
  });
}

export const buildClassBotPlus: RobotBuilder = (robot, team) => ({
  parts: {
    frame: drawsInSteps(() => frame(robot, team), { painted: true }),
    arm: drawsInSteps(() => arm(robot)),
    claw: () => claw(robot),
    'jaw-left': () => jaw(robot, 'jaw-left'),
    'jaw-right': () => jaw(robot, 'jaw-right'),
  },
  wheels: drawWheels(robot, team),
  gears: { motor: drawGear(SMALL_GEAR), servo: drawServoGear },
  gearing: {
    motor: {
      on: 'frame',
      at: [partOf(robot, 'arm').at[0], partOf(robot, 'arm').at[1] - DRIVE_DOWN, GEAR_Z],
      by: 'arm',
      ...meshing(LARGE_GEAR, SMALL_GEAR, -Math.PI / 2),
    },
    servo: servoGearing(robot),
  },
  ...allFittings([
    ...drawChains(robot),
    breakable('hand', 'claw', (isBroken) => () => clawServo(isBroken)),
  ]),
});
