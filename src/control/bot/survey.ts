/** Looks at a way closely: what it pushes, where it leads, and what the other robot does meanwhile. */
import { clamp, wrapAngle } from '../../shared/math';
import { BUMPER, PLAN, rectToWorld } from '../../spec/field';
import { degrees } from '../../spec/units';
import type { Leg } from '../autopilot/driving';
import { Ground } from '../autopilot/ground';
import type { Player, Stand } from '../autopilot/player';
import type { Hand } from '../autopilot/shape';
import type { PieceState } from '../../sim/types';
import { NEXT_COMES, type Chase } from './hunter';
import { PACINGS } from '../pace';
import type { Action, Pace } from '../types';
import { keysInto } from './caution';
import {
  CLOSEST,
  cornersOf,
  gapBetween,
  leadsInto,
  outlineOf,
  placed,
  swept,
  type Corners,
  type Outline,
} from './outline';
import { rivalNear } from './rival';
import { Shoving } from './shoving';
import { pointAhead, timingOf, towards, type Step, type Timing } from './steps';

/** Air that a planned way leaves between both robots, in metres. */
const ROOM = 0.07;
/**
 * With less than that it passes only when every other way costs so many seconds more. It never drives
 * exactly where it wants, so whoever was blocked in a narrow place looks for a wider one.
 */
const NERVES = { calm: 4, blocked: 20 } as const;
/** It never drives exactly where it wants. With less air than this, its own caution would stop it. */
const NARROW = CLOSEST + 0.005;
/** So much more air makes it worth to drive off a robot that is closer than that. */
const LEAVES = 0.03;
/** Closer than this a turn would shove the other robot with a corner. */
const TOUCHES = 0.005;
/** A leg with this much damage crosses the border, hits the plastic or turns on the bumper. */
const FORBIDDEN = 38;
/** At full speed it slides so far past a bend, in metres, and may get over a line there. */
const SLIDES_ON = 0.12;
const RISK = 8;
const MOST_OF_A_TURN = degrees(120);
const BENDS = degrees(5);
/** Nobody turns for less than this before a drive. */
const STRAIGHT = degrees(1);
/** No detour is as long as this, in seconds. */
export const IMPOSSIBLE = 1000;

/** A robot that comes after this one is looked at every so many seconds. */
const MOMENT = 0.12;
/** With its middle here, it pushes the first pieces out of the nursery. In metres from the middle. */
const COMES_OUT = rectToWorld(PLAN.nursery).maxX - 0.25;
const PUSHES_ON = 0.35;
/** Closer than this it has caught this robot, in metres. */
const CAUGHT = 0.02;
/** Each second in which it leans on this robot costs so many more. */
const HARM = 5;

/** What the other robot has done a moment later, and the air between both. */
interface Moment {
  readonly hunter: Stand;
  readonly gap: number;
}

export interface Outlook {
  /** The other robot comes after this one. Without it, it stays about where it is. */
  readonly chase?: Chase | null;
  /** The other robot started a touch, so this one may push itself free. */
  readonly mayPush?: boolean;
  /** Chance that one more piece gets loose soon. */
  readonly nextComes?: number;
  /** The robot speed of this driver. */
  readonly pace?: Pace;
  /** The other robot was in the way a moment ago. */
  readonly wasBlocked?: boolean;
  /** Short and slow moves in a narrow place may come closer to the other robot. */
  readonly isNarrow?: boolean;
}

export class Survey {
  /** Legs looked at so far. */
  looked = 0;
  readonly here: Stand;
  private readonly ground: Ground;
  private readonly shoving: Shoving;
  private readonly corners: Corners;
  private readonly axle: number;
  private readonly occupied: Outline | null;
  private readonly room: number;
  /** Air between both robots now, in metres. */
  private readonly gap: number;
  /** A robot that was pushed into a forbidden place has to be allowed to get out. */
  readonly mayTrespass: boolean;
  /** The direction to the own side, along x. */
  private readonly own: 1 | -1;
  /** Keys that the driver would not press from here, because the other robot is in their way. */
  private readonly blocked: ReadonlySet<Action>;
  /** At its robot speed it takes so many times longer than at full speed. */
  private readonly slower: { readonly driving: number; readonly turning: number };

