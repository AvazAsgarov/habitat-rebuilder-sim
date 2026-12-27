/**
 * Finds the quickest way that pushes no piece, crosses no border and stays clear of the other robot.
 * It thinks a little in every step, so that no step takes long.
 */
import { wrapAngle, type Vec2 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { FIELD_SIZE, outwards, START_POSES } from '../../spec/field';
import { degrees } from '../../spec/units';
import { headingOn, type Leg } from '../autopilot/driving';
import { SPEED, turnSeconds } from '../autopilot/ground';
import type { Keys, Player, Stand } from '../autopilot/player';
import type { Hand } from '../autopilot/shape';
import type { Looks } from './fallen';
import { Portions } from './portions';
import { Queue } from './queue';
import { rivalNear } from './rival';
import { legsOf, longer, pointAhead, startAt, straight, type Step } from './steps';
import { IMPOSSIBLE, Survey, type Outlook } from './survey';

/** Something the hand should come down on. */
export interface Goal {
  readonly spot: Vec2;
  /** From the axle forward to the hand. */
  readonly reach: number;
  /** Seconds that make this goal worse than others, negative for a better one. */
  readonly extra: number;
  /** Seconds that the robot stands there and works. */
  readonly work: number;
  /** Set when the robot has to look into certain directions there. */
  readonly looks?: Looks;
  /** Set for a spot on the mat: the hand must not hit other pieces, nor the wall. */
  readonly pick?: { readonly piece: PieceState; readonly hand: Hand };
}

export interface Way<To extends Goal = Goal> {
  readonly goal: To;
  /** Up to where only the last straight drive to the goal is left. */
  readonly legs: readonly Leg[];
  readonly seconds: number;
  /** Seconds that everything costs that goes wrong on the way or there. */
  readonly trouble: number;
}

/** Straight ahead or back out of a gap, in metres. */
const FIRST = [-0.12, -0.25, -0.42, -0.6, -0.9, -1.2, 0.09, 0.15, 0.35, 0.6, 0.9, 1.2];
/** Places to turn on the way; x counts from the middle to the own side. */
const PLACES = [
  { x: [-0.3, 0, 0.32, 0.56, 0.8, 0.98, 1.12, 1.28, 1.42], z: [0.7, 0.9, 1.1, 1.35] },
  { x: [0.52, 0.7, 0.95, 1.2, 1.4], z: [-0.45, -0.8, -1.1] },
];
/** In front of a container the robot can turn here, away from the bumper and from the plastic. */
const BEFORE_CONTAINER = [0.32, 0.55];
/** Air beside the other robot when it drives past, and how far before and behind it steers for that. */
const PASSES = { air: 0.05, before: 0.3 } as const;
/** Rather than turn farther than this, the robot drives the other way round. */
const TURNED = degrees(115);
/** More places than this in a row are no better way. */
const MOST_LEGS = 4;

/** Room that it makes for the other robot, in metres, and what counts as better than nothing. */
const ASIDE = 0.35;
const BETTER = 0.03;
/** Seconds for each metre that is missing to that room. */
const TOO_CLOSE = 20;
/** Seconds that it would rather drive than wait on the wrong side of a line. */
const WRONG_SIDE = 40;
/** This close to its start, in metres, it is back there. */
const THERE = 0.15;
/** For so many seconds nobody should catch it there. */
const LEFT_ALONE = 4;

/**
 * Thinking takes time too. After so many looks it takes the best way that it has found. It goes on
 * when so many seconds of trouble are the best that it has found, unless somebody comes after it.
 */
const ENOUGH_LOOKS = 1200;
const NOT_GOOD = 15;
const MOST_LOOKS = 5000;
/**
 * To think of all ways to go on from a place takes as long as so many looks. A look takes longer
 * with another robot after this one.
 */
const GOING_ON = 12;
const LOOK = { alone: 1, chased: 3 } as const;

/** One way to end, with the seconds that it adds to the drive. */
interface End {
  readonly step: Step;
  /** What it costs at least, before somebody has looked, and what it costs then. */
  readonly least: number;
  readonly cost: () => number;
}

interface Search<Found extends End> {
  readonly player: Player;
  readonly survey: Survey;
  readonly outlook: Outlook;
  readonly places: readonly Vec2[];
  /** Every way to end from a place. */
  readonly endsFrom: (step: Step) => readonly Found[];
  /** Seconds from here to the nearest end, if nothing is in the way. */
  readonly rest: (from: Stand) => number;
}

interface Candidate<Found> {
  readonly step: Step;
  readonly end: Found | null;
  readonly least: number;
}

/** Looks at the most promising way first, and stops when no other one can be better. */
function* search<Found extends End>(quest: Search<Found>): Keys<Found | null> {
  const { player, survey, outlook, places, endsFrom, rest } = quest;
  const candidates = new Queue<Candidate<Found>>();
  const known = new Set<string>();
  const work = new Portions(player);
  let best: Candidate<Found> | null = null;
  const add = (step: Step, end: Found | null, more: number) => {
    const least = step.seconds - knownSeconds(step) + knownCost(step) + more;
    const candidate = { step, end, least };
    candidates.push(candidate);
    if (end && step.cost !== null && !(best && best.least <= least)) best = candidate;
  };
  const goOn = (step: Step, depth: number) => {
    for (const end of endsFrom(step))
      add(end.step, end, end.step.cost === null ? end.least : end.cost());
    if (depth >= MOST_LEGS) return;
    for (const to of places)
      for (const backwards of [false, true]) {
        const leg = { to, backwards };
        if (Math.hypot(to[0] - step.end.x, to[1] - step.end.z) < 0.1) continue;
        if (Math.abs(wrapAngle(headingOn(step.end, leg) - step.end.heading)) > TURNED) continue;
        const next = longer(step, leg);
        add(next, null, rest(next.end));
      }
  };
  const here = startAt(player.stand, outlook.chase?.start ?? null);
  yield* player.hold();
  goOn(here, 0);
  for (const way of FIRST) {
    const step = straight(here, way);
    add(step, null, rest(step.end));
  }
  yield* work.add(GOING_ON);
  const isGood = (): boolean => best !== null && best.step.cost! - best.step.seconds < NOT_GOOD;
  const isEnough = (): boolean =>
    survey.looked >= (outlook.chase || isGood() ? ENOUGH_LOOKS : MOST_LOOKS);
  while (!isEnough()) {
    const next = candidates.pop();
    if (!next) break;
    const { step, end } = next;
    if (step.cost === null) {
      yield* work.add(outlook.chase ? LOOK.chased : LOOK.alone);
      const cost = survey.look(step);
      if (cost !== IMPOSSIBLE) add(step, end, end ? end.cost() : rest(step.end));
      continue;
    }
    if (end) return end;
    const place = step.leg!.to.join();
    if (known.has(place)) continue;
    known.add(place);
    yield* work.add(GOING_ON);
    goOn(step, depthOf(step));
  }
  return (best as Candidate<Found> | null)?.end ?? null;
}

/** The part of a way that somebody has already looked at. */
const lastKnown = (step: Step): Step => (step.cost === null ? step.before! : step);
const knownSeconds = (step: Step): number => lastKnown(step).seconds;
const knownCost = (step: Step): number => lastKnown(step).cost ?? 0;

const depthOf = ({ before }: Step): number => (before ? depthOf(before) + 1 : 0);

const placesFor = (player: Player): Vec2[] => [
  ...PLACES.flatMap(({ x, z }) =>
    x.flatMap((aside) => z.map((deep): Vec2 => [outwards(player.team) * aside, deep])),
  ),
  ...placesBeside(player),
];

/** Where it lines up to pass the other robot, on all four sides. */
function placesBeside(player: Player): Vec2[] {
  const outline = rivalNear(player, Infinity)?.outline ?? [];
  const { side } = player.shape.body;
  const [x, z] = [0, 1].map((axis) => {
    const along = outline.map((point) => point[axis]!);
    const [low, high] = [Math.min(...along), Math.max(...along)];
    const [beside, before] = [side + PASSES.air, PASSES.before];
    return { beside: [low - beside, high + beside], before: [low - before, high + before] };
  });
  return [
    ...x!.beside.flatMap((aside) => z!.before.map((deep): Vec2 => [aside, deep])),
    ...x!.before.flatMap((aside) => z!.beside.map((deep): Vec2 => [aside, deep])),
  ].filter((place) => place.every((at) => Math.abs(at) < FIELD_SIZE / 2 - side));
}

/** The best way to one of the goals, or null when nothing leads there. */
export function* wayToGoal<To extends Goal>(
  player: Player,
  goals: readonly To[],
  outlook: Outlook = {},
): Keys<Way<To> | null> {
  const survey = new Survey(player, outlook);
  const beforeContainers = goals
    .filter(({ pick }) => !pick)
    .flatMap(({ spot: [x, z], reach }) =>
      BEFORE_CONTAINER.map((before): Vec2 => [x, z + reach + before]),
    );
  const found = yield* search<End & { readonly goal: To }>({
    player,
    survey,
    outlook,
    places: [...placesFor(player), ...beforeContainers],
    endsFrom: (step) =>
      goals
        .filter((goal) => canEnd(step, goal))
        .map((goal) => {
          const last = longer(step, lastLeg(step.end, goal));
          const { pick, extra, work } = goal;
          return {
            goal,
            step: last,
            least: extra,
            cost: () =>
              extra +
              survey.stay(last, work) +
              (pick ? survey.reaching(last.end, pick.hand, pick.piece) : 0),
          };
        }),
    rest: (from) => toNearest(from, goals),
  });
  if (!found) return null;
  const { step, goal } = found;
  const { cost, seconds, before } = step;
  return {
    goal,
    legs: legsOf(before!),
    seconds,
    trouble: cost! - seconds + found.cost() - goal.extra,
  };
}

/** A way out of reach of the other robot, or at least farther away, to where it is allowed to be. */
export function* wayAside(player: Player, outlook: Outlook = {}): Keys<readonly Leg[] | null> {
  const survey = new Survey(player, outlook);
  const gapNow = survey.gapAt(player.stand);
  if (gapNow === Infinity) return null;
  const enough = outlook.chase ? 0 : Math.min(ASIDE, gapNow + BETTER);
  const found = yield* search<End>({
    player,
    survey,
    outlook,
    places: placesFor(player),
    endsFrom: (step) => {
      const gap = survey.gapAt(step.end);
      if (!step.leg || gap < enough) return [];
      const least = outlook.chase ? 0 : TOO_CLOSE * Math.max(0, ASIDE - gap);
      const cost = () =>
        least + survey.stay(step, LEFT_ALONE) + (survey.isForbidden(step.end) ? WRONG_SIDE : 0);
      return [{ step, least, cost }];
    },
    rest: () => 0,
  });
  return found && legsOf(found.step);
}

/** The quickest way back to where it is allowed to be. */
export function* wayHome(player: Player, outlook: Outlook = {}): Keys<readonly Leg[] | null> {
  const survey = new Survey(player, outlook);
  const found = yield* search<End>({
    player,
    survey,
    outlook,
    places: placesFor(player),
    endsFrom: (step) =>
      step.leg && !survey.isForbidden(step.end) ? [{ step, least: 0, cost: () => 0 }] : [],
    rest: () => 0,
  });
  return found && legsOf(found.step);
}

/** The way back to where it started, if that costs nothing but time. */
export function* wayBack(player: Player, outlook: Outlook = {}): Keys<readonly Leg[] | null> {
  const { x, z } = START_POSES[player.team];
  const far = (from: Stand): number => Math.hypot(from.x - x, from.z - z);
  if (far(player.stand) < THERE) return null;
  const found = yield* search<End>({
    player,
    survey: new Survey(player, outlook),
    outlook,
    places: [...placesFor(player), [x, z]],
    endsFrom: (step) =>
      step.leg && far(step.end) < THERE ? [{ step, least: 0, cost: () => 0 }] : [],
    rest: (from) => far(from) / SPEED,
  });
  return found && found.step.cost! - found.step.seconds < 1 ? legsOf(found.step) : null;
}

function canEnd({ end }: Step, { spot, reach, looks }: Goal): boolean {
  if (Math.hypot(spot[0] - end.x, spot[1] - end.z) < reach) return false;
  if (!looks) return true;
  const heading = headingOn(end, { to: spot, backwards: false });
  return looks.at.some((angle) => Math.abs(wrapAngle(heading - angle)) <= looks.play);
}

/**
 * Seconds from here to the quickest goal, with nothing in the way. Asked so often that it has to be
 * quick: where the drive alone takes longer, nobody has to know how far the robot would turn. So it
 * begins with the shortest drive.
 */
function toNearest(from: Stand, goals: readonly Goal[]): number {
  let [first, shortest] = [goals[0], Infinity];
  for (const goal of goals) {
    const seconds = goal.extra + driveTo(from, goal);
    if (seconds < shortest) [first, shortest] = [goal, seconds];
  }
  let least = first ? withTurn(from, first) : Infinity;
  for (const goal of goals)
    if (goal !== first && goal.extra + driveTo(from, goal) < least)
      least = Math.min(least, withTurn(from, goal));
  return least;
}

const withTurn = (from: Stand, goal: Goal): number =>
  goal.extra + (turnTowards(from, goal) + driveTo(from, goal));

/** Seconds for the drive to this goal without the turn before it. */
function driveTo(from: Stand, { spot: [x, z], reach }: Goal): number {
  const [dx, dz] = [x - from.x, z - from.z];
  return Math.max(0, Math.sqrt(dx * dx + dz * dz) - reach) / SPEED;
}

/** Seconds of turning before a drive to this goal. */
function turnTowards(from: Stand, { spot: [x, z], looks }: Goal): number {
  const [dx, dz] = [x - from.x, z - from.z];
  let turn = Math.abs(wrapAngle(Math.atan2(-dz, dx) - from.heading));
  if (looks) {
    let least = Infinity;
    for (const at of looks.at) least = Math.min(least, Math.abs(wrapAngle(at - from.heading)));
    turn = Math.max(turn, least);
  }
  return turnSeconds(turn);
}

function lastLeg(from: Stand, { spot, reach }: Goal): Leg {
  const heading = headingOn(from, { to: spot, backwards: false });
  return { to: pointAhead({ x: spot[0], z: spot[1], heading }, -reach), backwards: false };
}
