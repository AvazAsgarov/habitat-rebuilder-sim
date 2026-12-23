/**
 * Class Bot Plus as a team would build it: a frame of 15 mm extrusion, chains to the wheels, two
 * uprights with a geared arm, and a claw that slides on a rail. The places of all big parts come
 * from the robot definition; this file only adds what a collider does not show.
 */
import type { BufferGeometry } from 'three';
import { fromAxisAngle, type Vec3 } from '../../shared/math';
import type { RobotDefinition } from '../../robots/types';
import {
  TEAM_COLOR,
  ALUMINIUM,
  BLACK_PART,
  CHARCOAL,
  NYLON,
  ORANGE,
  PAD,
  STEEL,
} from '../shade/palette';
import { roundedRect, Sculpt } from '../shade/sculpt';
import {
  battery,
  bearing,
  bolt,
  bracket,
  chain,
  controlHub,
  coreHexMotor,
  driveMotor,
  EXTRUSION,
  extrusion,
  gear,
  grid,
  holes,
  plate,
  servo,
  shaft,
  wheelLook,
} from './kit';
import type { RobotBuilder } from './types';

const HALF = EXTRUSION / 2;
const Z_AXIS: Vec3 = [0, 0, 1];
const FLAT = fromAxisAngle([1, 0, 0], -Math.PI / 2);
const CABLE = { color: 0x17181a, roughness: 0.55 } as const;
const CABLE_RED = { color: 0xb3161c, roughness: 0.5 } as const;

const partOf = (robot: RobotDefinition, id: string) => {
  const part = robot.parts.find((candidate) => candidate.id === id);
  if (!part) throw new Error(`${robot.id} has no part ${id}`);
  return part;
};

/** Middle and size of one box collider. */
function boxOf(robot: RobotDefinition, id: string, index: number): { at: Vec3; size: Vec3 } {
  const collider = partOf(robot, id).colliders[index];
  if (collider?.shape.type !== 'box') throw new Error(`${robot.id} ${id} ${index} is not a box`);
  return { at: collider.at, size: collider.shape.size };
}

/** Sizes of the arm drive: 45 and 125 teeth of module 0.8. */
const SMALL_GEAR = 45;
const LARGE_GEAR = 125;
const GEAR_DISTANCE = ((SMALL_GEAR + LARGE_GEAR) * 0.0008) / 2;
const GEAR_Z = 0.0235;