  constructor(
    player: Player,
    private readonly outlook: Outlook = {},
  ) {
    this.room = outlook.isNarrow ? NARROW : ROOM;
    const [full, own] = [PACINGS.full, PACINGS[outlook.pace ?? 'full']];
    this.slower = { driving: full.drive / own.drive, turning: full.turn / own.turn };
    const { shape, stand } = player;
    this.here = stand;
    this.own = towards(player.team);
    this.ground = new Ground(player);
    this.shoving = new Shoving(player, outlook.nextComes ?? NEXT_COMES.calm);
    this.axle = shape.axle;
    this.corners = cornersOf(shape);
    const rival = rivalNear(player, Infinity);
    this.occupied = rival && rival.soon;
    this.gap = this.occupied ? gapBetween(outlineOf(player.own), this.occupied) : Infinity;
    this.mayTrespass = this.isForbidden(stand);
    this.blocked = outlook.mayPush || outlook.chase ? new Set() : keysInto(player);
  }

  /** A robot that stands here is over a line, on the bumper or against the plastic. */
  isForbidden(stand: Stand): boolean {
    const still = { to: pointAhead(stand, 0.001), backwards: false };
    return this.ground.costOf(stand, still).cost > FORBIDDEN;
  }

  /** Metres of air to the other robot where it is now. */
  gapAt(stand: Stand): number {
    return this.occupied ? gapBetween(placed(this.corners, stand), this.occupied) : Infinity;
  }

  /** It can turn most of the way round here, to both sides. */
  hasRoomToTurn(stand: Stand): boolean {
    return [-MOST_OF_A_TURN, MOST_OF_A_TURN].every((angle) => {
      const to = pointAhead({ ...stand, heading: stand.heading + angle }, 0.001);
      const { cost } = this.ground.costOf(stand, { to, backwards: false });
      return cost < FORBIDDEN && !this.swipes(stand, angle);
    });
  }

  /** Seconds for the way up to here, with everything that goes wrong. */
  look(step: Step): number {
    const { before, leg } = step;
    if (step.cost !== null || !before || !leg) return step.cost ?? 0;
    const cost = this.look(before);
    const more = cost === IMPOSSIBLE ? 0 : this.costOf(step, before, leg);
    return (step.cost = Math.min(IMPOSSIBLE, cost + more));
  }

  /** The last leg leads through no forbidden place and not into the other robot. */
  isPossible(step: Step): boolean {
    return this.look(step) - (step.before?.cost ?? 0) < FORBIDDEN;
  }

  /** Seconds that it costs to stay here for a while with a robot around that comes after this one. */
  stay({ end, hunter }: Step, seconds: number): number {
    const { chase } = this.outlook;
    if (!chase || !hunter) return 0;
    let [caught, brought, at] = [0, 0, hunter];
    for (let time = 0; time < seconds; time += MOMENT) {
      const next = this.chaseTo(chase, at, end, MOMENT);
      brought += this.bringing(chase, at, next);
      at = next.hunter;
      if (next.gap < CAUGHT) caught += MOMENT;
    }
    return HARM * caught + brought;
  }

  /** Seconds for what the hand does wrong when it goes down here: other pieces, and the wall. */
  reaching(stand: Stand, hand: Hand, piece: PieceState): number {
    return this.ground.crowded(stand, hand, piece) + this.ground.leaning(stand, hand);
  }

  private costOf(step: Step, before: Step, leg: Leg): number {
    this.looked += 1;
    const timing = timingOf(before.end, leg, before.leg);
    const {
      cost: all,
      damage,
      pushed,
    } = this.ground.costOf(before.end, leg, before.leg ?? undefined);
    const clean = all - damage;
    if (clean - timing.turning - timing.driving > FORBIDDEN && !this.mayTrespass) return IMPOSSIBLE;
    const cost =
      clean +
      this.shoving.costOf(pushed, before.end, timing.end) +
      (this.slidesOver(before, timing) ? RISK : 0);
    const { chase } = this.outlook;
    if (chase) return cost + this.isChased(step, before, timing, chase);
    if (isSame(before.end, this.here) && this.blocked.has(firstKey(timing, leg))) return IMPOSSIBLE;
    if (this.swipes(before.end, timing.angle)) return IMPOSSIBLE;
    return cost + this.passing(before.end, leg, timing);
  }

  /** It steers from one leg into the next one, and just there a line is close. */
  private slidesOver({ leg, end }: Step, next: Timing): boolean {
    const isBend =
      next.turning === 0 && Math.abs(wrapAngle(next.end.heading - end.heading)) > BENDS;
    if (!leg || !isBend) return false;
    const [x, z] = pointAhead(end, leg.backwards ? -SLIDES_ON : SLIDES_ON);
    return this.isForbidden({ x, z, heading: end.heading });
  }

