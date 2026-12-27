/** Driving with the same keys as a student: turn, follow a route, and bring the hand over a spot. */
import { wrapAngle, type Vec2 } from '../../shared/math';
import { BUMPER } from '../../spec/field';
import { degrees } from '../../spec/units';
import { PACINGS } from '../pace';
import { needsSlowKey } from '../slow-bumper';
import type { Action } from '../types';
import type { Keys, Player, Stand } from './player';
import { inHand } from './sight';

/** A straight way to a point for the axle around which the robot turns. */
export interface Leg {
  readonly to: Vec2;
  readonly backwards: boolean;
  /**
   * The robot drives off as soon as it looks this close to the way, in radians, and steers the rest of
   * the turn. Missing: it first turns on the spot until it looks there.
   */
  readonly rolling?: number;
}

type Point = Pick<Stand, 'x' | 'z'>;

export const headingTo = (from: Point, [x, z]: Vec2): number => Math.atan2(from.z - z, x - from.x);

/** The way the robot has to look on a leg. */
export const headingOn = (from: Point, { to, backwards }: Leg): number =>
  wrapAngle(headingTo(from, to) + (backwards ? Math.PI : 0));

/** Up to this angle the robot steers into the next leg without stopping. */
export const BEND = degrees(25);

/** The robot can steer from this leg into the next one. */
function flowsInto(start: Point, leg: Leg, next: Leg): boolean {
  const corner = { x: leg.to[0], z: leg.to[1] };
  const change = wrapAngle(headingOn(corner, next) - headingOn(start, leg));
  return leg.backwards === next.backwards && Math.abs(change) < BEND;
}

/**
 * Metres that the robot still rolls, and radians that it still turns, when the keys are let go now.
 * The numbers were fitted to the finished robots at full pace, which all have the same chassis. At a
 * gentler pace the power goes away sooner.
 */
export function rollOut(player: Player): number {
  const power = player.command.forward;
  const { driveStop, drive } = PACINGS[player.options.pace];
  const share = driveStop / drive / (PACINGS.full.driveStop / PACINGS.full.drive);
  return 0.108 * speedOf(player) + share * (0.16 + 0.04 * power * power) * power * Math.abs(power);
}
export function swingOut(player: Player): number {
  const power = player.command.turn;
  const { turnStop, turn } = PACINGS[player.options.pace];
  const share = turnStop / turn / (PACINGS.full.turnStop / PACINGS.full.turn);
  return 0.076 * player.own.yawRate + share * 3.3 * power ** 3;
}

/**
 * Something is in the way when a movement takes longer than this: seconds in any case, and for each
 * radian and metre, and for a bumper that it has to cross slowly.
 */
const PATIENCE = { least: 1.2, turn: 1, drive: 1.8, bumper: 4 } as const;
/** The robot has come to rest when it has been in place for this long. */
const CALM = 0.05;
/** Slower than this it stands, in m/s and rad/s. */
const STANDS = { speed: 0.02, rate: 0.1 } as const;
/** Slower than this a turn does not carry the robot away. */
const ROLLS = 0.35;
const FINE_TURN = degrees(3);

const speedOf = ({ own, stand: { heading } }: Player): number =>
  own.velocity[0] * Math.cos(heading) - own.velocity[2] * Math.sin(heading);

/** Turns on the spot. `heading` is asked again all the time, because the robot may slide. */
export function* turnTo(player: Player, heading: () => number, exact = degrees(0.5)): Keys {
  const angle = Math.abs(wrapAngle(heading() - player.stand.heading));
  const end = player.time + PATIENCE.least + PATIENCE.turn * angle;
  let calmSince = player.time;
  while (player.time < end && player.time - calmSince < CALM) {
    const error = wrapAngle(heading() - player.stand.heading);
    const rate = player.own.yawRate;
    if (Math.abs(error) > exact || Math.abs(rate) > STANDS.rate) calmSince = player.time;
    const left = error - swingOut(player);
    const key: Action = left > 0 ? 'left' : 'right';
    if (Math.abs(left) < 0.7 * exact) yield* player.hold();
    else if (Math.abs(left) < FINE_TURN) yield* player.hold(key, 'slow');
    else yield* player.hold(key);
  }
}

/** Turns until it looks roughly there, and turns on. */
function* turnTowards(player: Player, heading: () => number, roughly: number): Keys {
  const end = player.time + PATIENCE.least + PATIENCE.turn * Math.PI;
  while (player.time < end) {
    const error = wrapAngle(heading() - player.stand.heading);
    if (Math.abs(error) < roughly) return;
    yield* player.hold(error > 0 ? 'left' : 'right');
  }
}

/**
 * Drives along the legs. Between two legs that hardly bend the robot does not stop. False when
 * something in the way ends the drive early.
 */
export function* follow(player: Player, legs: readonly Leg[]): Keys<boolean> {
  let flows = false;
  for (const [i, leg] of legs.entries()) {
    if (!flows) {
      yield* player.think();
      const heading = () => headingOn(player.stand, leg);
      if (leg.rolling) yield* turnTowards(player, heading, leg.rolling);
      else yield* turnTo(player, heading, degrees(2));
    }
    const start = player.stand;
    const next = legs[i + 1];
    flows = next !== undefined && flowsInto(start, leg, next);
    if (!(yield* along(player, start, leg, flows))) return false;
    // Turning while it still rolls would take it somewhere else.
    const end = player.time + PATIENCE.least;
    while (!flows && player.time < end && Math.abs(speedOf(player)) > ROLLS) yield* player.hold();
  }
  return true;
}

