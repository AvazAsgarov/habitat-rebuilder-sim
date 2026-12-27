/**
 * Roller Tube: the shared lift with a cage of eight posts, open below and above. Most sizes here are
 * in the frame of the tube's mouth: x forward, y up from the mouth, z to the right. What moves the
 * rollers has a frame of its own, turned by `ACROSS`.
 */
import type { BufferGeometry } from 'three';
import { STOP } from '../../robots/roller-tube';
import type { RobotDefinition } from '../../robots/types';
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import { ALUMINIUM, BLACK_PART, CABLE, CHARCOAL, ORANGE, STEEL } from '../shade/palette';
import { circle, Sculpt } from '../shade/sculpt';
import type { Steps } from '../steps';
import { drawChains, drawWheels } from './chassis';
import { boxesOf, boxOf, type Box } from './colliders';
import { bolt, EXTRUSION, extrusion, drawServoGear, inSeat, servo, servoGearShade } from './kit';
import { drawHinge, drawLift, HINGE_FRONT, liftGears } from './lift';
import { ACROSS, drawArm, drawRoller, HOOP, RACK, RAIL, SERVO, servoGearing } from './roller-arm';
import { DRIVE, DRIVE_BOLTS, drawRollerDrive, rollerChains, rollerGears } from './roller-drive';
import { allFittings, breakable, drawsInSteps, type RobotBuilder } from './types';

const HALF = EXTRUSION / 2;
const FLAT = fromAxisAngle([1, 0, 0], -Math.PI / 2);
const UPSIDE_DOWN = fromAxisAngle([1, 0, 0], Math.PI);
const FACING_RAIL = fromAxisAngle([0, 1, 0], -Math.PI / 2);

/** Plate on top of the cage. It carries the servos below and hangs on two short beams. */
const TOP = { y: 0.176, thickness: 0.003, hole: 0.0195, front: 0.036 } as const;
const BEAM_Z = 0.0255;
const BEAM_Y = TOP.y + TOP.thickness / 2 + HALF;

function* tube(robot: RobotDefinition): Steps<BufferGeometry> {
  const s = new Sculpt();
  const mouth = robot.gripper.toolPoint;
  const topPlate = mouth[1] + TOP.y - TOP.thickness / 2;
  const plate = boxOf(robot, 'tube', 0);
  drawHinge(s, robot, 'tube', plate.at[1] - plate.size[1] / 2 - topPlate);
  yield;
  s.within(mouth, null, () => cage(s, boxesOf(robot, 'tube').slice(1), mouth));
  yield;
  s.within(mouth, null, () => hanger(s, HINGE_FRONT - mouth[0]));
  s.within(mouth, ACROSS, () => {
    railPlate(s);
    for (const out of [-1, 1] as const) armServo(s, out);
  });
  yield;
  s.within(mouth, ACROSS, () => drawRollerDrive(s));
  yield;
  wires(s, mouth);
  return s.build({ occlusion: true });
}

/** The posts stand where the physics has them; hoops and a collar hold them. */
function cage(s: Sculpt, posts: readonly Box[], mouth: Vec3): void {
  for (const { at, size, rotation } of posts) {
    const place: Vec3 = [at[0] - mouth[0], at[1] - mouth[1], at[2]];
    // A little longer, so that the bends close.
    s.finish(ALUMINIUM).within(place, rotation ?? null, () => {
      s.box([size[0], size[1] + 0.0008, size[2]], [0, 0, 0], 0.0006);
    });
  }
  // The arms swing past the front and the back, so the lower hoops only join the posts beside them.
  const arc = (radius: number, width: number, y: number, height: number): void => {
    for (const side of [Math.PI / 2, -Math.PI / 2]) {
      const line = (r: number): [number, number][] =>
        Array.from({ length: 13 }, (_, i) => {
          const angle = side + ((i / 12 - 0.5) * 104 * Math.PI) / 180;
          return [r * Math.cos(angle), r * Math.sin(angle)];
        });
      s.within([0, y, 0], FLAT, () =>
        s.prism([...line(radius + width), ...line(radius).reverse()], height, { solid: false }),
      );
    }
  };
  const flare = Math.max(...posts.map(({ at, size }) => at[2] - mouth[2] + size[0] / 2));
  s.finish(ORANGE);
  arc(flare + 0.0035, 0.002, 0.0095, 0.006);
  s.finish(BLACK_PART);
  for (const y of [0.036, 0.0985]) {
    arc(HOOP - 0.0022, 0.0022, y, 0.007);
    for (const angle of [45, 90, 135, 225, 270, 315]) {
      s.within([0, y, 0], fromAxisAngle([0, 1, 0], (-angle * Math.PI) / 180), () =>
        bolt(s, [HOOP, 0, 0], 'x'),
      );
    }
  }
  // Higher up there is room for a whole ring.
  const ring = (inner: number, outer: number, y: number, height: number): void => {
    s.finish(BLACK_PART).lathe(
      [
        [inner, y + height / 2],
        [inner, y - height / 2],
        [outer, y - height / 2],
        [outer, y + height / 2],
        [inner, y + height / 2],
      ],
      32,
      0.4,
    );
  };
  ring(0.0392, 0.0428, 0.115, 0.006);
  ring(0.0203, 0.0242, TOP.y - TOP.thickness / 2 - 0.0042, 0.0084);
}

