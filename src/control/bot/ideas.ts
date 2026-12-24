/** Ways that the robot could take: legs from one turning place to the next. */
import { wrapAngle, type Vec2 } from '../../shared/math';
import type { Team } from '../../spec/field';
import { degrees } from '../../spec/units';
import { BEND, headingOn, type Leg } from '../autopilot/driving';
import { driveSeconds, SPEED, turnSeconds } from '../autopilot/ground';
import type { Player, Stand } from '../autopilot/player';

/** Straight ahead or back out of a gap, in metres. */
const FIRST = [-0.12, -0.25, -0.42, -0.6, 0.15, 0.35, 0.6];
/** Places to turn, in the lane and in the own half of the nursery; x counts from the middle. */
const TURN_X = [0.32, 0.56, 0.8, 0.98, 1.12, 1.28, 1.42];
const TURN_Z = [0.7, 0.9, 1.1, 1.35];
/** Rather than turn farther than this, the robot drives the other way round. */
const TURNED = degrees(115);
/** Legs with the time that they take at least, if nothing is in the way. */
export interface Idea {
  readonly before: Idea | null;
  readonly leg: Leg | null;
  readonly end: Stand;
  readonly seconds: number;
  /** Seconds with damage, once somebody has looked. */
  cost: number | null;
}

/** The direction from the middle of the field to the own side, along x. */
export const towards = (team: Team): 1 | -1 => (team === 'blue' ? -1 : 1);

export const pointAhead = ({ x, z, heading }: Stand, way: number): Vec2 => [
  x + way * Math.cos(heading),
  z - way * Math.sin(heading),
];

export function secondsFor(
  from: Stand,
  leg: Leg,
  before: Leg | null,
): { end: Stand; time: number } {
  const heading = headingOn(from, leg);
  const angle = wrapAngle(heading - from.heading);
  const way = Math.hypot(leg.to[0] - from.x, leg.to[1] - from.z);
  const flows = before?.backwards === leg.backwards && Math.abs(angle) < BEND;
  return {
    end: { x: leg.to[0], z: leg.to[1], heading },
    time: flows ? way / SPEED : turnSeconds(angle) + driveSeconds(way),
  };
}

export function longer(before: Idea, leg: Leg): Idea {
  const next = secondsFor(before.end, leg, before.leg);
  return { before, leg, end: next.end, seconds: before.seconds + next.time, cost: null };
}

export const standing = ({ stand }: Player): Idea => ({
  before: null,
  leg: null,
  end: stand,
  seconds: 0,
  cost: 0,
});

/** Straight ahead, or back when it is negative. */
export const straight = (from: Idea, way: number): Idea =>
  longer(from, { to: pointAhead(from.end, way), backwards: way < 0 });

export const legsOf = ({ before, leg }: Idea): Leg[] =>
  before && leg ? [...legsOf(before), leg] : [];

/** Everything that could be the way to a place from which the robot goes on. */
export function ideasFrom(player: Player): Idea[] {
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
