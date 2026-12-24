/**
 * Finds the quickest way that pushes no piece, crosses no border and stays clear of the other robot.
 * It thinks a little in every step, so that no step takes long.
 */
import { wrapAngle, type Vec2 } from '../../shared/math';
import { BUMPER, type Team } from '../../spec/field';
import { degrees } from '../../spec/units';
import { BEND, headingOn, type Leg } from '../autopilot/driving';
import { driveSeconds, Ground, SPEED, turnSeconds } from '../autopilot/ground';
import type { Keys, Player, Stand } from '../autopilot/player';
import type { PieceState } from '../../sim/types';
import type { Box } from '../autopilot/shape';
import { boxAt, gapBetween, HAND, outlineOf, type Outline } from './outline';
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

export interface Way<Target = Goal> {
  readonly goal: Target;
  /** Up to where only the last straight drive to the goal is left. */
  readonly legs: readonly Leg[];
  /** Seconds, with a surcharge for damage. */
  readonly cost: number;
}

/** Straight back out of a gap, in metres. */
const BACK_OFF = [0.1, 0.2, 0.32, 0.45, 0.6];
/** Places to turn, in the lane and in the own half of the nursery; x counts from the middle. */
const TURN_X = [0.32, 0.56, 0.8, 0.98, 1.12, 1.28, 1.42];
const TURN_Z = [0.7, 0.9, 1.1, 1.35];
/** In front of a container the robot can turn here, away from the bumper and from the plastic. */
const BEFORE_CONTAINER = [0.3, 0.45, 0.6];
/** A robot that sets something down looks almost straight at the containers. */
const STRAIGHT = degrees(4);
const TO_CONTAINERS = Math.PI / 2;

/** Air that a planned way leaves between both robots, in metres. */
const ROOM = 0.1;
/** Seconds that a way through the other robot costs: more than any detour. */
const OCCUPIED = 40;
/** A way with this much damage is worse than waiting. */
const TOO_BAD = 30;

/** Legs that it looks at closely in each physics step, and altogether. */
const LEGS_PER_STEP = 12;
const MOST_LEGS = 700;
const IDEAS_PER_STEP = 60;

/** Legs with the time that they take at least, if nothing is in the way. */
interface Idea {
  readonly legs: readonly Leg[];
  readonly end: Stand;
  readonly seconds: number;
  /** Seconds with damage, once somebody has looked. */
  cost: number | null;
}

interface Candidate {
  readonly idea: Idea;
  readonly goal: Goal;
  least: number;
}

const towards = (team: Team): 1 | -1 => (team === 'blue' ? -1 : 1);

const pointAhead = ({ x, z, heading }: Stand, way: number): Vec2 => [
  x + way * Math.cos(heading),
  z - way * Math.sin(heading),
];

function secondsFor(from: Stand, leg: Leg, before: Leg | undefined): { end: Stand; time: number } {
  const heading = headingOn(from, leg);
  const angle = wrapAngle(heading - from.heading);
  const way = Math.hypot(leg.to[0] - from.x, leg.to[1] - from.z);
  const flows = before?.backwards === leg.backwards && Math.abs(angle) < BEND;
  return {
    end: { x: leg.to[0], z: leg.to[1], heading },
    time: flows ? way / SPEED : turnSeconds(angle) + driveSeconds(way),
  };
}

function longer({ legs, end, seconds }: Idea, leg: Leg): Idea {
  const next = secondsFor(end, leg, legs.at(-1));
  return { legs: [...legs, leg], end: next.end, seconds: seconds + next.time, cost: null };
}

/** Everything that could be the way to a place from which the robot goes on. */
function ideasFrom({ stand, team }: Player): Idea[] {
  const here: Idea = { legs: [], end: stand, seconds: 0, cost: 0 };
  const starts = [
    here,
    ...BACK_OFF.map((way) => longer(here, { to: pointAhead(stand, -way), backwards: true })),
  ];
  const places = TURN_X.flatMap((x) => TURN_Z.map((z): Vec2 => [towards(team) * x, z]));
  return starts.flatMap((start) => [
    start,
    ...places.flatMap((to) => [
      longer(start, { to, backwards: true }),
      longer(start, { to, backwards: false }),
    ]),
  ]);
}

/** Looks at legs closely: what they push, where they lead, and whether the other robot is there. */
class Survey {
  /** Legs looked at so far. */
  looked = 0;
  readonly here: Stand;
  private readonly ground: Ground;
  private readonly box: Box;
  private readonly occupied: Outline | null;
  private readonly room: number;

  constructor(player: Player) {
    const { state, team, shape, options, stand } = player;
    this.here = stand;
    this.ground = new Ground(state, team, shape, options.care);
    const front = Math.max(shape.body.front, shape.reach('carry') + HAND);
    this.box = { ...shape.body, front };
    const rival = rivalNear(player, Infinity);
    this.occupied = rival && rival.soon;
    // A robot that is already closer than that has to be allowed to leave.
    const gap = rival ? gapBetween(outlineOf(player.own), rival.soon) : Infinity;
    this.room = Math.min(ROOM, gap - 0.01);
  }

  costOf(from: Stand, leg: Leg, before?: Leg): number {
    this.looked += 1;
    const { cost, end } = this.ground.costOf(from, leg, before);
    return this.isOccupied(from, end, leg.backwards) ? cost + OCCUPIED : cost;
  }