/** Straight back, a number of metres. */
export function* backOff(player: Player, way: number): Keys {
  const { x, z, heading } = player.stand;
  const to: Vec2 = [x - way * Math.cos(heading), z + way * Math.sin(heading)];
  yield* follow(player, [{ to, backwards: true }]);
}

/** On this way before the bumper, in metres, a robot at full speed gets slow. */
const SLOWS_DOWN = 0.25;

/**
 * While the middle of the first wheels is there, in metres before and behind the middle of the bumper,
 * a robot has to be slow. The other wheels come before it is fast again.
 */
const CLIMBS = { before: 0.2, behind: 0.1 } as const;

const isCareful = (player: Player): boolean =>
  player.options.overBumper !== 'fast' &&
  needsSlowKey(player.robot, inHand(player).size, player.options.pace);

/** The place where it holds the slow key. `dz`: how the way runs along z. */
function isAtBumper(player: Player, dz: number, backwards: boolean): boolean {
  const { stand, shape, options } = player;
  const { body, wheels } = shape;
  const left = (BUMPER.centerZ - stand.z) * (dz < 0 ? -1 : 1);
  if (options.overBumper === 'briefly') {
    const first = left - (backwards ? -wheels.back : wheels.front);
    return first < CLIMBS.before && first > -CLIMBS.behind;
  }
  // Some part of the robot is on the bumper or will be there soon.
  const [ahead, behind] = backwards ? [-body.back, body.front] : [body.front, -body.back];
  return left < BUMPER.width / 2 + ahead + SLOWS_DOWN && left > -BUMPER.width / 2 - behind;
}

/** How far ahead on the line the driver looks, and how close it has to come to a bend. */
const LOOK_AHEAD = 0.35;
const CORNER = 0.12;

function* along(
  player: Player,
  start: Stand,
  { to, backwards }: Leg,
  flows: boolean,
): Keys<boolean> {
  const way = Math.hypot(to[0] - start.x, to[1] - start.z);
  if (way < 0.01) return true;
  const [dx, dz] = [(to[0] - start.x) / way, (to[1] - start.z) / way];
  const crosses = (start.z - BUMPER.centerZ) * (to[1] - BUMPER.centerZ) < 0;
  const patience = PATIENCE.least + (crosses && isCareful(player) ? PATIENCE.bumper : 0);
  const end = player.time + patience + PATIENCE.drive * way;
  while (player.time < end) {
    const now = player.stand;
    const done = (now.x - start.x) * dx + (now.z - start.z) * dz;
    const rolls = Math.abs(rollOut(player));
    if (way - done < (flows ? CORNER : rolls)) return true;
    const ahead = done + LOOK_AHEAD;
    const line: Vec2 = [start.x + ahead * dx, start.z + ahead * dz];
    const heading = headingOn(now, { to: line, backwards });
    const slow: Action[] = isAtBumper(player, dz, backwards) && isCareful(player) ? ['slow'] : [];
    yield* player.hold(backwards ? 'back' : 'forward', ...slow, ...steer(player, heading));
  }
  return false;
}

/**
 * Turn keys that bring a driving robot back on course. The easy level turns a robot without turn
 * keys towards the nearest quarter turn, so a driver has to hold against it all the way.
 */
function steer(player: Player, heading: number, exact = degrees(1.2)): Action[] {
  const left = wrapAngle(heading - player.stand.heading) - swingOut(player);
  if (Math.abs(left) < exact) return [];
  return [left > 0 ? 'left' : 'right'];
}

/** Farther away than this the robot corrects its direction while it drives. */
const STEER_FROM = 0.1;

/** Farther beside the spot than this the hand does not go down at all, in metres. */
const TOO_FAR = 0.01;

/**
 * Drives until the hand comes down exactly on a spot, `reach` metres ahead of the axle. False when
 * something keeps the robot from getting there.
 */
export function* bringHand(player: Player, spot: Vec2, reach: number): Keys<boolean> {
  const { exact } = player.options.care;
  const heading = () => headingTo(player.stand, spot);
  const ahead = () => Math.hypot(spot[0] - player.stand.x, spot[1] - player.stand.z) - reach;
  const aside = () => reach * wrapAngle(heading() - player.stand.heading);
  yield* player.think();
  for (let tries = 0; tries < 2; tries++) {
    const fine = (0.7 * exact) / reach;
    yield* turnTo(player, heading, ahead() > STEER_FROM ? degrees(2) : fine);
    yield* close(player, ahead, heading, fine);
    if (Math.hypot(aside(), ahead()) < 1.5 * exact) return true;
  }
  return Math.hypot(aside(), ahead()) < TOO_FAR;
}

/** Closes a gap straight ahead or behind and stops without rolling past. */
function* close(player: Player, gap: () => number, heading: () => number, fine: number): Keys {
  const { exact, slowWithin } = player.options.care;
  const end = player.time + PATIENCE.least + PATIENCE.drive * Math.abs(gap());
  let calmSince = player.time;
  while (player.time < end && player.time - calmSince < CALM) {
    const speed = speedOf(player);
    const left = gap() - rollOut(player);
    if (Math.abs(gap()) > exact || Math.abs(speed) > STANDS.speed) calmSince = player.time;
    const drive: Action = left > 0 ? 'forward' : 'back';
    const turns = steer(player, heading(), gap() > STEER_FROM ? degrees(1.2) : fine);
    if (Math.abs(left) < 0.7 * exact) yield* player.hold();
    else if (Math.abs(left) < slowWithin) yield* player.hold(drive, 'slow', ...turns);
    else yield* player.hold(drive, ...turns);
  }
}
