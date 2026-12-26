/** The last word on the driving keys: into the other robot only to get free. */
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
  /** Match time since which the other robot has been in the way of the keys, or null. */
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
    if (left.size === held.size) this.blockedSince = null;
    else this.blockedSince ??= this.player.time;
    return left.size === held.size ? keys : { ...keys, held: left };
  }
}

function drivesInto(player: Player, own: Outline, rival: Rival, sign: 1 | -1): boolean {
  const { stand, own: robot } = player;
  const [cos, sin] = [Math.cos(stand.heading), Math.sin(stand.heading)];
  const ahead = (way: number): Vec2 => [sign * way * cos, -sign * way * sin];
  const speed = robot.velocity[0] * cos - robot.velocity[2] * sin;
  const stop = wayToStop(Math.max(0, speed * sign)) + STEP;
  const swept = convexHull([...own, ...moved(own, ahead(stop))]);
  if (gapBetween(swept, rival.soon) >= ROOM) return false;
  // It is already close. Then it may still drive along the other robot or away from it.
  const next = gapBetween(moved(own, ahead(STEP)), rival.outline);
  if (next > 0) return next < gapBetween(own, rival.outline) - SMALL;
  const [x, , z] = robot.position;
  return leadsInto([x, z], stand.heading, sign, rival.outline);
}

function turnsInto(player: Player, own: Outline, rival: Rival, sign: 1 | -1): boolean {
  const { stand, own: robot } = player;
  const swing = swingToStop(Math.max(0, robot.yawRate * sign)) + STEP_TURN;
  const at = (angle: number) => turned(own, [stand.x, stand.z], sign * angle);
  const swept = convexHull([...own, ...at(swing / 2), ...at(swing)]);
  if (gapBetween(swept, rival.soon) >= ROOM) return false;
  // A robot that touches the other one would shove it with a corner.
  const next = gapBetween(at(STEP_TURN), rival.outline);
  return next === 0 || next < gapBetween(own, rival.outline) - SMALL;
}
