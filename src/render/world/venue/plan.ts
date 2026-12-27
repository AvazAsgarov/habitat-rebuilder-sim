/**
 * Where everything stands in the hall on the day of a match, in metres from the middle of the field.
 * The drivers are at +z. Behind the containers the floor stays free, so that a piece never has
 * anything but plain wood behind it from the places of the drivers.
 */
import { add, scale, type Vec3 } from '../../../shared/math';
import { TEAMS } from '../../../spec/field';
import { driverEye } from '../../cameras';
import { Corner, type Scene } from './corner';
import { Casting } from './crowd';
import {
  bag,
  banner,
  belt,
  boardStand,
  chair,
  judgesTable,
  laptop,
  openRobot,
  post,
  STEP,
  table,
  TEAM_TINTS,
  toolbox,
  tools,
  tribune,
} from './furniture';
import { SEAT, TABLE } from './poses';

const RIGHT = Math.PI / 2;
const LEFT = -Math.PI / 2;
const BACK = Math.PI;

/** The table of the referee. */
const JUDGES = { at: [3.05, 0, -0.9] as Vec3, facing: LEFT };
/** How people stand who only watch. */
const STANDING = ['waits', 'folds', 'rests', 'films'] as const;

/** Metres from the middle of the field to the barriers at the back and at the sides. */
export const RING = { back: 3.5, left: 4.1, right: 4.5, front: 2.1 } as const;

/**
 * The scoreboard stands before the middle belt at the back, at the height of the eyes. Higher up, a
 * camera that follows the robot hardly ever sees it. Lower down, it would hang into the usual
 * picture of the drivers.
 */
export const BOARD_PLACE: Vec3 = [0.2, 0, -3.38];

/** The barriers, the table of the referee and the scoreboard: they stand there in every match. */
export function ringOf(): Scene {
  const { back, left, right, front } = RING;
  const corner = new Corner(new Casting(1));
  const line = (from: Vec3, step: Vec3, facing: number, belts: number, posts: number): void => {
    const length = Math.hypot(step[0], step[2]);
    for (let i = 0; i < Math.max(belts, posts); i++) {
      if (i < posts) {
        corner.group(add(from, scale(step, i)), 0, () => {
          corner.thing('post', post).shade([0, 0], [0.24, 0.24], 0.12, 0.45);
        });
      }
      if (i >= belts) continue;
      corner.group(add(from, scale(step, i + 0.5)), facing, () => {
        corner.line(`belt ${length}`, belt(length));
      });
    }
  };
  line([-left, 0, -back], [(left + right) / 5, 0, 0], 0, 5, 6);
  // The belts at the sides begin at the corner posts of the back.
  for (const x of [-left, right]) {
    line([x, 0, front], [0, 0, -(front + back) / 3], RIGHT, 3, 3);
  }
  corner.group(JUDGES.at, JUDGES.facing, () => {
    corner.thing('judges', judgesTable).thing('chair', chair, [-0.3, 0, -0.62]);
    corner.shade([0, 0], [1.4, 0.5], 0.22, 0.62).shade([-0.3, -0.62], [0.36, 0.36], 0.18, 0.4);
  });
  corner.group(BOARD_PLACE, 0, () => {
    corner.thing('board', boardStand);
    for (const x of [-0.6, 0.6]) corner.shade([x, -0.04], [0.05, 0.56], 0.14, 0.45);
  });
  return corner;
}

/** Who watches from behind the barriers, and those who work at the field. */
export function watchersOf(): Scene {
  const corner = new Corner(new Casting(7));
  const { left, right } = RING;
  // Groups with air between them, never an even row, and nobody behind the scoreboard.
  const behind: readonly (readonly [x: number, z: number, turn: number])[] = [
    [-3.55, -4.45, 0.35],
    [-2.62, -4.75, 0.25],
    [-1.3, -4.6, 0.2],
    [1.5, -4.62, -0.15],
    [3.0, -4.7, -0.2],
    [3.95, -4.3, -0.55],
  ];
  for (const [x, z, turn] of behind) {
    corner.person([x, 0, z], turn, STANDING);
  }
  // The younger ones sit on the floor before them. The usual picture of the drivers ends about where
  // their heads are, so of all people here they are the ones whom a driver sees.
  for (const [x, z, turn] of [
    [-3.0, -3.98, 0.3],
    [-2.3, -3.92, 0.15],
    [-1.66, -4.02, 0.3],
    [1.5, -3.95, -0.25],
    [2.15, -4.02, -0.1],
    [2.85, -3.92, -0.35],
  ] as const) {
    corner.person([x, 0, z], turn, ['sitsLow'], { isChild: true });
  }
  for (const [z, off, turn] of [
    [-2.3, 0.5, 0],
    [-1.75, 0.62, 0.3],
    [0.3, 0.48, 0.1],
    [0.85, 0.66, -0.25],
  ] as const) {
    corner.person([-left - off, 0, z], RIGHT + turn, STANDING);
  }
  for (const [z, off, turn] of [
    [0.75, 0.5, -0.1],
    [1.3, 0.6, 0.2],
    [-2.6, 0.55, 0.15],
  ] as const) {
    corner.person([right + off, 0, z], LEFT + turn, STANDING);
  }
  const staff = { isStaff: true } as const;
  corner.group(JUDGES.at, JUDGES.facing, () => {
    corner.person([-0.3, 0, -0.62], 0, ['types'], staff);
  });
  corner.person([-3.35, 0, -2.7], RIGHT - 0.75, ['folds'], staff);
  for (const team of TEAMS) {
    const [x, , z] = driverEye(team);
    corner.person([x, 0, z], BACK, ['drives'], { team });
  }
  return corner;
}

