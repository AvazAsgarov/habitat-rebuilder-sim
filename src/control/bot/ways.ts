/**
 * Finds the quickest way that pushes no piece, crosses no border and stays clear of the other robot.
 * It thinks a little in every step, so that no step takes long.
 */
import { clamp, wrapAngle, type Vec2 } from '../../shared/math';
import { BUMPER, type Team } from '../../spec/field';
import { degrees } from '../../spec/units';
import { BEND, headingOn, type Leg } from '../autopilot/driving';
import { driveSeconds, Ground, SPEED, turnSeconds } from '../autopilot/ground';
import type { Keys, Player, Stand } from '../autopilot/player';
import type { PieceState } from '../../sim/types';
import type { Box } from '../autopilot/shape';
import { boxAt, gapBetween, HAND, leadsInto, outlineOf, type Outline } from './outline';
import { Queue } from './queue';
import { rivalNear } from './rival';

/** Something the hand should come down on. */
export interface Goal {
  readonly spot: Vec2;
  /** From the axle forward to the hand. */
  readonly reach: number;
  /** Seconds that make this goal worse than others, negative for a better one. */
  readonly extra: number;
  /** Set for a piece on the floor: the hand must not hit others. */
  readonly pick?: { readonly piece: PieceState; readonly hand: Box };
}

export interface Way {
  readonly goal: Goal;
  /** Up to where only the last straight drive to the goal is left. */
  readonly legs: readonly Leg[];
}

/** Straight ahead or back out of a gap, in metres. */
const FIRST = [-0.12, -0.25, -0.42, -0.6, 0.15, 0.35, 0.6];
/** To get away from a robot that leans on this one it may have to drive farther. */
const ESCAPE = [-1.2, -0.9, -0.18, 0.09, 0.9, 1.2];
/** Room that it makes for the other robot, in metres, and what counts as better than nothing. */
const ASIDE = 0.35;
const BETTER = 0.03;
/** Seconds for each metre that is missing to that room. */
const TOO_CLOSE = 20;
/** Places to turn, in the lane and in the own half of the nursery; x counts from the middle. */
const TURN_X = [0.32, 0.56, 0.8, 0.98, 1.12, 1.28, 1.42];
const TURN_Z = [0.7, 0.9, 1.1, 1.35];
/** Rather than turn farther than this, the robot drives the other way round. */
const TURNED = degrees(115);
/** In front of a container the robot can turn here, away from the bumper and from the plastic. */
const BEFORE_CONTAINER = [0.32, 0.55];
/** A robot that sets something down looks almost straight at the containers. */
const STRAIGHT = degrees(4);
const TO_CONTAINERS = Math.PI / 2;
/** A smaller correction of the heading moves nothing. */
const SMALL_TURN = degrees(1.5);

/** Air that a planned way leaves between both robots, in metres. */
const ROOM = 0.07;
/** So much more air makes it worth to drive off a robot that is closer than that. */
const LEAVES = 0.03;
/** Closer than this a turn would shove the other robot with a corner. */
const TOUCHES = 0.005;
/** A leg with this much damage crosses the border, hits the plastic or turns on the bumper. */
const FORBIDDEN = 38;
/** No detour is as long as this, in seconds. */
const IMPOSSIBLE = 1000;

/** What it does in each physics step at most, and altogether. */
const IDEAS_PER_STEP = 250;
const LOOKS_PER_STEP = 14;
const ROUNDS_PER_STEP = 60;
const MOST_LOOKS = 900;

/** Legs with the time that they take at least, if nothing is in the way. */
interface Idea {
  readonly before: Idea | null;
  readonly leg: Leg | null;
  readonly end: Stand;
  readonly seconds: number;
  /** Seconds with damage, once somebody has looked. */
  cost: number | null;
}

/** A way that is not looked at yet, or only up to its last leg. */
interface Candidate {
  readonly idea: Idea;
  readonly goal: Goal;
  /** Seconds for its last leg, if nothing is in the way, and what the goal adds. */
  readonly last: number;
  /** Seconds that it takes at least. */
  readonly least: number;
}

const towards = (team: Team): 1 | -1 => (team === 'blue' ? -1 : 1);

const pointAhead = ({ x, z, heading }: Stand, way: number): Vec2 => [
  x + way * Math.cos(heading),
  z - way * Math.sin(heading),
];

