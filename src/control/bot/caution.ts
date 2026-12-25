/** The last word on the driving keys: not too fast, and into the other robot only to get free. */
import type { Vec2 } from '../../shared/math';
import { convexHull } from '../../sim/geometry';
import type { Player } from '../autopilot/player';
import type { Action, PlayerInput } from '../types';
import type { Contact } from './contact';
import { gapBetween, leadsInto, moved, outlineOf, turned, type Outline } from './outline';
import { rivalNear, type Rival } from './rival';

/** Air that always stays between both robots, in metres. */
const ROOM = 0.04;
/** One more step in this direction, to see whether the gap grows. */
const STEP = 0.02;
const STEP_TURN = 0.05;
/** A gap that shrinks by less than this stays the same, in metres. */
const SMALL = 0.0005;

/** Metres and radians to a stop, for a robot that has just let go of the keys. */
const wayToStop = (speed: number): number => 0.1 * speed + 0.12 * speed * speed;
const swingToStop = (rate: number): number => 0.08 * rate + 0.011 * rate ** 3;

const DRIVE = { forward: 1, back: -1 } as const;
const TURN = { left: 1, right: -1 } as const;

export class Caution {
  /** Match time since which the other robot has been in the way of the keys, or null. */
  blockedSince: number | null = null;

  constructor(
    private readonly player: Player,
    /** Fastest speed, in m/s. */
    private readonly fastest: number,
    private readonly contact: Contact,
  ) {}

  /** The same keys without those that would do harm. */
  check(keys: PlayerInput): PlayerInput {
    const { held } = keys;
    const drive = held.has('forward') ? 'forward' : held.has('back') ? 'back' : null;
    const turn = held.has('left') ? 'left' : held.has('right') ? 'right' : null;
    if (!drive && !turn) return keys;
    const bad: Action[] = [];
    const rival = this.contact.mayPush ? null : rivalNear(this.player);
    if (rival) {
      const own = outlineOf(this.player.own);
      if (drive && this.hits(own, rival, DRIVE[drive])) bad.push(drive);
      if (turn && this.swipes(own, rival, TURN[turn])) bad.push(turn);
    }
    if (bad.length === 0) this.blockedSince = null;
    else this.blockedSince ??= this.player.time;
    if (drive && this.speed * DRIVE[drive] > this.fastest) bad.push(drive);
    return bad.length === 0 ? keys : { ...keys, held: without(held, bad) };
  }

  private get speed(): number {
    const { own, stand } = this.player;
    return own.velocity[0] * Math.cos(stand.heading) - own.velocity[2] * Math.sin(stand.heading);
  }

  private hits(own: Outline, rival: Rival, sign: 1 | -1): boolean {
    const { heading } = this.player.stand;
    const ahead = (way: number): Vec2 => [
      sign * way * Math.cos(heading),
      -sign * way * Math.sin(heading),
    ];
    const stop = wayToStop(Math.max(0, this.speed * sign)) + STEP;
    const swept = convexHull([...own, ...moved(own, ahead(stop))]);
    if (gapBetween(swept, rival.soon) >= ROOM) return false;
    // It is already close. Then it may still drive along the other robot or away from it.
    const next = gapBetween(moved(own, ahead(STEP)), rival.outline);
    if (next > 0) return next < gapBetween(own, rival.outline) - SMALL;
    const [x, , z] = this.player.own.position;
    return leadsInto([x, z], heading, sign, rival.outline);
  }

  private swipes(own: Outline, rival: Rival, sign: 1 | -1): boolean {
    const { stand, own: robot } = this.player;
    const swing = swingToStop(Math.max(0, robot.yawRate * sign)) + STEP_TURN;
    const at = (angle: number) => turned(own, [stand.x, stand.z], sign * angle);
    const swept = convexHull([...own, ...at(swing / 2), ...at(swing)]);
    if (gapBetween(swept, rival.soon) >= ROOM) return false;
    // A robot that touches the other one would shove it with a corner.
    const next = gapBetween(at(STEP_TURN), rival.outline);
    return next === 0 || next < gapBetween(own, rival.outline) - SMALL;
  }
}

const without = (held: ReadonlySet<Action>, bad: readonly Action[]): ReadonlySet<Action> =>
  new Set([...held].filter((action) => !bad.includes(action)));
