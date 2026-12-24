/**
 * Class Bot Plus as a team would build it: a geared arm on the shared chassis, and a claw that
 * slides on a rail. The places of all big parts come from the robot definition; this file only adds
 * what a collider does not show.
 */
import type { BufferGeometry } from 'three';
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import type { RobotDefinition } from '../../robots/types';
import type { Team } from '../../spec/field';
import { ALUMINIUM, BLACK_PART, CABLE, CHARCOAL, ORANGE, PAD, STEEL } from '../shade/palette';
import { roundedRect, Sculpt } from '../shade/sculpt';
import { chassisOf, drawChassis, drawTower, drawWheels } from './chassis';
import { boxOf, partOf } from './colliders';
import {
  bolt,
  coreHexMotor,
  EXTRUSION,
  extrusion,
  gear,
  grid,
  holes,
  plate,
  servo,
  shaft,
} from './kit';
import type { RobotBuilder } from './types';

const HALF = EXTRUSION / 2;
const FLAT = fromAxisAngle([1, 0, 0], -Math.PI / 2);

/** Sizes of the arm drive: 45 and 125 teeth of module 0.8. */
const SMALL_GEAR = 45;
const LARGE_GEAR = 125;
const GEAR_DISTANCE = ((SMALL_GEAR + LARGE_GEAR) * 0.0008) / 2;
const GEAR_Z = 0.0235;

function frame(robot: RobotDefinition, team: Team): BufferGeometry {
  const s = new Sculpt();
  const chassis = chassisOf(robot);
  const pivot = partOf(robot, 'arm').at;
  drawChassis(s, robot, team);
  drawTower(s, chassis, [pivot]);

  // The arm's motor hangs between the uprights.
  const drive: Vec3 = [pivot[0], pivot[1] - GEAR_DISTANCE, 0];
  s.within([drive[0], drive[1], -0.02], null, () => coreHexMotor(s));
  shaft(s, 0.06, [drive[0], drive[1], 0.005]);
  s.within([drive[0], drive[1], GEAR_Z], fromAxisAngle([0, 0, 1], 0.035), () =>
    gear(s, SMALL_GEAR, 0.008),
  );
  const { electronics, tower, top, shelf } = chassis;
  s.finish(CABLE).cable(
    [
      [electronics.at[0] + 0.069, shelf + 0.018, -0.052],
      [electronics.at[0] + 0.092, shelf + 0.03, -0.05],
      [tower.at[0] - 0.013, top + 0.05, -0.034],
      [tower.at[0] - 0.012, drive[1] - 0.05, -0.024],
      [drive[0] - 0.004, drive[1] - 0.064, -0.02],
    ],
    0.0019,
  );
  return s.build({ occlusion: true, floor: 0 });
}

function arm(robot: RobotDefinition): BufferGeometry {
  const s = new Sculpt();
  const beam = boxOf(robot, 'arm', 0);
  const length = beam.size[0];
  // Two extrusions on top of each other, open at the wrist.
  const [from, to] = [-0.012, length - 0.016];
  for (const y of [-HALF, HALF]) extrusion(s, to - from, [(from + to) / 2, y, 0], 'x');
  s.within([0, 0, GEAR_Z], null, () => gear(s, LARGE_GEAR, 0.008));
  for (const x of [0.018, 0.034]) {
    for (const y of [-HALF, HALF]) {
      s.finish(CHARCOAL).cylinder(0.0032, 0.012, [x, y, HALF + 0.006], 'z', 10);
      bolt(s, [x, y, GEAR_Z + 0.004], 'z');
    }
  }
  // Black splice plates and the wrist fork.
  for (const z of [-1, 1] as const) {
    s.within([to - 0.006, 0, z * (HALF + 0.0015)], null, () => {
      s.finish(BLACK_PART).prism(roundedRect(0.062, beam.size[1], 0.006, 4), 0.003);
      holes(s, grid(0.05, 0.016, 0.008), 0.003);
      for (const x of [-0.024, -0.008]) {
        for (const y of [-HALF, HALF]) bolt(s, [x, y, z * 0.0015], 'z', z);
      }
    });
    s.within([0.075, 0, z * (HALF + 0.001)], null, () => {
      s.finish(BLACK_PART).prism(roundedRect(0.04, beam.size[1], 0.004, 3), 0.002);
      for (const x of [-0.012, 0.012]) {
        for (const y of [-HALF, HALF]) bolt(s, [x, y, z * 0.001], 'z', z);
      }
    });
  }
  // Wrist servo beside the beam, turning the claw through a small gear pair.
  s.within([length - 0.052, 0.001, -0.0235], fromAxisAngle([1, 0, 0], -Math.PI / 2), () =>
    servo(s),
  );
  s.finish(CHARCOAL).cylinder(0.0095, 0.003, [length - 0.042, 0.001, -0.0475], 'z', 18);
  s.finish(STEEL).box([0.046, 0.005, 0.0016], [length - 0.021, 0.001, -0.0495], 0.0006);
  shaft(s, 0.096, [length, 0, -0.004]);
  s.finish(CHARCOAL).cylinder(0.0075, 0.006, [length, 0, -0.0485], 'z', 16);
  // Servo wires tied to the beam.
  s.finish(CABLE).cable(
    [
      [length - 0.075, 0.004, -0.02],
      [length - 0.095, beam.size[1] / 2 + 0.0016, -0.006],
      [0.15, beam.size[1] / 2 + 0.0018, 0.0015],
      [0.06, beam.size[1] / 2 + 0.0016, -0.0015],
      [0.0, beam.size[1] / 2 + 0.004, -0.006],
      [-0.016, 0.002, -0.012],
    ],
    0.0016,
    30,
  );
  s.finish(BLACK_PART);
  for (const x of [0.055, 0.115, 0.165]) {
    s.box([0.0025, beam.size[1] + 0.0052, EXTRUSION + 0.0014], [x, 0.0012, 0], 0.0006);
  }
  return s.build({ occlusion: true });
}

