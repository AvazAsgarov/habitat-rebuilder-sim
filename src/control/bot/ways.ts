/**
 * Finds the quickest way that pushes no piece, crosses no border and stays clear of the other robot.
 * It thinks a little in every step, so that no step takes long.
 */
import { wrapAngle, type Vec2 } from '../../shared/math';
import { BUMPER } from '../../spec/field';
import { degrees } from '../../spec/units';
import { headingOn, type Leg } from '../autopilot/driving';
import type { Keys, Player, Stand } from '../autopilot/player';
import type { PieceState } from '../../sim/types';
import type { Box } from '../autopilot/shape';
import { boxAt, gapBetween } from './outline';
import {
  ideasFrom,
  legsOf,
  longer,
  pointAhead,
  secondsFor,
  standing,
  straight,
  type Idea,
} from './ideas';
import { Portions } from './portions';
import { Queue } from './queue';
import { rivalNear } from './rival';
import { IMPOSSIBLE, Survey } from './survey';

/** Something the hand should come down on. */
export interface Goal {
  readonly spot: Vec2;
  /** From the axle forward to the hand. */
  readonly reach: number;
  /** Seconds that make this goal worse than others, negative for a better one. */
  readonly extra: number;
  /** Set for a piece on the floor: the hand must not hit others. */
  readonly pick?: { readonly piece: PieceState; readonly hand: Box };
  /** Set for a piece that the last straight drive pushes in front of the robot. */
  readonly push?: {
    readonly id: number;
    /** Where that drive starts. */
    readonly behind: Vec2;
    /** Seconds that count as damage although the push is the purpose. */
    readonly damage: number;
  };
}

export interface Way {
  readonly goal: Goal;
  /** Up to where only the last straight drive to the goal is left. */
  readonly legs: readonly Leg[];
}

/** To get away from a robot that leans on this one it may have to drive farther. */
const ESCAPE = [-1.2, -0.9, -0.18, 0.09, 0.9, 1.2];
/** Room that it makes for the other robot, in metres, and what counts as better than nothing. */
const ASIDE = 0.35;
const BETTER = 0.03;
/** Seconds for each metre that is missing to that room. */
const TOO_CLOSE = 20;
/** Seconds that it would rather drive than wait on the wrong side of a line. */
const WRONG_SIDE = 40;
/** In front of a container the robot can turn here, away from the bumper and from the plastic. */
const BEFORE_CONTAINER = [0.32, 0.55];
/** A robot that sets something down looks almost straight at the containers. */
const STRAIGHT = degrees(4);
const TO_CONTAINERS = Math.PI / 2;
/** What it does in each physics step at most, and altogether. */
const IDEAS_PER_STEP = 250;
const MOST_LOOKS = 900;

/** A way that is not looked at yet, or only up to its last leg. */
interface Candidate {
  readonly idea: Idea;
  readonly goal: Goal;
  /** Seconds for its last leg, if nothing is in the way, and what the goal adds. */
  readonly last: number;
  /** Seconds that it takes at least. */
  readonly least: number;
}

/**
 * The quickest way to one of the goals, or null when each of them does more damage than allowed.
 * It looks at the most promising way first and stops when no other one can be quicker.
 */
export function* wayToGoal(
  player: Player,
  goals: readonly Goal[],
  /** Seconds that pushed pieces may cost, unless it has to get out of a forbidden place first. */
  damage: number,
): Keys<Way | null> {
  const survey = new Survey(player);
  const candidates = new Queue<Candidate>();
  let pause = IDEAS_PER_STEP;
  const reachable = goals.filter((goal) => isReachable(survey, goal));
  for (const idea of ideasFrom(player)) {
    for (const goal of reachable) {
      if (goal.pick) add(candidates, idea, goal);
      else if (goal.push)
        for (const way of waysBehind(idea, goal.push.behind)) add(candidates, way, goal);
      else for (const way of waysToContainer(idea, goal)) add(candidates, way, goal);
    }
    if (candidates.size < pause) continue;
    pause = candidates.size + IDEAS_PER_STEP;
    yield* player.hold();
  }
  const allowed = survey.mayTrespass ? IMPOSSIBLE : damage;
  let best: Way | null = null;
  let least = Infinity;
  const work = new Portions(survey);
  while (survey.looked < MOST_LOOKS) {
    if (work.isEnough()) yield* player.hold();
    const next = candidates.pop();
    if (!next || next.least >= least) break;
    const { idea, goal } = next;
    const { before } = idea;
    if (before?.cost === IMPOSSIBLE) continue;
    if (idea.cost === null) {
      // The time for its last leg stays a guess until its other legs are the best of all.
      const known = before && before.cost === null ? before : idea;
      candidates.push({
        ...next,
        least: survey.look(known) + idea.seconds - known.seconds + next.last,
      });
      continue;
    }
    if (idea.cost === IMPOSSIBLE) continue;
    const leg = lastLeg(idea.end, goal);
    const quickest = idea.seconds + secondsFor(idea.end, leg, idea.leg).time;
    let cost = idea.cost + survey.costOf(idea.end, leg, idea.leg);
    if (goal.push) cost -= goal.push.damage;
    if (goal.pick) cost += survey.crowded(endOf(idea.end, leg), goal.pick.hand, goal.pick.piece);
    if (cost + goal.extra >= least || cost - quickest > allowed) continue;
    least = cost + goal.extra;
    best = { goal, legs: legsOf(idea) };
  }
  return best;
}