/** Tables of the other teams, along both sides and behind the drivers. The banner is at this side. */
const PITS = [
  { x: -7.4, z: -4.4, facing: RIGHT, side: 1 },
  { x: -7.6, z: -0.4, facing: RIGHT, side: 1 },
  { x: -7.4, z: 3.6, facing: RIGHT, side: 1 },
  { x: 8.3, z: -3.2, facing: LEFT, side: -1 },
  { x: 8.5, z: 1, facing: LEFT, side: -1 },
  { x: 8.3, z: 5.2, facing: LEFT, side: -1 },
  { x: -2.6, z: 8.2, facing: BACK, side: 1 },
  { x: 2.4, z: 8.4, facing: BACK, side: -1 },
] as const;

/** The place of one team: a table with a robot under work, a banner and a few bags. */
function pit(corner: Corner, team: number): void {
  const side = PITS[team]!.side;
  const tint = TEAM_TINTS[team % TEAM_TINTS.length]!;
  corner.thing('table', (s) => table(1.7, 0.72, s)).shade([0, 0], [1.6, 0.6], 0.3, 0.42);
  corner.thing('robot', openRobot, [0.42 * side, TABLE, 0.02], 0.7 + team);
  corner.thing('laptop', laptop, [-0.42 * side, TABLE, -0.06], BACK + 0.2 * side);
  corner.thing('tools', tools, [-0.05 * side, TABLE, 0.14], team);
  corner.thing('toolbox', toolbox, [-0.98 * side, 0, 0.24], 0.3 * side);
  corner.shade([-0.98 * side, 0.24], [0.38, 0.16], 0.12, 0.5, 0.3 * side);
  corner.thing(`banner ${tint}`, banner(tint), [1.45 * side, 0, -0.62], -0.12 * side);
  corner.shade([1.45 * side, -0.62], [0.82, 0.08], 0.16, 0.5, -0.12 * side);
  corner.thing('chair', chair, [-0.42 * side, 0, -0.78]);
  corner.shade([-0.42 * side, -0.78], [0.36, 0.36], 0.18, 0.36);
  const tone = [0x59636d, 0x7b7468, 0x4d5560][team % 3]!;
  corner.thing(`bag ${tone}`, bag(tone), [0.62 * side, 0, -0.34], 0.4 * side);
  corner.shade([0.62 * side, -0.34], [0.26, 0.16], 0.12, 0.5, 0.4 * side);
}

/** One at the computer, one at the robot, and in some teams one who only looks. */
function crew(corner: Corner, team: number): void {
  const side = PITS[team]!.side;
  corner.person([-0.42 * side, 0, -0.74], 0, ['types']);
  corner.person([0.42 * side, 0, -0.78], 0.08, ['mends']);
  if (team % 3 !== 1) corner.person([0.98 * side, 0, 0.72], BACK + 0.35 * side, ['rests', 'folds']);
}

const atPits = (seed: number, fill: (corner: Corner, team: number) => void): Scene => {
  const corner = new Corner(new Casting(seed));
  PITS.forEach(({ x, z, facing }, team) => {
    corner.group([x, 0, z], facing, () => fill(corner, team));
  });
  return corner;
};
export const pitsOf = (): Scene => atPits(23, pit);
export const crewsOf = (): Scene => atPits(29, crew);

/** The steps to sit on, at the back wall. */
const STEPS = { at: [0.6, 0, -7.05] as Vec3, width: 9 };
/** Where somebody sits, along the steps, from the lowest one up. */
const SEATS = [
  [-3.9, -3.3, -1.2, 0.5, 1.1, 3.4],
  [-3.4, -1.7, -1.1, 0.2, 2.2, 2.8, 4],
  [-2.6, -2, 0.8, 1.5, 3.2],
] as const;

export function stepsOf(): Scene {
  const corner = new Corner(new Casting(41));
  const { at, width } = STEPS;
  const depth = STEP.count * STEP.run;
  return corner.group(at, 0, () => {
    corner.thing('steps', (s) => tribune(width, s));
    corner.shade([0, -depth / 2], [width, depth], 0.35, 0.6);
  });
}

export function sittersOf(): Scene {
  const corner = new Corner(new Casting(43));
  return corner.group(STEPS.at, 0, () => {
    SEATS.forEach((row, i) => {
      for (const x of row) {
        const seat: Vec3 = [x, STEP.rise * (i + 1) + 0.04 - SEAT, -STEP.run * i - 0.2];
        corner.person(seat, corner.cast.between(-0.12, 0.12), ['sits', 'sitsForward']);
      }
    });
  });
}
