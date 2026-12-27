/** The last word on the driving keys: into the other robot only to get free. */
import type { Vec2 } from '../../shared/math';
import { convexHull } from '../../sim/geometry';
import { rollOut, swingOut } from '../autopilot/driving';
import type { Player } from '../autopilot/player';
import type { Action, PlayerInput } from '../types';
import type { Contact } from './contact';
import { CLOSEST, gapBetween, leadsInto, moved, outlineOf, turned, type Outline } from './outline';
import { rivalNear, type Rival } from './rival';

/** A robot rolls and swings up to a tenth farther than its driver expects. So this much is safe. */
const SAFE = 1.15;
/** One more step in this direction, for the key that is still down now. */
const STEP = 0.02;
const STEP_TURN = 0.05;
/** It looks at a turn in so many places on the way to a stop. */
const SHARES = [1 / 3, 2 / 3, 1] as const;
/** With less than this left to go, in metres and radians, it as good as stands. */
const ROLLS = 0.01;
const SWINGS = 0.02;
/** From this turning speed on, in rad/s, the wheels slip aside. */
const SLIPS = 1;
/** A gap that shrinks by less than this stays the same, in metres. */
const SMALL = 0.0005;

const DRIVING = ['forward', 'back', 'left', 'right'] as const;

/** The driving keys that would bring this robot closer to the other one now. */
export function keysInto(player: Player, keys: readonly Action[] = DRIVING): ReadonlySet<Action> {
  const rival = rivalNear(player);
  if (!rival) return new Set();
  const own = outlineOf(player.own);
  const isBad = (key: Action): boolean =>
    key === 'forward' || key === 'back'
      ? drivesInto(player, own, rival, key === 'forward' ? 1 : -1)
      : turnsInto(player, own, rival, key === 'left' ? 1 : -1);
  return new Set(keys.filter(isBad));
}

export class Caution {
  /** Match time since which it stands because the other robot is in the way of the keys, or null. */
  blockedSince: number | null = null;

  constructor(
    private readonly player: Player,
    private readonly contact: Contact,
  ) {}

  /** The same keys without those that would do harm. */
  check(keys: PlayerInput): PlayerInput {
    const { held } = keys;
    const driving = DRIVING.filter((key) => held.has(key));
    if (driving.length === 0) return keys;
    const bad = this.contact.mayPush ? new Set<Action>() : keysInto(this.player, driving);
    const left = new Set([...held].filter((key) => !bad.has(key)));
    if (left.size === held.size || [...bad].some((key) => rollsOn(this.player, key)))
      this.blockedSince = null;
    else this.blockedSince ??= this.player.time;
    return left.size === held.size ? keys : { ...keys, held: left };
  }
}

/** Without the key the robot still goes on in this direction, and it may arrive where it wants. */
function rollsOn(player: Player, key: Action): boolean {
  if (key === 'forward' || key === 'back')
    return rollOut(player) * (key === 'forward' ? 1 : -1) > ROLLS;
  return swingOut(player) * (key === 'left' ? 1 : -1) > SWINGS;
}

/**
 * It may not get closer than this. When the other robot comes here anyway, it does not help to stop
 * for it far ahead: then only the place counts where that one is now.
 */
function leastGap(own: Outline, rival: Rival): number {
  const now = gapBetween(own, rival.outline);
  const comesHere = gapBetween(own, rival.soon) < CLOSEST;
  return (comesHere ? Math.min(now, CLOSEST) : now) - SMALL;
}

function drivesInto(player: Player, own: Outline, rival: Rival, sign: 1 | -1): boolean {
  const { heading } = player.stand;
  const ahead = (way: number): Vec2 => [
    sign * way * Math.cos(heading),
    -sign * way * Math.sin(heading),
  ];
  const stop = SAFE * Math.max(0, sign * rollOut(player)) + STEP;
  const swept = convexHull([...own, ...moved(own, ahead(stop))]);
  if (gapBetween(swept, rival.soon) >= CLOSEST) return false;
  // It is already close. Then it may still drive along the other robot or away from it.
  if (gapBetween(own, rival.outline) > 0)
    return gapBetween(swept, rival.outline) < leastGap(own, rival);
  if (gapBetween(moved(own, ahead(STEP)), rival.outline) > 0) return false;
  const [x, , z] = player.own.position;
  return leadsInto([x, z], heading, sign, rival.outline);
}

/**
 * The point that it turns around: the middle of its axle. But in a fast turn the wheels slip, and
 * then it is the point that stands still at this moment.
 */
function pivotOf({ stand, own }: Player): Vec2 {
  const { position, velocity, yawRate } = own;
  if (Math.abs(yawRate) < SLIPS) return [stand.x, stand.z];
  return [position[0] + velocity[2] / yawRate, position[2] - velocity[0] / yawRate];
}

function turnsInto(player: Player, own: Outline, rival: Rival, sign: 1 | -1): boolean {
  const pivot = pivotOf(player);
  const swing = SAFE * Math.max(0, sign * swingOut(player)) + STEP_TURN;
  const on = SHARES.map((share) => turned(own, pivot, sign * share * swing));
  if (gapBetween(convexHull([...own, ...on.flat()]), rival.soon) >= CLOSEST) return false;
  // A robot that touches the other one would shove it with a corner.
  const least = Math.min(...on.map((outline) => gapBetween(outline, rival.outline)));
  return least === 0 || least < leastGap(own, rival);
}