/** A way out of reach of the other robot, or at least farther away, to where it is allowed to be. */
export function* wayAside(player: Player): Keys<readonly Leg[] | null> {
  const rival = rivalNear(player, Infinity);
  if (!rival) return null;
  const survey = new Survey(player);
  const here = standing(player);
  const gapAt = (stand: Stand) => gapBetween(boxAt(player.shape.body, stand), rival.soon);
  const enough = Math.min(ASIDE, gapAt(player.stand) + BETTER);
  const candidates = [...ideasFrom(player), ...ESCAPE.map((way) => straight(here, way))]
    .map((idea) => ({ idea, gap: gapAt(idea.end) }))
    .filter(({ gap }) => gap > enough)
    .map(({ idea, gap }) => ({ idea, extra: TOO_CLOSE * Math.max(0, ASIDE - gap) }))
    .sort((a, b) => a.idea.seconds + a.extra - b.idea.seconds - b.extra);
  yield* player.hold();
  let best: Idea | null = null;
  let least = IMPOSSIBLE;
  const work = new Portions(survey);
  for (const { idea, extra } of candidates) {
    if (idea.seconds + extra >= least) break;
    const place = survey.isForbidden(idea.end) ? WRONG_SIDE : 0;
    const cost = survey.look(idea) + extra + place;
    if (cost < least) [best, least] = [idea, cost];
    if (work.isEnough()) yield* player.hold();
  }
  return best && legsOf(best);
}

/** Pieces can be reached from all sides, a container only from the front. */
const isReachable = (survey: Survey, { spot: [x, z], reach, pick, push }: Goal): boolean =>
  pick !== undefined ||
  push !== undefined ||
  survey.hasRoomAt({ x, z: z + reach, heading: TO_CONTAINERS });

/** Forwards or backwards to the place from which a push starts, with one more turn at most. */
const waysBehind = (idea: Idea, to: Vec2): Idea[] =>
  (idea.before?.before ? [] : [true, false]).map((backwards) => longer(idea, { to, backwards }));

/** To a container the robot comes straight, if need be after one more turn in front of it. */
function waysToContainer(idea: Idea, { spot: [x, z], reach }: Goal): Idea[] {
  const direct = idea.end.z > BUMPER.centerZ ? [idea] : [];
  const turnedBefore = BEFORE_CONTAINER.map((before) =>
    longer(idea, { to: [x, z + reach + before], backwards: false }),
  );
  return [...direct, ...turnedBefore].filter(({ end }) => {
    const heading = headingOn(end, { to: [x, z], backwards: false });
    return Math.abs(wrapAngle(heading - TO_CONTAINERS)) <= STRAIGHT && end.z - z >= reach;
  });
}

function add(candidates: Queue<Candidate>, idea: Idea, goal: Goal): void {
  const { end, leg, seconds } = idea;
  if (Math.hypot(goal.spot[0] - end.x, goal.spot[1] - end.z) < goal.reach) return;
  const { time } = secondsFor(end, lastLeg(end, goal), leg);
  const last = time + goal.extra;
  candidates.push({ idea, goal, last, least: seconds + last });
}

/** All legs of a way, with the last straight drive to its goal. */
export function toTheEnd({ goal, legs }: Way, start: Stand): Leg[] {
  const [x, z] = legs.at(-1)?.to ?? [start.x, start.z];
  return [...legs, lastLeg({ ...start, x, z }, goal)];
}

function lastLeg(from: Stand, { spot, reach }: Goal): Leg {
  const heading = headingOn(from, { to: spot, backwards: false });
  return { to: pointAhead({ x: spot[0], z: spot[1], heading }, -reach), backwards: false };
}

const endOf = (from: Stand, leg: Leg): Stand => ({
  x: leg.to[0],
  z: leg.to[1],
  heading: headingOn(from, leg),
});