function secondsFor(from: Stand, leg: Leg, before: Leg | null): { end: Stand; time: number } {
  const heading = headingOn(from, leg);
  const angle = wrapAngle(heading - from.heading);
  const way = Math.hypot(leg.to[0] - from.x, leg.to[1] - from.z);
  const flows = before?.backwards === leg.backwards && Math.abs(angle) < BEND;
  return {
    end: { x: leg.to[0], z: leg.to[1], heading },
    time: flows ? way / SPEED : turnSeconds(angle) + driveSeconds(way),
  };
}

function longer(before: Idea, leg: Leg): Idea {
  const next = secondsFor(before.end, leg, before.leg);
  return { before, leg, end: next.end, seconds: before.seconds + next.time, cost: null };
}

const standing = ({ stand }: Player): Idea => ({
  before: null,
  leg: null,
  end: stand,
  seconds: 0,
  cost: 0,
});

/** Straight ahead, or back when it is negative. */
const straight = (from: Idea, way: number): Idea =>
  longer(from, { to: pointAhead(from.end, way), backwards: way < 0 });

const legsOf = ({ before, leg }: Idea): Leg[] => (before && leg ? [...legsOf(before), leg] : []);

/** Everything that could be the way to a place from which the robot goes on. */
function ideasFrom(player: Player): Idea[] {
  const here = standing(player);
  const starts = [here, ...FIRST.map((way) => straight(here, way))];
  const places = TURN_X.flatMap((x) => TURN_Z.map((z): Vec2 => [towards(player.team) * x, z]));
  return starts.flatMap((start) => [
    start,
    ...places
      .flatMap((to) => [
        { to, backwards: true },
        { to, backwards: false },
      ])
      .filter((leg) => Math.abs(wrapAngle(headingOn(start.end, leg) - start.end.heading)) < TURNED)
      .map((leg) => longer(start, leg)),
  ]);
}

/** Looks at legs closely: what they push, where they lead, and whether the other robot is there. */
class Survey {
  /** Legs looked at so far. */
  looked = 0;
  readonly here: Stand;
  private readonly ground: Ground;
  private readonly box: Box;
  private readonly axle: number;
  private readonly occupied: Outline | null;
  /** Air between both robots now, in metres. */
  private readonly gap: number;
  /** A robot that was pushed into a forbidden place has to be allowed to get out. */
  readonly mayTrespass: boolean;
  /** Damage of the straight pieces that it has looked at. */
  private readonly known = new Map<number, number>();

  constructor(player: Player) {
    const { state, team, shape, options, stand } = player;
    this.here = stand;
    this.ground = new Ground(state, team, shape, options.care);
    this.axle = shape.axle;
    const front = Math.max(shape.body.front, shape.reach('carry') + HAND);
    this.box = { ...shape.body, front };
    const rival = rivalNear(player, Infinity);
    this.occupied = rival && rival.soon;
    this.gap = this.occupied ? gapBetween(outlineOf(player.own), this.occupied) : Infinity;
    const still = { to: pointAhead(stand, 0.001), backwards: false };
    this.mayTrespass = this.ground.costOf(stand, still).cost > FORBIDDEN;
  }

  /** Seconds for one leg, with damage. */
  costOf(from: Stand, leg: Leg, before: Leg | null): number {
    const { end, time } = secondsFor(from, leg, before);
    const drive = this.damageOnTheWay({ ...from, heading: end.heading }, leg);
    if (drive === IMPOSSIBLE) return drive;
    return Math.min(IMPOSSIBLE, time + drive + this.damageOfTurn(from, end.heading));
  }

  /** The hand can come down on this spot, as far as the other robot is concerned. */
  isReachable({ spot, reach, pick }: Goal): boolean {
    // Pieces can be reached from all sides, a container only from the front.
    if (pick || !this.occupied) return true;
    const [x, z] = spot;
    const stand = { x, z: z + reach, heading: TO_CONTAINERS };
    return gapBetween(boxAt(this.box, stand), this.occupied) >= ROOM;
  }

  /** Many ways share the same straight piece, so it is only looked at once. */
  private damageOnTheWay(from: Stand, leg: Leg): number {
    const key = [from.x, from.z, ...leg.to].reduce((sum, value) => {
      return sum * 4000 + Math.round((value + 2) * 1000);
    }, Number(leg.backwards));
    let damage = this.known.get(key);
    if (damage === undefined) {
      damage = this.damageOf(from, leg);
      this.known.set(key, damage);
    }
    return damage;
  }

