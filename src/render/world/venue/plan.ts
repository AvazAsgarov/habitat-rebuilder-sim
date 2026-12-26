/**
 * Where everything stands in the hall on the day of a match, in metres from the middle of the field.
 * The drivers are at +z. Behind the containers the floor stays free, so that a piece never has
 * anything but plain wood behind it from the places of the drivers.
 */
import { fromAxisAngle, rotate, type Vec3 } from '../../../shared/math';
import { TEAMS } from '../../../spec/field';
import { driverEye } from '../../cameras';
import { Casting, type Person } from './crowd';
import {
  bag,
  banner,
  barrier,
  boardStand,
  chair,
  judgesTable,
  laptop,
  openRobot,
  STEP,
  table,
  TEAM_TINTS,
  toolbox,
  tools,
  tribune,
} from './furniture';
import { SEAT, TABLE, type PoseId } from './poses';
import type { Sculpt } from '../../shade/sculpt';
import type { Spot } from './ground-shade';

/** A thing with a place in the hall. `facing` is 0 towards the drivers. */
export interface Thing {
  readonly draw: (sculpt: Sculpt) => void;
  /** Things that look the same are drawn once. */
  readonly name: string;
  readonly at: Vec3;
  readonly facing: number;
  /** The place on the floor of the group that it belongs to: a laptop leaves with its table. */
  readonly home: readonly [x: number, z: number];
}

export interface Scene {
  readonly things: readonly Thing[];
  readonly people: readonly Person[];
  readonly spots: readonly Spot[];
}

const RIGHT = Math.PI / 2;
const LEFT = -Math.PI / 2;
const BACK = Math.PI;

/** Collects one part of the hall. */
class Corner implements Scene {
  readonly things: Thing[] = [];
  readonly people: Person[] = [];
  readonly spots: Spot[] = [];
  private frame = { at: [0, 0, 0] as Vec3, facing: 0 };

  constructor(readonly cast: Casting) {}

  /** Puts a group round this place: what `fill` says is seen from there. */
  group(at: Vec3, facing: number, fill: () => void): this {
    const before = this.frame;
    this.frame = { at, facing };
    fill();
    this.frame = before;
    return this;
  }

  thing(name: string, draw: Thing['draw'], at: Vec3 = [0, 0, 0], turn = 0): this {
    const { at: home, facing } = this.frame;
    this.things.push({
      ...{ name, draw, at: this.place(at), facing: facing + turn },
      home: [home[0], home[2]],
    });
    return this;
  }

  shade(
    at: readonly [number, number],
    size: readonly [number, number],
    blur: number,
    strength: number,
    turn = 0,
  ): this {
    const [x, , z] = this.place([at[0], 0, at[1]]);
    const [width, depth] = size;
    const { at: home, facing } = this.frame;
    this.spots.push({
      ...{ x, z, width, depth, turn: facing + turn, blur, strength },
      home: [home[0], home[2]],
    });
    return this;
  }

  /** Somebody in one of these poses who looks this way, seen from the place of the group. */
  person(
    at: Vec3,
    turn: number,
    poses: readonly PoseId[],
    more: Pick<Person, 'isStaff' | 'team'> = {},
  ): this {
    const { cast } = this;
    const [place, facing] = [this.place(at), this.frame.facing + turn];
    const [model, height] = [cast.find(poses), cast.between(1.52, 1.84)];
    this.people.push({ at: place, facing, model, height, ...more });
    if (at[1] > 0) return this;
    const [x, , z] = place;
    this.spots.push({
      ...{ x, z, width: 0.16, depth: 0.1, turn: facing, blur: 0.3, strength: 0.5 },
      home: [x, z],
      ...(more.team ? { team: more.team } : {}),
    });
    return this;
  }

  private place(at: Vec3): Vec3 {
    const { at: home, facing } = this.frame;
    const [x, y, z] = rotate(fromAxisAngle([0, 1, 0], facing), at);
    return [home[0] + x, home[1] + y, home[2] + z];
  }
}

/** The table of the referee. */
const JUDGES = { at: [3.05, 0, -0.9] as Vec3, facing: LEFT };
/** How people stand who only watch. */
const STANDING = ['waits', 'folds', 'rests', 'films'] as const;

/** Metres from the middle of the field to the barriers at the back and at the sides. */
export const RING = { back: 3.5, left: 4.1, right: 4.5, front: 2.1 } as const;

/** The scoreboard stands behind those who watch, and shows its light above their heads. */
export const BOARD_PLACE: Vec3 = [0.2, 0, -5.7];

/** The barriers, the table of the referee and the scoreboard: they stand there in every match. */
export function ringOf(): Scene {
  const { back, left, right, front } = RING;
  const corner = new Corner(new Casting(1));
  const line = (at: Vec3, facing: number, width: number, spans: number): void => {
    corner.group(at, facing, () => {
      corner.thing(`barrier ${width}`, (s) => barrier(width, spans, s));
      for (let i = 0; i <= spans; i++) {
        corner.shade([(i / spans - 0.5) * width, 0], [0.24, 0.24], 0.12, 0.45);
      }
    });
  };
  line([(right - left) / 2, 0, -back], 0, left + right, 5);
  line([-left, 0, (front - back) / 2 + 0.05], RIGHT, front + back - 0.1, 3);
  line([right, 0, (front - back) / 2 + 0.05], RIGHT, front + back - 0.1, 3);
  corner.group(JUDGES.at, JUDGES.facing, () => {
    corner.thing('judges', judgesTable).thing('chair', chair, [-0.3, 0, -0.62]);
    corner.shade([0, 0], [1.4, 0.5], 0.22, 0.62).shade([-0.3, -0.62], [0.36, 0.36], 0.18, 0.4);
  });
  corner.group(BOARD_PLACE, 0, () => {
    corner.thing('board', boardStand);
    for (const x of [-0.85, 0.85]) corner.shade([x, -0.1], [0.05, 1], 0.14, 0.45);
  });
  return corner;
}

/** Who watches from behind the barriers, and those who work at the field. */
export function watchersOf(): Scene {
  const corner = new Corner(new Casting(7));
  const { left, right } = RING;
  // Groups with air between them, never an even row.
  const behind: readonly (readonly [x: number, z: number, turn: number])[] = [
    [-3.55, -4.15, 0.35],
    [-3.0, -4.05, 0.1],
    [-2.62, -4.55, 0.25],
    [-1.35, -4.0, 0.12],
    [-0.8, -4.2, -0.2],
    [0.62, -4.1, 0.1],
    [1.12, -3.98, -0.1],
    [1.42, -4.6, -0.05],
    [2.75, -4.02, -0.3],
    [3.28, -4.22, -0.1],
    [3.95, -4.1, -0.55],
  ];
  for (const [x, z, turn] of behind) {
    corner.person([x, 0, z], turn, STANDING);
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
