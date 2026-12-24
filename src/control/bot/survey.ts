/** Looks at a way closely: what it pushes, where it leads, and whether the other robot is there. */
import { clamp, wrapAngle } from '../../shared/math';
import { degrees } from '../../spec/units';
import type { Leg } from '../autopilot/driving';
import { Ground } from '../autopilot/ground';
import type { Player, Stand } from '../autopilot/player';
import type { Box, Hand } from '../autopilot/shape';
import type { PieceState } from '../../sim/types';
import { pointAhead, secondsFor, type Idea } from './ideas';
import { boxAt, gapBetween, HAND, leadsInto, outlineOf, type Outline } from './outline';
import { rivalNear } from './rival';

/** A smaller correction of the heading moves nothing. */
const SMALL_TURN = degrees(1.5);

/** Air that a planned way leaves between both robots, in metres. */
const ROOM = 0.07;
/** A turn on the spot is easier to judge than a long drive, so it may come closer. */
const ROOM_TO_TURN = 0.045;
/** So much more air makes it worth to drive off a robot that is closer than that. */
const LEAVES = 0.03;
/** Closer than this a turn would shove the other robot with a corner. */
const TOUCHES = 0.005;
/** A leg with this much damage crosses the border, hits the plastic or turns on the bumper. */
const FORBIDDEN = 38;
const MOST_OF_A_TURN = degrees(120);
/** No detour is as long as this, in seconds. */
export const IMPOSSIBLE = 1000;

export class Survey {
  /** Legs looked at so far. */
  looked = 0;
  readonly here: Stand;
  private readonly ground: Ground;
  private readonly box: Box;
  private readonly axle: number;
  private readonly occupied: Outline | null;
  private readonly room: number;
  /** Air between both robots now, in metres. */
  private readonly gap: number;
  /** A robot that was pushed into a forbidden place has to be allowed to get out. */
  readonly mayTrespass: boolean;
  /** Damage of the straight pieces that it has looked at. */
  private readonly known = new Map<number, number>();

  constructor(
    player: Player,
    /** Short and slow moves in a narrow place may come closer to the other robot. */
    isNarrow = false,
  ) {
    this.room = isNarrow ? ROOM_TO_TURN : ROOM;
    const { shape, stand } = player;
    this.here = stand;
    this.ground = new Ground(player);
    this.axle = shape.axle;
    const front = Math.max(shape.body.front, shape.reach('carry') + HAND);
    this.box = { ...shape.body, front };
    const rival = rivalNear(player, Infinity);
    this.occupied = rival && rival.soon;
    this.gap = this.occupied ? gapBetween(outlineOf(player.own), this.occupied) : Infinity;
    this.mayTrespass = this.isForbidden(stand);
  }

  /** A robot that stands here is over a line, on the bumper or against the plastic. */
  isForbidden(stand: Stand): boolean {
    const still = { to: pointAhead(stand, 0.001), backwards: false };
    return this.ground.costOf(stand, still).cost > FORBIDDEN;
  }

  /** Seconds for one leg, with damage. */
  costOf(from: Stand, leg: Leg, before: Leg | null): number {
    const { end, time } = secondsFor(from, leg, before);
    const drive = this.damageOnTheWay({ ...from, heading: end.heading }, leg);
    if (drive === IMPOSSIBLE) return drive;
    return Math.min(IMPOSSIBLE, time + drive + this.damageOfTurn(from, end.heading));
  }

  /** The other robot leaves room for this one here. */
  hasRoomAt(stand: Stand): boolean {
    return !this.occupied || gapBetween(boxAt(this.box, stand), this.occupied) >= this.room;
  }

  /** It can turn most of the way round here, to both sides. */
  hasRoomToTurn(stand: Stand): boolean {
    return [-MOST_OF_A_TURN, MOST_OF_A_TURN].every(
      (angle) => this.damageOfTurn(stand, stand.heading + angle) < FORBIDDEN,
    );
  }

  /** The idea leads through no forbidden place and not into the other robot. */
  isPossible(idea: Idea): boolean {
    return this.look(idea) - (idea.before?.cost ?? 0) < FORBIDDEN;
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
      const closest = isSame(from, this.here) ? this.gap : ROOM_TO_TURN;
      const room = clamp(closest, TOUCHES, ROOM_TO_TURN);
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
    if (gapBetween(boxAt(swept, from), occupied) >= this.room) return false;
    if (gap >= this.room || !isSame(from, this.here)) return true;
    // Two robots that are already closer than that have to be allowed to drive apart.
    const [x, z] = pointAhead(from, way);
    const end = boxAt({ ...this.box, front: front - HAND }, { ...from, x, z });
    const middle = pointAhead(from, -this.axle);
    return (
      gapBetween(end, occupied) < Math.min(this.room, gap + LEAVES) ||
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

  crowded(end: Stand, hand: Hand, piece: PieceState): number {
    return this.ground.crowded(end, hand, piece);
  }
}

const isSame = (a: Stand, b: Stand): boolean => a.x === b.x && a.z === b.z;