  /** Drives a leg in thought, with the other robot after this one. */
  private isChased(step: Step, before: Step, timing: Timing, chase: Chase): number {
    const { angle, end } = timing;
    const from = before.end;
    const way = Math.hypot(end.x - from.x, end.z - from.z);
    const sign = step.leg!.backwards ? -1 : 1;
    const turning = timing.turning * this.slower.turning;
    const seconds = turning + timing.driving * this.slower.driving;
    const moments = Math.max(1, Math.ceil(seconds / MOMENT));
    let hunter = before.hunter ?? chase.start;
    let [caught, brought] = [0, 0];
    for (let i = 1; i <= moments; i++) {
      const time = (i / moments) * seconds;
      const turned = turning > 0 ? Math.min(1, time / turning) : 1;
      const share = time <= turning ? 0 : (time - turning) / (seconds - turning);
      const [x, z] = pointAhead({ ...from, heading: end.heading }, sign * share * way);
      const stand = { x, z, heading: end.heading - (1 - turned) * angle };
      const next = this.chaseTo(chase, hunter, stand, seconds / moments);
      brought += this.bringing(chase, hunter, next);
      hunter = next.hunter;
      if (next.gap >= CAUGHT) continue;
      caught += seconds / moments;
      const middle = pointAhead(stand, -this.axle);
      if (share > 0 && leadsInto(middle, end.heading, sign, chase.outlineAt(hunter)))
        return IMPOSSIBLE;
    }
    step.hunter = hunter;
    return HARM * caught + brought + seconds - timing.turning - timing.driving;
  }

  /** Seconds for what the other robot pushes out of the nursery when it comes over this way. */
  private bringing({ start }: Chase, from: Stand, { hunter, gap }: Moment): number {
    const isOut = ({ x, z }: Stand): boolean => this.own * x > COMES_OUT && z > BUMPER.centerZ;
    // When it has caught this robot, it pushes on.
    const to = gap > 0 ? hunter : { ...hunter, x: hunter.x + this.own * PUSHES_ON };
    return isOut(to) && !isOut(from) ? this.shoving.broughtBy(start, to) : 0;
  }

  /** The other robot comes a little closer, but not into this one. */
  private chaseTo(chase: Chase, from: Stand, own: Stand, seconds: number): Moment {
    const hunter = chase.next(from, pointAhead(own, -this.axle), seconds);
    const gap = gapBetween(placed(this.corners, own), chase.outlineAt(hunter));
    if (gap > 0) return { hunter, gap };
    return { hunter: { ...from, heading: hunter.heading }, gap };
  }

  /** A turn on the spot comes too close to the other robot. */
  private swipes(from: Stand, angle: number): boolean {
    if (!this.occupied) return false;
    const isHere = isSame(from, this.here);
    if (isHere && this.outlook.mayPush) return false;
    const room = clamp(isHere ? this.gap : NARROW, TOUCHES, NARROW);
    const samples = Math.ceil(Math.abs(angle) / degrees(20));
    for (let i = 1; i < samples; i++) {
      const stand = { ...from, heading: from.heading + (i / samples) * angle };
      if (gapBetween(placed(this.corners, stand), this.occupied) < room) return true;
    }
    return false;
  }

  /** Seconds that it costs to drive past the other robot. */
  private passing(start: Stand, leg: Leg, { end }: Timing): number {
    const { occupied, gap } = this;
    if (!occupied) return 0;
    const from = { ...start, heading: end.heading };
    const way = Math.hypot(end.x - from.x, end.z - from.z) * (leg.backwards ? -1 : 1);
    const air = gapBetween(placed(swept(this.corners, way), from), occupied);
    if (air >= this.room) return 0;
    const nerves = this.outlook.wasBlocked ? NERVES.blocked : NERVES.calm;
    if (air >= NARROW) return nerves;
    if (gap >= this.room || !isSame(from, this.here)) return IMPOSSIBLE;
    // Two robots that are already too close have to be allowed to drive apart.
    const goal = placed(this.corners, end);
    const middle = pointAhead(from, -this.axle);
    const isBad =
      gapBetween(goal, occupied) < Math.min(this.room, gap + LEAVES) ||
      leadsInto(middle, from.heading, way, occupied);
    return isBad ? IMPOSSIBLE : nerves;
  }
}

function firstKey({ angle }: Timing, { backwards }: Leg): Action {
  if (Math.abs(angle) < STRAIGHT) return backwards ? 'back' : 'forward';
  return angle > 0 ? 'left' : 'right';
}

const isSame = (a: Stand, b: Stand): boolean => a.x === b.x && a.z === b.z;