function frame(robot: RobotDefinition, team: 'blue' | 'red'): BufferGeometry {
  const s = new Sculpt();
  const deck = boxOf(robot, 'frame', 0);
  const box = boxOf(robot, 'frame', 1);
  const tower = boxOf(robot, 'frame', 2);
  const pivot = partOf(robot, 'arm').at;
  const [length, height, width] = deck.size;
  const under = deck.at[1] - height / 2;
  const top = deck.at[1] + height / 2;
  const rail = under + HALF;
  const side = width / 2 - HALF;
  const end = length / 2 - HALF;

  // Two long rails, five cross rails, corner brackets on top.
  for (const z of [-side, side]) extrusion(s, length, [0, rail, z], 'x');
  for (const x of [-end, -0.095, tower.at[0], 0.1, end]) {
    extrusion(s, width - 2 * EXTRUSION, [x, rail, 0], 'z');
  }
  for (const [x, sx] of [
    [-end, 1],
    [end, -1],
  ] as const) {
    for (const sz of [-1, 1]) {
      s.within([x, rail + HALF + 0.0015, sz * side], FLAT, () => {
        // In the bracket's frame x stays forward and y points to the left.
        const turn = sx === 1 ? (sz === 1 ? 0 : -Math.PI / 2) : sz === 1 ? Math.PI / 2 : Math.PI;
        s.within([0, 0, 0], fromAxisAngle(Z_AXIS, turn), () => bracket(s));
      });
    }
  }

  // Axles in bearing blocks, chains outside the rails, one motor per side.
  const wheels = robot.wheels;
  const axleY = wheels[0]!.at[1];
  const motor: readonly [number, number] = [0.062, deck.at[1] + 0.001];
  // The chains of the front and the rear wheels run next to each other.
  const chainFront = side + 0.0125;
  const chainRear = side + 0.0195;
  for (const wheel of wheels) {
    const out = Math.sign(wheel.at[2]);
    const middle = Math.abs(wheel.at[2]);
    const tip = middle + 0.0145;
    shaft(s, 0.085, [wheel.at[0], axleY, out * (tip - 0.0425)]);
    for (const z of [out * side, out * (side - 0.026)]) {
      s.within([wheel.at[0], axleY, z], null, () => bearing(s, under - axleY));
    }
    // A spacer fills the shaft from the sprocket to the wheel.
    const from = (wheel.at[0] > 0 ? chainFront : chainRear) + 0.005;
    const to = middle - wheel.width / 2 + 0.001;
    s.finish(NYLON).cylinder(
      0.0062,
      to - from,
      [wheel.at[0], axleY, (out * (from + to)) / 2],
      'z',
      14,
    );
    // A narrow wheel leaves room for a clamping collar at the end of the shaft.
    const outside = middle + wheel.width / 2;
    if (tip - outside > 0.006) {
      s.finish(CHARCOAL).cylinder(
        0.0068,
        0.005,
        [wheel.at[0], axleY, out * (outside + 0.0028)],
        'z',
        18,
      );
    }
  }
  for (const out of [-1, 1] as const) {
    const front = Math.max(...wheels.map((wheel) => wheel.at[0]));
    chain(s, motor, [front, axleY], 0.0125, out * chainFront);
    chain(s, [-front, axleY], motor, 0.0125, out * chainRear);
    s.within(
      [motor[0], motor[1], out * (side - HALF - 0.001)],
      out === 1 ? null : fromAxisAngle([0, 1, 0], Math.PI),
      () => driveMotor(s),
    );
    shaft(s, 0.03, [motor[0], motor[1], out * (side + 0.01)]);
    // Plate that holds the motor on the rail.
    s.within([motor[0], deck.at[1] + 0.003, out * (side + HALF - 0.001)], null, () => {
      s.finish(ALUMINIUM).prism(roundedRect(0.05, 0.039, 0.005, 3), 0.002);
      for (const x of [-0.019, 0.019]) {
        for (const y of [-0.014, 0.014]) bolt(s, [x, y, out * 0.001], 'z', out);
      }
    });
  }

  // Deck plate on spacers with the Control Hub and the battery.
  const deckWidth = box.size[2];
  const deckLength = box.size[0];
  const boxBottom = box.at[1] - box.size[1] / 2;
  s.within([box.at[0], boxBottom - 0.0015, 0], FLAT, () => {
    plate(
      s,
      deckLength,
      deckWidth,
      0.003,
      BLACK_PART,
      grid(deckLength - 0.012, deckWidth - 0.012, 0.0095),
    );
  });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const at: Vec3 = [box.at[0] + x * (deckLength / 2 - 0.0075), 0, z * (deckWidth / 2 - 0.012)];
      s.finish(STEEL).cylinder(
        0.0032,
        top - under - EXTRUSION - 0.002,
        [at[0], (under + EXTRUSION + top) / 2, at[2]],
        'y',
        10,
      );
      bolt(s, [at[0], boxBottom, at[2]], 'y');
    }
  }
  s.within([box.at[0] + 0.003, boxBottom + 0.003, -0.0425], null, () => controlHub(s));
  s.within([box.at[0] + 0.004, boxBottom, 0.0545], null, () => battery(s));

  // Team plates around the electronics.
  const flag = { color: TEAM_COLOR[team], roughness: 0.38 } as const;
  const flagHeight = 0.044;
  const flagY = boxBottom + flagHeight / 2 + 0.006;
  const back = box.at[0] - deckLength / 2;
  s.within([back - 0.001, flagY, 0], fromAxisAngle([0, 1, 0], Math.PI / 2), () => {
    s.finish(flag).prism(roundedRect(deckWidth - 0.004, flagHeight, 0.006, 4), 0.0022);
    for (const x of [-1, 1]) {
      bolt(s, [x * (deckWidth / 2 - 0.012), 0.012, -0.0011], 'z', -1);
      bolt(s, [x * (deckWidth / 2 - 0.012), -0.012, -0.0011], 'z', -1);
    }
  });
  for (const z of [-1, 1] as const) {
    s.within([box.at[0], flagY, z * (deckWidth / 2)], null, () => {
      s.finish(flag).prism(roundedRect(deckLength * 0.86, flagHeight, 0.006, 4), 0.0022);
      for (const x of [-1, 1]) bolt(s, [x * deckLength * 0.37, 0, z * 0.0011], 'z', z);
    });
  }

  // Tower: two uprights with gussets, bearing plates at the pivot, arm motor in between.
  const towerBottom = tower.at[1] - tower.size[1] / 2;
  const towerTop = tower.at[1] + tower.size[1] / 2;
  const upright = tower.size[2] / 2 - HALF;
  for (const z of [-1, 1] as const) {
    const foot = under + EXTRUSION;
    extrusion(s, towerTop - foot, [tower.at[0], (towerTop + foot) / 2, z * upright], 'y');
    const outside = z * (upright + HALF + 0.0015);
    s.within(
      [tower.at[0], foot + 0.008, outside],
      z === 1 ? null : fromAxisAngle([0, 1, 0], Math.PI),
      () => {
        s.finish(BLACK_PART).prism(
          [
            [-0.024, -0.02],
            [0.024, -0.02],
            [0.024, -0.008],
            [0.0075, 0.03],
            [-0.0075, 0.03],
            [-0.024, -0.008],
          ],
          0.003,
        );
        for (const [x, y] of [
          [-0.017, -0.013],
          [0.017, -0.013],
          [0, 0.006],
          [0, 0.022],
        ] as const) {
          bolt(s, [x, y, 0.0015], 'z');
        }
      },
    );
    s.within(
      [pivot[0], pivot[1], outside],
      z === 1 ? null : fromAxisAngle([0, 1, 0], Math.PI),
      () => {
        s.finish(BLACK_PART).prism(roundedRect(0.024, 0.036, 0.005, 3), 0.003);
        s.finish(CHARCOAL).cylinder(0.0082, 0.0045, [0, 0, 0.0008], 'z', 18);
        for (const y of [-0.0135, 0.0135]) bolt(s, [0, y, 0.0015], 'z');
      },
    );
  }
  extrusion(s, 2 * upright - EXTRUSION, [tower.at[0], towerBottom + 0.022, 0], 'z');
  shaft(s, tower.size[2] + 0.012, pivot);
  for (const z of [-1, 1]) {
    s.finish(NYLON).cylinder(
      0.0062,
      0.004,
      [pivot[0], pivot[1], z * (tower.size[2] / 2 + 0.005)],
      'z',
      14,
    );
  }
  const drive: Vec3 = [pivot[0], pivot[1] - GEAR_DISTANCE, 0];
  s.within([drive[0], drive[1], -0.02], null, () => coreHexMotor(s));
  shaft(s, 0.06, [drive[0], drive[1], 0.005]);
  s.within([drive[0], drive[1], GEAR_Z], fromAxisAngle(Z_AXIS, 0.035), () =>
    gear(s, SMALL_GEAR, 0.008),
  );

  // Wires: thick ones to motors and battery, thin ones up the tower.
  const hubTop = boxBottom + 0.018;
  s.finish(CABLE);
  for (const out of [-1, 1]) {
    s.cable(
      [
        [box.at[0] + 0.07, hubTop, -0.03 + out * 0.012],
        [box.at[0] + 0.088, hubTop + 0.004, -0.02 + out * 0.03],
        [box.at[0] + 0.1, top - 0.012, out * 0.05],
        [motor[0] - 0.02, top - 0.018, out * 0.052],
        [motor[0] - 0.004, motor[1] + 0.01, out * 0.045],
      ],
      0.0021,
    );
  }
  s.cable(
    [
      [box.at[0] + 0.069, hubTop, -0.052],
      [box.at[0] + 0.092, hubTop + 0.012, -0.05],
      [tower.at[0] - 0.013, towerBottom + 0.05, -0.034],
      [tower.at[0] - 0.012, drive[1] - 0.05, -0.024],
      [drive[0] - 0.004, drive[1] - 0.064, -0.02],
    ],
    0.0019,
  );
  for (const [k, finish] of [CABLE, CABLE_RED].entries()) {
    s.finish(finish).cable(
      [
        [box.at[0] - 0.061, boxBottom + 0.03, 0.05 + k * 0.005],
        [box.at[0] - 0.074, boxBottom + 0.036, 0.04 + k * 0.004],
        [box.at[0] - 0.073, boxBottom + 0.033, 0.012 + k * 0.004],
        [box.at[0] - 0.06, boxBottom + 0.021, -0.004 + k * 0.004],
      ],
      0.0018,
    );
  }
  // Main switch.
  s.within([box.at[0] + 0.062, boxBottom, 0.018], null, () => {
    s.finish(BLACK_PART).box([0.022, 0.016, 0.018], [0, 0.008, 0], 0.002);
    s.finish(CABLE_RED).box([0.012, 0.003, 0.009], [0, 0.0172, 0], 0.001);
  });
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

export const buildClassBotPlus: RobotBuilder = (robot, team) => {
  const wheels: Record<string, BufferGeometry> = {};
  const looks = new Map<string, BufferGeometry>();
  for (const wheel of robot.wheels) {
    // Wheels that look the same share one geometry.
    const key = [wheel.type, wheel.side, wheel.radius, wheel.width].join(' ');
    let look = looks.get(key);
    if (!look) {
      const s = new Sculpt();
      wheelLook(s, wheel);
      look = s.build({ occlusion: true });
      looks.set(key, look);
    }
    wheels[wheel.id] = look;
  }
  return {
    parts: {
      frame: frame(robot, team),
      arm: arm(robot),
      claw: claw(robot),
      'jaw-left': jaw(robot, 'jaw-left'),
      'jaw-right': jaw(robot, 'jaw-right'),
    },
    wheels,
  };
};