function claw(robot: RobotDefinition): BufferGeometry {
  const s = new Sculpt();
  const body = boxOf(robot, 'claw', 0);
  const [depth, height, width] = body.size;
  const bottom = body.at[1] - height / 2;
  const rail = bottom + HALF;
  // The rail the fingers slide on, and a fork up to the wrist shaft.
  extrusion(s, width, [0.004, rail, 0], 'z');
  s.finish(BLACK_PART);
  for (const z of [-1, 1])
    s.box(
      [EXTRUSION + 0.001, EXTRUSION + 0.001, 0.003],
      [0.004, rail, z * (width / 2 + 0.0005)],
      0.001,
    );
  for (const z of [-1, 1] as const) {
    s.within([0.001, -0.004, z * 0.0145], null, () => {
      s.finish(ALUMINIUM).prism(roundedRect(0.024, 0.032, 0.006, 4), 0.0025);
      bolt(s, [0.003, -0.0085, z * 0.00125], 'z', z);
    });
    s.finish(CHARCOAL).cylinder(0.0068, 0.004, [0, 0, z * 0.0178], 'z', 16);
  }
  s.within([0.004, bottom + EXTRUSION + 0.001, 0], FLAT, () => {
    plate(s, 0.03, 0.074, 0.002, BLACK_PART, grid(0.018, 0.064, 0.008));
  });
  // Claw servo in front, with the gear that moves both fingers.
  s.within([depth / 2 + 0.0035, rail + 0.011, 0], fromAxisAngle([0, 0, 1], -Math.PI / 2), () => {
    s.within([0, 0, 0], fromAxisAngle([0, 1, 0], Math.PI / 2), () => servo(s));
  });
  s.within([depth / 2 + 0.0265, rail + 0.011, -0.01], fromAxisAngle([0, 1, 0], Math.PI / 2), () => {
    gear(s, 24, 0.004, ORANGE);
  });
  return s.build({ occlusion: true });
}

function jaw(robot: RobotDefinition, id: string): BufferGeometry {
  const s = new Sculpt();
  const part = partOf(robot, id);
  const out = id.endsWith('left') ? -1 : 1;
  const finger = part.colliders[2]!;
  if (finger.shape.type !== 'box') throw new Error(`${id} has no finger`);
  const [width, length, thickness] = finger.shape.size;
  // Finger plate with a wider shoulder at the slider.
  s.within(finger.at, null, () => {
    s.finish(ALUMINIUM).prism(
      [
        [-width / 2, -length / 2],
        [width / 2, -length / 2],
        [width / 2, length / 2 - 0.026],
        [width / 2 + 0.004, length / 2 - 0.018],
        [width / 2 + 0.004, length / 2],
        [-width / 2 - 0.004, length / 2],
        [-width / 2 - 0.004, length / 2 - 0.018],
        [-width / 2, length / 2 - 0.026],
      ],
      thickness * 0.6,
      { divisions: 3 },
    );
    holes(
      s,
      Array.from({ length: 11 }, (_, i) => [0, -length / 2 + 0.012 + i * 0.008] as const),
      thickness * 0.6,
      0.0021,
    );
    for (const x of [-0.008, 0.008])
      bolt(s, [x, length / 2 - 0.008, out * thickness * 0.3], 'z', out as 1 | -1);
  });
  // Slider block around the rail.
  const top = finger.at[1] + length / 2;
  s.finish(ORANGE).box([0.026, 0.019, 0.013], [0.004, top - 0.0055, out * 0.0095], 0.0018);
  s.finish(BLACK_PART).box([0.0275, 0.004, 0.0135], [0.004, top - 0.0135, out * 0.0095], 0.001);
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

export const buildClassBotPlus: RobotBuilder = (robot, team) => ({
  parts: {
    frame: frame(robot, team),
    arm: arm(robot),
    claw: claw(robot),
    'jaw-left': jaw(robot, 'jaw-left'),
    'jaw-right': jaw(robot, 'jaw-right'),
  },
  wheels: drawWheels(robot),
});