/** Top plate on two beams. A wing at the left carries both servos. */
function hanger(s: Sculpt, back: number): void {
  const { front } = TOP;
  const edge = BEAM_Z + HALF + 0.001;
  // Clear of the bars, which pass on both sides of the tube when the lift is up.
  const wing = { x: SERVO.z + 0.011, from: 0.0405, to: 0.023 - SERVO.x } as const;
  s.finish(BLACK_PART).within([0, TOP.y, 0], FLAT, () => {
    // The second number counts to the left.
    s.prism(
      [
        [back, -edge],
        [front - 0.003, -edge],
        [front, 0.003 - edge],
        [front, wing.from - 0.006],
        [wing.x, wing.from + 0.005],
        [wing.x, wing.to - 0.004],
        [wing.x - 0.004, wing.to],
        [0.004 - wing.x, wing.to],
        [-wing.x, wing.to - 0.004],
        [-wing.x, wing.from + 0.003],
        [0.003 - wing.x, wing.from],
        [back, wing.from],
      ],
      TOP.thickness,
      { holes: [circle(TOP.hole, 28)] },
    );
  });
  const length = front - back;
  for (const side of [-1, 1] as const) {
    extrusion(s, length, [back + length / 2, BEAM_Y, side * BEAM_Z], 'x');
    s.finish(BLACK_PART).box(
      [0.003, EXTRUSION + 0.001, EXTRUSION + 0.001],
      [front + 0.0005, BEAM_Y, side * BEAM_Z],
      0.001,
    );
  }
  stop(s);
  // Two spacers hold the plate of the drive beside the right beam.
  const [from, to] = [BEAM_Z + HALF, DRIVE.inside];
  for (const x of [-DRIVE_BOLTS.z, DRIVE_BOLTS.z]) {
    s.finish(CHARCOAL).cylinder(0.0038, to - from, [x, DRIVE_BOLTS.y, (from + to) / 2], 'z', 14);
  }
}

/** The plate that stops the tip of a cone, under a short bar on the plate behind the tube. */
function stop(s: Sculpt): void {
  const { from, to, y, thickness, width } = STOP;
  const middle = (from + to) / 2;
  extrusion(s, to - from, [middle, y + thickness + HALF, 0], 'x', [1]);
  s.finish(BLACK_PART).box([to - from, thickness, width], [middle, y + thickness / 2, 0], 0.0008);
  for (const x of [from + 0.01, to - 0.01]) bolt(s, [x, y, 0], 'y', -1);
}

/** Rail for both arms. It hangs on one plate, which passes between the servos. */
function railPlate(s: Sculpt): void {
  const { x, y, length } = RAIL;
  extrusion(s, length, [x, y, 0], 'z', [-1, 1]);
  const thickness = 0.0025;
  const [low, high] = [y - HALF + 0.001, TOP.y - TOP.thickness / 2];
  const face = x - HALF;
  s.within([face - thickness / 2, 0, 0], FACING_RAIL, () => {
    s.finish(ALUMINIUM).prism(
      [
        [-0.0205, low],
        [0.0205, low],
        [0.0205, y + HALF],
        [0.0115, y + HALF + 0.012],
        [0.0115, high],
        [-0.0115, high],
        [-0.0115, y + HALF + 0.012],
        [-0.0205, y + HALF],
      ],
      thickness,
    );
  });
  for (const z of [-0.014, 0.014]) bolt(s, [face - thickness, y, z], 'x', -1);
  // A strip of angle under the top plate.
  s.finish(BLACK_PART).box([0.014, 0.0025, 0.023], [face + 0.007, high - 0.00125, 0], 0.0006);
}

