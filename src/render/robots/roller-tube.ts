/**
 * Roller Tube: the shared lift with a cage of eight posts, open below and above. Most sizes here are
 * in the frame of the tube's mouth: x forward, y up from the mouth, z to the right.
 */
import type { BufferGeometry } from 'three';
import type { RobotDefinition } from '../../robots/types';
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import { ALUMINIUM, BLACK_PART, CABLE, ORANGE, STEEL } from '../shade/palette';
import { circle, Sculpt, type Outline } from '../shade/sculpt';
import { drawWheels } from './chassis';
import { boxesOf, boxOf, type Box } from './colliders';
import { bolt, endCaps, EXTRUSION, extrusion, gear, servo } from './kit';
import { drawBars, drawHinge, drawLiftFrame, HINGE_FRONT } from './lift';
import { drawArm, drawRoller, HOOP, RACK, RAIL, SERVO } from './roller-arm';
import { drawRollerDrive, FRONT_PLATE } from './roller-drive';
import type { RobotBuilder } from './types';

const HALF = EXTRUSION / 2;
const FLAT = fromAxisAngle([1, 0, 0], -Math.PI / 2);

/** Plate on top of the cage. It carries the servos below and hangs on two short beams. */
const TOP = { y: 0.176, thickness: 0.003, hole: 0.0195 } as const;
const BEAM_Z = 0.0255;

