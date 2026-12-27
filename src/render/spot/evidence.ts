/**
 * What the referee saw at the decision of a scene: which things stand out in the picture, and the
 * exact spots where they touch. It works them out from the picture alone, like a person would.
 */
import type { Clip } from '../../modes/clips';
import { CLOSED, depthIn } from '../../rules/zones';
import { add, length, scale, sub, type Vec2, type Vec3 } from '../../shared/math';
import type { WorldSetup } from '../../sim/types';
import {
  CONTAINER_SPOTS,
  FIELD_SIZE,
  otherTeam,
  PLAN,
  rectToWorld,
  type Team,
} from '../../spec/field';
import type { Extent } from './fit';
import { BINS, pointsOn, type RobotSolids, type Solid, type Solids } from './solids';
import { nearest, type Touch } from './touch';

export interface Evidence extends Extent {
  /** Things that stand out, as indexes in WorldSetup and in CONTAINER_SPOTS. */
  readonly pieces: readonly number[];
  /** Pieces that others of them touch, and that did nothing wrong themselves. */
  readonly partners: readonly number[];
  readonly robots: readonly number[];
  readonly bins: readonly number[];
  /** There are too many pieces, so the picture counts them. */
  readonly isCounted: boolean;
  /** The robot that holds the counted ones. It stays dark: its hand is not what one has to see. */
  readonly holder: number | null;
  /** The border that a robot crossed, as a line on the floor. */
  readonly border: readonly Vec2[] | null;
  readonly touches: readonly Touch[];
}

type Found = Partial<Omit<Evidence, keyof Extent>> & {
  /** Metres round each of the points below that belong into the picture as well. */
  readonly around: number;
  readonly points: readonly Vec3[];
};

/** Metres. A container is 29 cm long, a robot 40 cm. */
const AROUND = {
  container: 0.17,
  piece: 0.17,
  tree: 0.2,
  load: 0.18,
  robot: 0.32,
  hit: 0.36,
} as const;
/** The picture shows what lies this close together, in metres. */
const TOGETHER = 0.6;
/** Higher than any hand reaches. A piece up there flies, and to show it would make all others tiny. */
const SKY = 2;
/** Things this close still touch for the eye, in metres. */
const TOUCHING = 0.004;
/** A robot this close to a tree that falls has just touched it, in metres. */
const JUST_TOUCHED = 0.006;

export function evidenceOf(clip: Clip, setup: WorldSetup, solids: Solids): Evidence {
  const { around, points, ...found } = find(clip, setup, solids);
  const each = clip.count > 1 ? clip.pieces.map((id) => solids.pieces[id]!.place.position) : [];
  const wanted = [...points, ...each];
  const [first = clip.at ?? ([0, 0, 0] as const)] = wanted;
  // They are counted, or each of them is a penalty.
  const isWhole = found.isCounted === true || clip.count > 1;
  const belongs = (point: Vec3): boolean =>
    isWhole ? point[1] < SKY : length(sub(point, first)) < TOGETHER;
  const shown = wanted.filter(belongs);
  const all = shown.length > 0 ? shown : [first];
  const middle = betweenAll(all);
  return {
    ...{
      pieces: [],
      partners: [],
      robots: [],
      bins: [],
      isCounted: false,
      holder: null,
      border: null,
      touches: [],
    },
    ...found,
    middle,
    whole: isWhole ? all : [],
    around,
    radius: around + Math.max(...all.map((point) => length(sub(point, middle)))),
  };
}

function find(clip: Clip, setup: WorldSetup, solids: Solids): Found {
  const { rule, kind, team } = clip;
  const pieces = [...new Set(clip.pieces)];
  const placeOf = (id: number): Vec3 => solids.pieces[id]!.place.position;
  const own = setup.robots.findIndex((robot) => robot.team === team);
  const ownRobot = (): Found => ({
    ...{ robots: [own], points: [middleOfRobot(solids.robots[own]!)], around: AROUND.robot },
  });
  switch (rule) {
    case 'P-WALL': {
      const bins = pieces.map((id) => containerNear(placeOf(id)));
      const touches = stillTouching(
        pieces.map((id, i) => nearest([solids.pieces[id]!], [BINS[bins[i]!]!])!),
      );
      return {
        pieces,
        bins,
        touches,
        points: touches.map(({ at }) => at),
        around: AROUND.container,
      };
    }
    case 'P-TREE': {
      const pairs = pairsOf(clip.pieces);
      const touches = stillTouching(
        pairs.map(([a, b]) => nearest([solids.pieces[a]!], [solids.pieces[b]!])!),
      );
      const own = new Set(pairs.map(([a]) => a));
      const partners = pieces.filter((id) => !own.has(id));
      return {
        pieces: [...own],
        partners,
        touches,
        points: touches.map(({ at }) => at),
        around: AROUND.container,
      };
    }
    case 'P-LOOSE': {
      const touches = pieces
        .map((id) => footOf(solids.pieces[id]!))
        .filter(({ gap }) => gap < TOUCHING);
      return { pieces, touches, points: pieces.map(placeOf), around: AROUND.piece };
    }
    case 'P-HELD':
      return { pieces, points: pieces.map(placeOf), around: AROUND.load };
    case 'P-FIELD':
      return { pieces, isCounted: true, points: pieces.map(placeOf), around: AROUND.piece };
    case 'P-CARRY':
      return {
        ...{ pieces, isCounted: true, holder: own },
        ...{ points: pieces.map(placeOf), around: AROUND.load },
      };
    case 'P-CROSS': {
      const side = otherTeam(team);
      const touch = (clip.onBumper ? wheelOn : deepestIn)(side, solids.robots[own]!);
      return {
        ...{ robots: [own], border: borderOf(side), touches: [touch] },
        ...{ points: [touch.at], around: AROUND.robot },
      };
    }
    case 'P-HIT': {
      const [one, other] = solids.robots.map(allOf);
      const touch = one && other ? nearest(one, other) : null;
      if (!touch) break;
      return { robots: [own, 1 - own], touches: [touch], points: [touch.at], around: AROUND.hit };
    }
    case 'P-TOUCH':
      return ownRobot();
  }
  // Nobody has to do anything to take the lead: the other team may have lost points.
  if (pieces.length === 0) return ownRobot();
  const tree: Found = { pieces, points: pieces.map(placeOf), around: AROUND.tree };
  if (kind !== 'fall') return tree;
  return {
    ...tree,
    ...culprit(
      pieces.map((id) => solids.pieces[id]!),
      solids.robots,
    ),
  };
}