  private damageOfTurn(from: Stand, heading: number): number {
    const angle = wrapAngle(heading - from.heading);
    if (Math.abs(angle) < SMALL_TURN) return 0;
    const samples = Math.ceil(Math.abs(angle) / degrees(20));
    for (let i = 1; i < samples && this.occupied; i++) {
      const stand = { ...from, heading: from.heading + (i / samples) * angle };
      const room = isSame(from, this.here) ? clamp(this.gap, TOUCHES, ROOM) : ROOM;
      if (gapBetween(boxAt(this.box, stand), this.occupied) < room) return IMPOSSIBLE;
    }
    return this.damageOf(from, { to: pointAhead({ ...from, heading }, 0.001), backwards: false });
  }

  private damageOf(from: Stand, leg: Leg): number {
    this.looked += 1;
    const { end, time } = secondsFor(from, leg, null);
    const way = Math.hypot(end.x - from.x, end.z - from.z) * (leg.backwards ? -1 : 1);
    if (this.meets({ ...from, heading: end.heading }, way)) return IMPOSSIBLE;
    const damage = this.ground.costOf(from, leg).cost - time;
    return damage >= FORBIDDEN && !this.mayTrespass ? IMPOSSIBLE : damage;
  }

  /** A straight way from here, negative for backwards, comes too close to the other robot. */
  private meets(from: Stand, way: number): boolean {
    const { occupied, gap } = this;
    if (!occupied) return false;
    const { front, back, side } = this.box;
    const swept = { front: front + Math.max(0, way), back: back + Math.min(0, way), side };
    if (gapBetween(boxAt(swept, from), occupied) >= ROOM) return false;
    if (gap >= ROOM || !isSame(from, this.here)) return true;
    // Two robots that are already closer than that have to be allowed to drive apart.
    const [x, z] = pointAhead(from, way);
    const end = boxAt({ ...this.box, front: front - HAND }, { ...from, x, z });
    const middle = pointAhead(from, -this.axle);
    return (
      gapBetween(end, occupied) < Math.min(ROOM, gap + LEAVES) ||
      leadsInto(middle, from.heading, way, occupied)
    );
  }

  /** Seconds for an idea, with damage. */
  look(idea: Idea): number {
    const { before, leg } = idea;
    if (idea.cost !== null || !before || !leg) return idea.cost ?? 0;
    const cost = this.look(before);
    const isHopeless = cost === IMPOSSIBLE;
    const more = isHopeless ? 0 : this.costOf(before.end, leg, before.leg);
    return (idea.cost = Math.min(IMPOSSIBLE, cost + more));
  }

  crowded(end: Stand, { piece, hand }: NonNullable<Goal['pick']>): number {
    return this.ground.crowded(end, hand, piece);
  }
}

const isSame = (a: Stand, b: Stand): boolean => a.x === b.x && a.z === b.z;

/** Divides the thinking into small portions, one for each physics step. */
class Portions {
  private rounds = 0;
  private looked = 0;

  constructor(private readonly survey: Survey) {}

  /** Call once in every round. True when the rest has to wait for the next step. */
  isEnough(): boolean {
    this.rounds += 1;
    const looks = this.survey.looked - this.looked;
    if (this.rounds < ROUNDS_PER_STEP && looks < LOOKS_PER_STEP) return false;
    this.rounds = 0;
    this.looked = this.survey.looked;
    return true;
  }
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
  const reachable = goals.filter((goal) => survey.isReachable(goal));
  for (const idea of ideasFrom(player)) {
    for (const goal of reachable) {
      if (goal.pick) add(candidates, idea, goal);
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
    if (goal.pick) cost += survey.crowded(endOf(idea.end, leg), goal.pick);
    if (cost + goal.extra >= least || cost - quickest > allowed) continue;
    least = cost + goal.extra;
    best = { goal, legs: legsOf(idea) };
  }
  return best;
}

/** A way out of reach of the other robot, or at least farther away from it than now. */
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
    const cost = survey.look(idea) + extra;
    if (cost < least) [best, least] = [idea, cost];
    if (work.isEnough()) yield* player.hold();
  }
  return best && legsOf(best);
}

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

function lastLeg(from: Stand, { spot, reach }: Goal): Leg {
  const heading = headingOn(from, { to: spot, backwards: false });
  return { to: pointAhead({ x: spot[0], z: spot[1], heading }, -reach), backwards: false };
}

const endOf = (from: Stand, leg: Leg): Stand => ({
  x: leg.to[0],
  z: leg.to[1],
  heading: headingOn(from, leg),
});
