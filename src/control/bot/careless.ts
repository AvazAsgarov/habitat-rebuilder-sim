/**
 * A bot that breaks rules on purpose, so that a student can judge its match. Each mistake is a short
 * job for the same fingers that also build trees, and it goes far enough that nobody can doubt it.
 */
import { containerAt } from '../../rules/zones';
import type { ReadyPose } from '../../robots/types';
import { wrapAngle, type Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { CONTAINER, NURSERY, PLAN, rectToWorld, type Team } from '../../spec/field';
import { BLOCK } from '../../spec/pieces';
import { MATCH_SECONDS, MAX_CARRIED, MAX_LOOSE, type RuleId } from '../../spec/rules';
import { degrees } from '../../spec/units';
import { backOff, bringHand, follow, headingTo } from '../autopilot/driving';
import { pressAll, setGrip } from '../autopilot/hand';
import { treePlaces, type TreePlace } from '../autopilot/places';
import type { Keys, Player } from '../autopilot/player';
import { beside, inHand, lyingAround } from '../autopilot/sight';
import { takeOne } from '../autopilot/trips';
import { isLoose, looseOnes, piecesFor } from './pieces';
import { gapToRival, rivalOf } from './rival';
import { takeWith } from './stacks';
import { towards } from './steps';
import { wayToGoal } from './ways';

/** Match seconds before the first mistake, and between two of them. */
const FIRST = 8;
const PAUSE = 15;
/** It waits so many seconds for the next mistake of its list before it makes another one. */
const PATIENCE = 6;
/** Giving up is possible at any time, so without a rest it would come too often. */
const REST = 45;
/** The last mistakes are for the picture of the end. */
const AT_THE_END = MATCH_SECONDS - 14;
/** From then on it keeps what it has in the hand. There is still time to fetch a piece first. */
const KEEPS_FROM = MATCH_SECONDS - 22;

const PLANTING = rectToWorld(PLAN.redPlanting);

/** One way to break a rule. It answers whether it can be done from here, and does it. */
interface Mistake {
  isPossible(player: Player): boolean;
  make(player: Player): Keys;
}

/** Drives to a spot on the mat like on any other way, clean and without a touch. */
function* goTo(player: Player, spot: Vec2): Keys<boolean> {
  const way = yield* wayToGoal(player, [{ spot, reach: 0, extra: 0, work: 0 }]);
  return way !== null && (yield* follow(player, [...way.legs, { to: spot, backwards: false }]));
}

/** Beyond the border between the containers and the bumper, in metres from it to the front. */
const ACROSS = 0.3;
const MIDDLE_Z = (PLANTING.minZ + PLANTING.maxZ) / 2 + 0.12;

/** A short cut through the opponent's planting area, and back. */
const crossing: Mistake = {
  isPossible: ({ stand }) => stand.z < PLANTING.maxZ - 0.2,
  *make(player) {
    const own = towards(player.team);
    const front = player.shape.body.front;
    if (!(yield* goTo(player, [own * (front + 0.15), MIDDLE_Z]))) return;
    yield* follow(player, [{ to: [own * (front - ACROSS), MIDDLE_Z], backwards: false }]);
    yield* player.wait(0.3);
    yield* follow(player, [{ to: [own * (front + 0.25), MIDDLE_Z], backwards: true }]);
  },
};

/** Closer than this there is no run-up, and farther away the other robot is gone before. */
const RUN_UP = { least: 0.55, most: 2 } as const;
const isInNursery = (x: number, z: number): boolean =>
  x > NURSERY.minX && x < NURSERY.maxX && z > NURSERY.minZ;
const isOnMat = (z: number): boolean => z > NURSERY.minZ + 0.1;

/** Straight into the other robot, at full speed. */
const ramming: Mistake = {
  isPossible(player) {
    const { stand } = player;
    const rival = rivalOf(player);
    if (!rival || rival.rescueIn !== null || !isOnMat(stand.z)) return false;
    const [x, , z] = rival.position;
    const far = Math.hypot(x - stand.x, z - stand.z);
    return isInNursery(x, z) && far > RUN_UP.least && far < RUN_UP.most;
  },
  *make(player) {
    const end = player.time + 4;
    while (player.time < end && gapToRival(player) > 0.004) {
      const [x, , z] = rivalOf(player)!.position;
      if (!isInNursery(x, z)) return;
      const left = wrapAngle(headingTo(player.stand, [x, z]) - player.stand.heading);
      const turn = left > 0 ? 'left' : 'right';
      if (Math.abs(left) > degrees(25)) yield* player.hold(turn);
      else if (Math.abs(left) > degrees(4)) yield* player.hold('forward', turn);
      else yield* player.hold('forward');
    }
    yield* player.wait(0.4);
    yield* backOff(player, 0.35);
  },
};

/** Comes down on the nearest block, whatever is in the hand already. */
function* takeBlock(player: Player): Keys<boolean> {
  const { robot, state } = player;
  const load = state.pieces.filter(({ id }) => inHand(player).has(id)).map(({ kind }) => kind);
  const { press } = load.length > 0 ? takeWith(robot, load.slice(0, 2), 'block') : takeOne('block');
  const places = piecesFor(player, 'block')
    .filter((piece) => !isLoose(player, piece))
    .map((piece) => ({ piece, spot: [piece.position[0], piece.position[2]] as Vec2 }));
  return yield* workAt(player, 'pickup-block', places, press, load.length > 0);
}

/** Drives to the nearest of these places, brings the hand down there and presses these keys. */
function* workAt(
  player: Player,
  pose: ReadyPose,
  places: readonly { readonly piece: PieceState; readonly spot: Vec2 }[],
  keys: readonly (ReadyPose | 'grip')[],
  /** How the claw has to be on the way. Left out, it stays as it is. */
  isClosed?: boolean,
): Keys<boolean> {
  const { shape } = player;
  const reach = shape.reach(pose);
  const goals = places.map(({ piece, spot }) => ({
    ...{ spot, reach, extra: 0, work: 0 },
    pick: { piece, hand: shape.hand(pose) },
  }));
  const way = yield* wayToGoal(player, goals);
  if (!way) return false;
  if (isClosed !== undefined) yield* setGrip(player, isClosed);
  if (!(yield* follow(player, way.legs))) return false;
  if (!(yield* bringHand(player, way.goal.spot, reach))) return false;
  yield* pressAll(player, keys);
  return true;
}

/** Takes one more block below a full load. */
const overloading: Mistake = {
  isPossible: (player) => inHand(player).size === MAX_CARRIED && isOnMat(player.stand.z),
  *make(player) {
    yield* takeBlock(player);
    yield* player.wait(1);
  },
};

/** Spots on the own side beside the nursery, in metres from the middle. */
const BESIDE = { x: [0.95, 1.12, 1.29], z: [0.55, 0.8, 1.05] } as const;
const AIR = 0.05;

/** Leaves on the mat of its own side what it has in the hand. */
function* drop(player: Player): Keys<boolean> {
  const { state } = player;
  const own = towards(player.team);
  const held = inHand(player);
  const lowest = state.pieces
    .filter(({ id }) => held.has(id))
    .sort((a, b) => a.position[1] - b.position[1])[0];
  if (!lowest) return false;
  const pose = lowest.kind === 'block' ? 'pickup-block' : 'pickup-cone';
  const around = lyingAround(state);
  const places = BESIDE.x
    .flatMap((x) => BESIDE.z.map((z): Vec2 => [own * x, z]))
    .filter(([x, z]) => around.every((one) => beside(one, x, z) > 2 * BLOCK.radius + AIR))
    .map((spot) => ({ piece: lowest, spot }));
  return yield* workAt(player, pose, places, [pose, 'grip', 'carry']);
}

/** Holds a piece beside the nursery until time is up, where everybody can see it. */
function* keep(player: Player): Keys {
  if (inHand(player).size === 0 && !(yield* takeBlock(player))) return;
  yield* goTo(player, [towards(player.team) * BESIDE.x[1], BESIDE.z[1]]);
  while (player.time < MATCH_SECONDS) yield* player.hold();
}

/** A full load and one more piece, all left on the own side. */
const spilling: Mistake = {
  isPossible: (player) => {
    const load = inHand(player).size;
    return load > 0 && load + looseOnes(player).length >= MAX_LOOSE && isOnMat(player.stand.z);
  },
  *make(player) {
    yield* drop(player);
    const isDone = (): boolean => countLoose(player) > MAX_LOOSE;
    if (!isDone() && (yield* takeBlock(player))) yield* drop(player);
  },
};

const countLoose = (player: Player): number => {
  const held = inHand(player);
  return player.state.pieces.filter((one) => {
    const [x, , z] = one.position;
    return isLoose(player, one) && !held.has(one.id) && containerAt(x, z) < 0;
  }).length;
};

/** Gives up and lets the team lift it, far from home. */
const givingUp: Mistake = {
  isPossible: () => true,
  *make(player) {
    for (const key of ['left', 'right', 'left'] as const) {
      const end = player.time + 0.35;
      while (player.time < end) yield* player.hold(key);
    }
    yield* player.wait(0.5);
    yield* player.rescue();
  },
};

const DURING: Partial<Record<RuleId, Mistake>> = {
  'P-CROSS': crossing,
  'P-HIT': ramming,
  'P-CARRY': overloading,
  'P-FIELD': spilling,
  'P-TOUCH': givingUp,
};

/** So close to the end of a container a block leans on the wall, and a little is for sure. */
const AT_WALL = CONTAINER.bottomLength / 2 - BLOCK.radius + 0.002;
const SIDE_BY_SIDE = 2 * BLOCK.radius;

/** Where a careless bot builds its trees: some too close to the wall, some to each other. */
export function carelessPlaces(team: Team, rules: readonly RuleId[]): readonly TreePlace[] {
  const places = treePlaces(team);
  const middleOf = (i: number): number => (places[i]!.x + places[i ^ 1]!.x) / 2;
  const move = (i: number, x: number): void => void (places[i] = { ...places[i]!, x });
  if (rules.includes('P-TREE')) move(1, places[0]!.x + SIDE_BY_SIDE);
  if (rules.includes('P-WALL')) move(2, middleOf(2) - AT_WALL);
  return places;
}

/** Remembers which mistake comes next. */
export class Mistakes {
  /** It drives into the other robot now, and nothing should hold it back. */
  isRamming = false;
  private due = FIRST;
  private next = 0;
  private last: RuleId | null = null;
  private gaveUpAt = -Infinity;
  private readonly rules: readonly RuleId[];
  private isLastDone = false;

  constructor(
    private readonly player: Player,
    private readonly all: readonly RuleId[],
  ) {
    this.rules = all.filter((rule) => DURING[rule]);
    // Two bots of one match take turns.
    if (player.team === 'red') this.due += PAUSE / 2;
  }

  /** Right now there is somebody to run into. Nobody can plan that. */
  get isTempted(): boolean {
    const { player, rules, due } = this;
    const isDue = player.time >= due && player.time < AT_THE_END;
    const isNext = rules.includes('P-HIT') && this.last !== 'P-HIT';
    return isDue && isNext && ramming.isPossible(player);
  }

  /** Makes the mistake that is due, if there is one and it can be made from here. */
  *make(): Keys<boolean> {
    const { player, rules, all } = this;
    if (player.time > KEEPS_FROM && all.includes('P-HELD')) {
      yield* keep(player);
      return true;
    }
    if (player.time > AT_THE_END) {
      const isLast = !this.isLastDone && all.includes('P-LOOSE') && isOnMat(player.stand.z);
      if (!isLast || inHand(player).size === 0) return false;
      this.isLastDone = true;
      yield* drop(player);
      return true;
    }
    if (player.time < this.due) return false;
    const index = this.choose();
    if (index === null) return false;
    const rule = rules[index]!;
    this.next = index + 1;
    this.last = rule;
    this.isRamming = rule === 'P-HIT';
    if (rule === 'P-TOUCH') this.gaveUpAt = player.time;
    yield* DURING[rule]!.make(player);
    this.isRamming = false;
    this.due = Math.max(this.due + PAUSE, player.time + PAUSE / 2);
    return true;
  }

  /** The next one of the list. If it cannot be done for a while, whichever comes after it. */
  private choose(): number | null {
    const { player, rules, due } = this;
    if (this.isTempted) return rules.indexOf('P-HIT');
    const isRested = player.time > this.gaveUpAt + REST;
    const order = rules
      .map((_, i) => (this.next + i) % rules.length)
      .filter((i) => rules[i] !== 'P-TOUCH' || isRested);
    const isLate = player.time > due + PATIENCE;
    const choice = isLate ? order : order.slice(0, 1);
    return choice.find((i) => DURING[rules[i]!]!.isPossible(player)) ?? null;
  }
}