/** Of several penalties in one scene, the first ones may be over when the last one is decided. */
function stillTouching(touches: readonly Touch[]): readonly Touch[] {
  const least = Math.min(...touches.map(({ gap }) => gap));
  return touches.filter(({ gap }) => gap <= Math.max(least, TOUCHING));
}

/** The robot that has just touched a tree which falls. */
function culprit(tree: readonly Solid[], robots: readonly RobotSolids[]): Partial<Found> {
  const touches = robots
    .map((robot, i) => ({ robot: i, touch: nearest(allOf(robot), tree, JUST_TOUCHED) }))
    .filter(({ touch }) => touch)
    .sort((a, b) => a.touch!.gap - b.touch!.gap);
  const first = touches[0];
  return first ? { robots: [first.robot], touches: [first.touch!] } : {};
}

const allOf = ({ drivetrain, mechanism }: RobotSolids): Solid[] => [...drivetrain, ...mechanism];

const middleOf = (points: readonly Vec3[]): Vec3 =>
  scale(
    points.reduce((sum, point) => add(sum, point), [0, 0, 0] as Vec3),
    1 / points.length,
  );

/** Between the outermost ones. Many that lie together do not pull it towards them. */
const betweenAll = (points: readonly Vec3[]): Vec3 => {
  const along = (axis: 0 | 1 | 2): number => {
    const values = points.map((point) => point[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  return [along(0), along(1), along(2)];
};

export const middleOfRobot = (robot: RobotSolids): Vec3 =>
  middleOf(allOf(robot).map(({ middle }) => middle));

const pairsOf = (pieces: readonly number[]): [number, number][] =>
  Array.from({ length: Math.floor(pieces.length / 2) }, (_, i) => [
    pieces[2 * i]!,
    pieces[2 * i + 1]!,
  ]);

/** The container next to a piece, as a position in CONTAINER_SPOTS. */
function containerNear([x, , z]: Vec3): number {
  const far = CONTAINER_SPOTS.map(({ position }) => Math.hypot(position[0] - x, position[2] - z));
  return far.indexOf(Math.min(...far));
}

/** Points this much higher than the lowest one still stand on the ground, in metres. */
const LEVEL = 5e-4;

/** Where a piece rests on the ground. */
function footOf(piece: Solid): Touch {
  const points = pointsOn(piece);
  const lowest = Math.min(...points.map(([, y]) => y));
  const foot = middleOf(points.filter(([, y]) => y < lowest + LEVEL));
  return { at: foot, across: [0, 1, 0], gap: lowest };
}

/** Points of a straight edge that are over the border as far as this are equally far, in metres. */
const EVEN = 1e-3;

/** The part of a drivetrain that is farthest inside the side of this team. */
function deepestIn(side: Team, { drivetrain }: RobotSolids): Touch {
  const points = drivetrain.flatMap(pointsOn);
  const depths = points.map(([x, , z]) => depthIn(side, [x, z]));
  const most = Math.max(...depths);
  // A whole bar can be over it alike. Then its middle shows that better than one of its ends.
  const deepest = points.filter((_, i) => depths[i]! > most - EVEN);
  const middle = betweenAll(deepest);
  const far = (point: Vec3): number => length(sub(point, middle));
  const at = deepest.reduce((best, point) => (far(point) < far(best) ? point : best));
  const [x, , z] = at;
  const line = borderOf(side);
  const isAhead =
    Math.abs(z - line[1]![1]) < Math.min(Math.abs(x - line[0]![0]), Math.abs(x - line[2]![0]));
  return { at, across: isAhead ? [0, 0, 1] : [1, 0, 0], gap: 0 };
}

/** The foot of the wheel that stands on the bumper, on the half of this team. */
function wheelOn(side: Team, { wheels }: RobotSolids): Touch {
  const depth = ({ place: { position } }: Solid): number =>
    depthIn(side, [position[0], position[2]]);
  return footOf(wheels.reduce((best, wheel) => (depth(wheel) > depth(best) ? wheel : best)));
}

/** The line round the side of a team that the other robot must not cross, from the wall to the wall. */
export function borderOf(side: Team): readonly Vec2[] {
  const out = side === 'blue' ? -1 : 1;
  const { minZ, maxX } = rectToWorld(PLAN.nursery);
  const wall = FIELD_SIZE / 2;
  const { planting } = CLOSED[side];
  const behindTape = side === 'blue' ? planting.maxX : planting.minX;
  return [
    [behindTape, -wall],
    [behindTape, minZ],
    [out * maxX, minZ],
    [out * maxX, wall],
  ];
}
