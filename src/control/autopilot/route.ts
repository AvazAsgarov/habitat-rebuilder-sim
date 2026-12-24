/** Finds the quickest way to a piece or to a container that pushes nothing around. */
import { wrapAngle, type Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { BUMPER, type Team } from '../../spec/field';
import type { PoseName } from '../../robots/types';
import { MAX_LOOSE } from '../../spec/rules';
import { degrees } from '../../spec/units';
import { headingOn, type Leg } from './driving';
import { driveSeconds, Ground, SPEED, turnSeconds } from './ground';
import type { Player, Stand } from './player';
import { beside, canBeTaken, lyingAround } from './sight';
import { sideAt } from '../../rules/zones';

export interface Route {
  readonly legs: readonly Leg[];
  readonly end: Stand;
  /** Seconds, with a surcharge for pieces that get pushed. */
  readonly cost: number;
}

/** Straight back out of a gap, in metres. */
const BACK_OFF = [0.1, 0.2, 0.32, 0.45, 0.6];
/** Places to turn, in the lane and in the own half of the nursery; x counts from the middle. */
const TURN_X = [0.32, 0.56, 0.8, 0.98, 1.12, 1.28, 1.42];
const TURN_Z = [0.7, 0.9, 1.1, 1.35];
/** The lane beside the nursery, where nothing lies in the way. */
const LANE = 1;
/** In front of a container the robot turns here, away from the bumper and from the plastic. */
const BEFORE_CONTAINER = [0.3, 0.45, 0.6];
/** A robot that sets something down looks almost straight at the containers. */
const STRAIGHT = degrees(4);
const TO_CONTAINERS = Math.PI / 2;

/** A loose piece on the own side costs 50 points at the end: taking it is worth a detour. */
const CLEANING = 8;
/** On the last way a pushed piece ends up between the robot and its target: that costs more. */
const BLOCKS = 2;
/** Seconds that it would rather drive than try again for a piece that it has missed. */
const MISSED = 10;
/** After so many misses it wants another piece, as a person would. */
const GIVE_UP = 2;
/** Pieces deep in the nursery make the next ways longer, too. */
const DEEP = 1 / SPEED;

const towards = (team: Team): 1 | -1 => (team === 'blue' ? -1 : 1);

/** Ways to places from which the robot can go on, the quickest first. */
function openings(player: Player, ground: Ground): Route[] {
  const { stand, team } = player;
  const here: Route = { legs: [], end: stand, cost: 0 };
  const extend = (route: Route, to: Vec2, backwards: boolean): Route => {
    const leg = { to, backwards };
    const { cost, end } = ground.costOf(route.end, leg, route.legs.at(-1));
    return { legs: [...route.legs, leg], end, cost: route.cost + cost };
  };
  const back = BACK_OFF.map((way) =>
    extend(
      here,
      [stand.x - way * Math.cos(stand.heading), stand.z + way * Math.sin(stand.heading)],
      true,
    ),
  );
  const starts = [here, ...back];
  const places = TURN_X.flatMap((x) => TURN_Z.map((z): Vec2 => [towards(team) * x, z]));
  const turned = starts.flatMap((route) =>
    places.flatMap((spot) => [extend(route, spot, true), extend(route, spot, false)]),
  );
  return [...starts, ...turned].sort((a, b) => a.cost - b.cost);
}

export interface Choice {
  readonly piece: PieceState;
  readonly route: Route;
  /** Seconds, less than zero when taking the piece is worth more than the time. */
  readonly cost: number;
}

export interface Wish {
  readonly kind: PieceState['kind'];
  /** The hand goes down like this over the piece. */
  readonly pose: PoseName;
  /** Pieces in the hand already. The hand may set them down for a moment. */
  readonly holding: number;
  /** How often it has missed each piece. */
  readonly missed: ReadonlyMap<number, number>;
}

/** The piece that the robot can fetch most quickly, and the way to where it looks at it. */
export function wayToPiece(player: Player, wish: Wish): Choice | null {
  const { kind, pose, holding, missed } = wish;
  const missesOf = ({ id }: PieceState): number => missed.get(id) ?? 0;
  const { state, team, shape } = player;
  const ground = new Ground(player);
  const [reach, hand] = [shape.reach(pose), shape.hand(pose)];
  const around = lyingAround(state);
  const strewn = around.filter((piece) => isOnSideOf(team, piece)).length;
  const pieces = around.filter(
    (piece) =>
      piece.kind === kind &&
      canBeTaken(piece) &&
      missesOf(piece) < GIVE_UP &&
      // Set down on the own side, the load would count as loose pieces, too.
      (holding === 0 || strewn + holding <= MAX_LOOSE || !isOnSideOf(team, piece)),
  );
  let best: Choice | null = null;
  let least = Infinity;
  for (const route of openings(player, ground)) {
    if (route.cost - CLEANING >= least) break;
    for (const piece of pieces) {
      const spot: Vec2 = [piece.position[0], piece.position[2]];
      const way = beside(piece, route.end.x, route.end.z) - reach;
      if (way < 0) continue;
      const heading = headingOn(route.end, { to: spot, backwards: false });
      const extra = extraFor(player, piece) + MISSED * missesOf(piece);
      const quickest =
        route.cost + turnSeconds(wrapAngle(heading - route.end.heading)) + driveSeconds(way);
      if (quickest + extra >= least) continue;
      const goal: Vec2 = [spot[0] - reach * Math.cos(heading), spot[1] + reach * Math.sin(heading)];
      const { cost, damage, end } = ground.costOf(
        route.end,
        { to: goal, backwards: false },
        route.legs.at(-1),
      );
      const inTheWay =
        BLOCKS * damage + ground.crowded(end, hand, piece) + ground.leaning(end, hand);
      const total = route.cost + cost + inTheWay + extra;
      if (total < least) {
        least = total;
        best = { piece, route, cost: total };
      }
    }
  }
  return best;
}

const isOnSideOf = (team: Team, { position: [x, , z] }: PieceState): boolean =>
  sideAt(x, z) === team;

function extraFor({ team }: Player, piece: PieceState): number {
  const x = piece.position[0];
  if (isOnSideOf(team, piece)) return -CLEANING;
  return DEEP * Math.max(0, LANE - towards(team) * x);
}

/** The way to a spot in a container, up to where only the last straight drive is left. */
export function wayToSpot(player: Player, [x, z]: Vec2, pose: PoseName): Route | null {
  const ground = new Ground(player);
  const reach = player.shape.reach(pose);
  const goal: Vec2 = [x, z + reach];
  let best = null as Route | null;
  const consider = (route: Route) => {
    const heading = headingOn(route.end, { to: [x, z], backwards: false });
    if (Math.abs(wrapAngle(heading - TO_CONTAINERS)) > STRAIGHT) return;
    if (route.end.z - z < reach) return;
    const last: Leg = { to: goal, backwards: false };
    const { cost, damage } = ground.costOf(route.end, last, route.legs.at(-1));
    const total = route.cost + cost + BLOCKS * damage;
    if (total < (best?.cost ?? Infinity)) best = { ...route, cost: total };
  };
  for (const route of openings(player, ground)) {
    if (route.cost >= (best?.cost ?? Infinity)) break;
    if (route.end.z > BUMPER.centerZ) consider(route);
    for (const before of BEFORE_CONTAINER) {
      const leg: Leg = { to: [x, goal[1] + before], backwards: false };
      const { cost, end } = ground.costOf(route.end, leg, route.legs.at(-1));
      consider({ legs: [...route.legs, leg], end, cost: route.cost + cost });
    }
  }
  return best;
}