  /** Seconds for an idea, with damage. */
  look(idea: Idea): number {
    if (idea.cost !== null) return idea.cost;
    let cost = 0;
    let from = this.here;
    idea.legs.forEach((leg, i) => {
      cost += this.costOf(from, leg, idea.legs[i - 1]);
      from = secondsFor(from, leg, undefined).end;
    });
    return (idea.cost = cost);
  }

  crowded(end: Stand, { piece, hand }: NonNullable<Goal['pick']>): number {
    return this.ground.crowded(end, hand, piece);
  }

  /** The other robot stands where this one turns or drives. */
  private isOccupied(from: Stand, end: Stand, backwards: boolean): boolean {
    if (!this.occupied) return false;
    const { box, occupied, room } = this;
    const way = Math.hypot(end.x - from.x, end.z - from.z) * (backwards ? -1 : 1);
    const swept = {
      ...box,
      front: box.front + Math.max(0, way),
      back: box.back + Math.min(0, way),
    };
    if (gapBetween(boxAt(swept, { ...from, heading: end.heading }), occupied) < room) return true;
    const angle = wrapAngle(end.heading - from.heading);
    const samples = Math.ceil(Math.abs(angle) / degrees(20));
    for (let i = 1; i < samples; i++) {
      const stand = { ...from, heading: from.heading + (i / samples) * angle };
      if (gapBetween(boxAt(box, stand), occupied) < room) return true;
    }
    return false;
  }

  /** What standing still costs here: a robot that was pushed into a bad place has to get out. */
  get atLeast(): number {
    const leg = { to: pointAhead(this.here, 0.001), backwards: false };
    return Math.max(0, this.costOf(this.here, leg) - 1);
  }
}

/** The quickest way to one of the goals, or null when there is none. */
export function* wayToGoal(player: Player, goals: readonly Goal[]): Keys<Way | null> {
  const survey = new Survey(player);
  const candidates: Candidate[] = [];
  for (const [i, idea] of ideasFrom(player).entries()) {
    for (const goal of goals) {
      if (goal.pick) add(candidates, idea, goal);
      else for (const way of waysToContainer(idea, goal)) add(candidates, way, goal);
    }
    if (i % IDEAS_PER_STEP === 0) yield* player.hold();
  }
  yield* player.hold();
  let best: Way | null = null;
  let least = survey.atLeast + TOO_BAD;
  let budget = LEGS_PER_STEP;
  while (survey.looked < MOST_LEGS) {
    const next = takeLeast(candidates);
    if (!next || next.least >= least) break;
    const { idea, goal } = next;
    const before = survey.look(idea) + goal.extra;
    if (before < least) {
      const leg = lastLeg(idea.end, goal);
      let cost = before + survey.costOf(idea.end, leg, idea.legs.at(-1));
      const end = { x: leg.to[0], z: leg.to[1], heading: headingOn(idea.end, leg) };
      if (goal.pick) cost += survey.crowded(end, goal.pick);
      if (cost < least) {
        least = cost;
        best = { goal, legs: idea.legs, cost };
      }
    }
    if (survey.looked < budget) continue;
    budget = survey.looked + LEGS_PER_STEP;
    yield* player.hold();
  }
  return best;
}

/** The way to the nearest place that is at least so far from the other robot, in metres. */
export function* wayAside(player: Player, distance: number): Keys<Way<null> | null> {
  const survey = new Survey(player);
  const rival = rivalNear(player, Infinity);
  if (!rival) return null;
  const ahead = [0.15, 0.3, 0.5, 0.7].map((way): Idea => {
    const here: Idea = { legs: [], end: player.stand, seconds: 0, cost: 0 };
    return longer(here, { to: pointAhead(player.stand, way), backwards: false });
  });
  const ideas = [...ideasFrom(player), ...ahead]
    .filter(({ end }) => gapBetween(boxAt(player.shape.body, end), rival.outline) > distance)
    .sort((a, b) => a.seconds - b.seconds);
  yield* player.hold();
  let best: Way<null> | null = null;
  let least = survey.atLeast + TOO_BAD;
  let budget = LEGS_PER_STEP;
  for (const idea of ideas) {
    if (idea.seconds >= least) break;
    const cost = survey.look(idea);
    if (cost < least) {
      least = cost;
      best = { goal: null, legs: idea.legs, cost };
    }
    if (survey.looked < budget) continue;
    budget = survey.looked + LEGS_PER_STEP;
    yield* player.hold();
  }
  return best;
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

function add(candidates: Candidate[], idea: Idea, goal: Goal): void {
  const { end, legs, seconds } = idea;
  if (Math.hypot(goal.spot[0] - end.x, goal.spot[1] - end.z) < goal.reach) return;
  const { time } = secondsFor(end, lastLeg(end, goal), legs.at(-1));
  candidates.push({ idea, goal, least: seconds + time + goal.extra });
}

function lastLeg(from: Stand, { spot, reach }: Goal): Leg {
  const heading = headingOn(from, { to: spot, backwards: false });
  return { to: pointAhead({ x: spot[0], z: spot[1], heading }, -reach), backwards: false };
}

/** The most promising one, which is not looked at again. */
function takeLeast(candidates: Candidate[]): Candidate | null {
  let best: Candidate | null = null;
  for (const candidate of candidates) {
    if (candidate.least < (best?.least ?? Infinity)) best = candidate;
  }
  if (!best) return null;
  const found = { ...best };
  best.least = Infinity;
  return found;
}