function tube(robot: RobotDefinition): BufferGeometry {
  const s = new Sculpt();
  const mouth = robot.gripper.toolPoint;
  const topPlate = mouth[1] + TOP.y - TOP.thickness / 2;
  const plate = boxOf(robot, 'tube', 0);
  drawHinge(s, robot, 'tube', plate.at[1] - plate.size[1] / 2 - topPlate);
  s.within(mouth, null, () => {
    cage(s, boxesOf(robot, 'tube').slice(1), mouth);
    hanger(s, HINGE_FRONT - mouth[0]);
    for (const out of [-1, 1] as const) armServo(s, out);
    drawRollerDrive(s);
  });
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
  // The arms swing past the sides, so the lower hoops only join the posts in front and behind.
  const arc = (radius: number, width: number, y: number, height: number): void => {
    for (const front of [0, Math.PI]) {
      const line = (r: number): [number, number][] =>
        Array.from({ length: 13 }, (_, i) => {
          const angle = front + ((i / 12 - 0.5) * 104 * Math.PI) / 180;
          return [r * Math.cos(angle), r * Math.sin(angle)];
        });
      s.within([0, y, 0], FLAT, () =>
        s.prism([...line(radius + width), ...line(radius).reverse()], height, { solid: false }),
      );
    }
  };
  const flare = Math.max(...posts.map(({ at, size }) => at[0] - mouth[0] + size[0] / 2));
  s.finish(ORANGE);
  arc(flare + 0.0035, 0.002, 0.0095, 0.006);
  s.finish(BLACK_PART);
  for (const y of [0.036, 0.0985]) {
    arc(HOOP - 0.0022, 0.0022, y, 0.007);
    for (const angle of [-45, 0, 45, 135, 180, 225]) {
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

/** Top plate on two beams, and the plates that carry the rail behind the cage. */
function hanger(s: Sculpt, back: number): void {
  const ear = { x: SERVO.x - 0.0275, z: 0.039, edge: SERVO.z + 0.0125 } as const;
  const front = SERVO.x + 0.0275;
  const beam = BEAM_Z + HALF + 0.001;
  const right: Outline = [
    [back, 0],
    [back, ear.z],
    [ear.x, ear.z],
    [ear.x, ear.edge - 0.004],
    [ear.x + 0.004, ear.edge],
    [front - 0.004, ear.edge],
    [front, ear.edge - 0.004],
    [front + 0.012, beam],
    [FRONT_PLATE.x, beam],
  ];
  s.within([0, TOP.y, 0], FLAT, () => {
    s.finish(BLACK_PART).prism(
      [...right, ...right.map(([x, z]) => [x, -z] as const).reverse()],
      TOP.thickness,
      { holes: [circle(TOP.hole, 28)] },
    );
  });
  const beamY = TOP.y + TOP.thickness / 2 + HALF;
  const length = FRONT_PLATE.x - back;
  const top = beamY + HALF - 0.001;
  for (const out of [-1, 1] as const) {
    extrusion(s, length, [back + length / 2, beamY, out * BEAM_Z], 'x');
    s.finish(BLACK_PART).within([0, 0, out * (BEAM_Z - HALF - 0.00125)], null, () => {
      s.prism(
        [
          [back + 0.0004, top],
          [back + 0.0135, top],
          [back + 0.0135, TOP.y - 0.002],
          [back + 0.001, TOP.y - 0.0145],
          [RAIL.x + HALF + 0.001, RAIL.y + HALF],
          [RAIL.x + HALF + 0.001, RAIL.y - HALF + 0.001],
          [RAIL.x - HALF + 0.001, RAIL.y - HALF + 0.001],
          [RAIL.x - HALF + 0.001, RAIL.y + HALF],
          [back + 0.0004, TOP.y - 0.0015],
        ],
        0.0025,
      );
    });
  }
  extrusion(s, RAIL.length, [RAIL.x, RAIL.y, 0], 'z');
  endCaps(s, RAIL.length, [RAIL.x, RAIL.y, 0]);
}

/** A servo that hangs upside down and turns a small gear against the rack of its arm. */
function armServo(s: Sculpt, out: 1 | -1): void {
  const under = TOP.y - TOP.thickness / 2;
  s.within([SERVO.x, under - 0.013, out * SERVO.z], fromAxisAngle([0, 0, 1], Math.PI), () =>
    servo(s),
  );
  const height = 0.004;
  const horn = under - 0.036;
  s.finish(STEEL).cylinder(
    0.0035,
    horn - RACK.y,
    [SERVO.gearX, (horn + RACK.y) / 2, out * SERVO.z],
    'y',
    12,
  );
  s.within([SERVO.gearX, RACK.y, out * SERVO.z], FLAT, () => gear(s, SERVO.teeth, height, ORANGE));
}

function wires(s: Sculpt, mouth: Vec3): void {
  const beam = mouth[1] + TOP.y + TOP.thickness / 2 + EXTRUSION;
  const start: readonly Vec3[] = [
    [0, -0.001, -0.008],
    [0.005, 0.005, -0.008],
    [0.013, 0.004, -0.011],
  ];
  s.finish(CABLE);
  for (const out of [-1, 1]) {
    const plug = mouth[0] + SERVO.x - 0.02;
    s.cable(
      [
        ...start,
        [0.016, beam + 0.0014, out * 0.02],
        [0.013, beam + 0.0008, out * (BEAM_Z + 0.006)],
        [plug + 0.004, beam - 0.017, out * (BEAM_Z + 0.012)],
        [plug - 0.004, mouth[1] + TOP.y - 0.012, out * SERVO.z],
        [plug + 0.002, mouth[1] + TOP.y - 0.013, out * SERVO.z],
      ],
      0.0013,
      24,
    );
  }
  const motor = FRONT_PLATE.motor;
  s.cable(
    [
      ...start,
      [0.02, beam + 0.001, -BEAM_Z + 0.004],
      [0.04, beam + 0.0012, -BEAM_Z],
      [mouth[0] + FRONT_PLATE.x + 0.004, beam + 0.0045, -BEAM_Z],
      [mouth[0] + motor[0], mouth[1] + motor[1] + 0.066, motor[2]],
      [mouth[0] + motor[0], mouth[1] + motor[1] + 0.06, motor[2]],
    ],
    0.0016,
    30,
  );
}

export const buildRollerTube: RobotBuilder = (robot, team) => ({
  parts: {
    frame: drawLiftFrame(robot, team),
    ...drawBars(robot),
    tube: tube(robot),
    'arm-left': drawArm(robot, 'arm-left'),
    'arm-right': drawArm(robot, 'arm-right'),
    'roller-left': drawRoller(robot, 'roller-left'),
    'roller-right': drawRoller(robot, 'roller-right'),
  },
  wheels: drawWheels(robot),
});