/** A servo that sits upside down in the top plate and turns a small gear against its arm's rack. */
function armServo(s: Sculpt, out: 1 | -1): void {
  if (out !== WEAK) seatServo(s, out, false);
  const under = TOP.y - TOP.thickness / 2;
  const horn = under - 0.026;
  s.finish(STEEL).cylinder(
    0.0035,
    horn - RACK.y + 0.004,
    [SERVO.gearX, (horn + RACK.y - 0.004) / 2, out * SERVO.z],
    'y',
    12,
  );
  servoGearShade(s, [SERVO.gearX, RACK.y, out * SERVO.z], 'y');
}

/** The servo that gives way in a hard crash: the one that a camera behind the robot sees best. */
const WEAK = 1;

function seatServo(s: Sculpt, out: 1 | -1, isBroken: boolean): void {
  const seat: Vec3 = [SERVO.x, TOP.y - TOP.thickness / 2 - 0.003, out * SERVO.z];
  inSeat(s, seat, isBroken, () => s.within([0, 0, 0], UPSIDE_DOWN, () => servo(s)));
}

function weakServo(robot: RobotDefinition, isBroken: boolean): BufferGeometry {
  const s = new Sculpt();
  s.within(robot.gripper.toolPoint, ACROSS, () => seatServo(s, WEAK, isBroken));
  return s.build({ occlusion: true });
}

function wires(s: Sculpt, mouth: Vec3): void {
  const beam = mouth[1] + BEAM_Y + HALF;
  const start: readonly Vec3[] = [
    [0, -0.001, -0.008],
    [0.005, 0.005, -0.008],
    [0.013, 0.004, -0.011],
  ];
  const plate = mouth[1] + TOP.y + TOP.thickness / 2;
  s.finish(CABLE);
  // Over the left beam and into the sides of the servos.
  for (const side of [-1, 1]) {
    const x = mouth[0] + side * SERVO.z * 0.7;
    s.cable(
      [
        ...start,
        [0.018, beam + 0.0014, -0.02],
        [0.02 + side * 0.002, beam + 0.0008, -BEAM_Z],
        [mouth[0] + side * 0.008, plate + 0.006, -BEAM_Z - HALF - 0.006],
        [x, plate + 0.0013, SERVO.x + 0.008],
        [x, plate + 0.0013, SERVO.x],
      ],
      0.0013,
      26,
    );
  }
  const [out, up, back] = DRIVE.motor;
  const [motorX, motorY] = [mouth[0] - back, mouth[1] + up + 0.066];
  s.cable(
    [
      ...start,
      [0.016, beam + 0.001, 0.006],
      [0.022, beam + 0.0016, BEAM_Z - 0.004],
      [motorX - 0.012, beam + 0.0035, BEAM_Z + HALF],
      [motorX - 0.002, motorY + 0.005, out - 0.008],
      [motorX, motorY, out],
      [motorX, motorY - 0.008, out],
    ],
    0.0016,
    30,
  );
}

export const buildRollerTube: RobotBuilder = (robot, team) => {
  const lift = liftGears(robot);
  const drive = rollerGears(robot.gripper.toolPoint);
  return {
    parts: {
      ...drawLift(robot, team),
      tube: drawsInSteps(() => tube(robot)),
      ...Object.fromEntries(
        ['front', 'back'].flatMap((end) => [
          [`arm-${end}`, () => drawArm(robot, `arm-${end}`)],
          [`roller-${end}`, drawRoller(robot, `roller-${end}`)],
        ]),
      ),
    },
    wheels: drawWheels(robot, team),
    gears: {
      ...lift.gears,
      ...drive.gears,
      'servo-front': drawServoGear,
      'servo-back': drawServoGear,
    },
    gearing: {
      ...lift.gearing,
      ...drive.gearing,
      'servo-front': servoGearing(robot, 'arm-front'),
      'servo-back': servoGearing(robot, 'arm-back'),
    },
    ...allFittings([
      ...drawChains(robot),
      rollerChains(robot.gripper.toolPoint),
      breakable('hand', 'tube', (isBroken) => () => weakServo(robot, isBroken)),
    ]),
  };
};
