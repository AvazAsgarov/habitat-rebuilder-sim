/** What two robots do to each other when they meet: who started it, and who moves whom. */
import { rotate, type Vec2, type Vec3 } from '../../shared/math';
import { getRobot } from '../../robots';
import { turnsAbout } from '../../robots/placing';
import { robotOf } from '../../sim/robot-of';
import type { RobotState } from '../../sim/types';
import { otherTeam, TEAMS, type Team } from '../../spec/field';
import {
  CLAW_CLOSES,
  FREE_TO_LEAVE,
  FULL_SPEED,
  FULL_TURN,
  HIT_EQUAL_SHARE,
  HIT_LOOK_BACK,
  HIT_PAUSE,
  HIT_ROOM,
  HIT_SPEED,
  LATELY,
  PUSH_DISTANCE,
  PUSHED_SPEED,
  ROLLS_ON,
} from '../limits';
import type { StateView } from '../state-view';
import { gapBetween } from '../zones';
import { NO_GIFTS, noteGifts, type Gifts } from './gifts';
import { noteTouches, type Touches } from './touches';

/** A way along x and z in metres, and a turn to the left in radians. */
type Way = Vec3;

interface Party {
  /** Match seconds of the last order to its wheels. */
  ordered: number | null;
  /** Its way in the last second, older parts fading out, and the way that its orders explain. */
  way: Way;
  own: Way;
  gripClosed: boolean;
  closedAt: number | null;
  /** How far it has moved the other one in this encounter, along x and z. */
  pushed: Vec2;
  /** When it ran into the other one, or had pushed it away. The last time in this encounter. */
  guiltySince: number | null;
  /** It was a push that made it guilty, and no crash. */
  byPush: boolean;
  /** It has paid and has not backed off since: shoving on costs nothing more. */
  hasPaid: boolean;
  gifts: Gifts;
}

type Motion = Pick<RobotState, 'position' | 'velocity' | 'yawRate'>;

interface Contact {
  /** Teams whose arm, claw or roller touched the other robot. */
  readonly claws: readonly Team[];
  /** The room between the two at that moment, and the most since then, in metres. */
  readonly room: number;
  readonly mostRoom: number;
}

/**
 * Two robots meet with the first touch, and it is over when they were apart for a second. Whoever
 * started it answers for what follows; the other one may push itself free. Every new ram in between
 * is a hit of its own, but it does not clear whoever was guilty before.
 */
export interface Encounter {
  /** Match seconds of the last look; before the first one, null. */
  time: number | null;
  robotsTouch: boolean;
  /** When the two last touched, directly or through pieces between them, and where they stood. */
  touchedAt: number | null;
  metAt: Record<Team, Vec2> | null;
  /** How the two last touched each other directly. Null before that. */
  lastTouch: Contact | null;
  /** Empty as long as nobody can be named, for example when both were put down side by side. */
  starters: readonly Team[];
  /** The moments just before now, with the part of the movement that each robot made by itself. */
  before: readonly { readonly time: number; readonly robots: Record<Team, Motion> }[];
  readonly parties: Record<Team, Party>;
  /** Who touched each piece last. */
  touches: Touches;
}

const newParty = (): Party => ({
  ordered: null,
  way: [0, 0, 0],
  own: [0, 0, 0],
  gripClosed: false,
  closedAt: null,
  pushed: [0, 0],
  guiltySince: null,
  byPush: false,
  hasPaid: false,
  gifts: NO_GIFTS,
});

/** What a robot starts with that has not pushed yet, or that has paid and backed off. */
const NOTHING_DONE = { pushed: [0, 0], hasPaid: false } as const;

export const noEncounter = (): Encounter => ({
  time: null,
  robotsTouch: false,
  touchedAt: null,
  metAt: null,
  lastTouch: null,
  starters: [],
  before: [],
  parties: { blue: newParty(), red: newParty() },
  touches: [],
});

const since = (now: number | null, then: number | null): number =>
  now === null || then === null ? Infinity : now - then;

/** Its wheels do nothing, and it does not roll any more either. */
export const isIdle = ({ time, parties }: Encounter, team: Team): boolean =>
  since(time, parties[team].ordered) >= ROLLS_ON;

/** The other robot touches this one, or did so just now. */
export const isTouched = ({ time, touchedAt }: Encounter): boolean =>
  since(time, touchedAt) < ROLLS_ON;

/**
 * The robot moves by itself. While the two touch, its own orders have to explain most of its way in
 * the last second. Not at each moment: a driver who hammers on the keys while the other one pushes
 * goes nowhere by himself, and a robot rolls on without orders.
 */
export const drives = (encounter: Encounter, team: Team): boolean =>
  doesItself(encounter, team, 0, 2);
const turns = (encounter: Encounter, team: Team): boolean => doesItself(encounter, team, 2, 3);

function doesItself(encounter: Encounter, team: Team, from: number, to: number): boolean {
  if (isIdle(encounter, team)) return false;
  if (!isTouched(encounter)) return true;
  const { way, own } = encounter.parties[team];
  let more = 0;
  for (let i = from; i < to; i++) more += (own[i]! - way[i]! / 2) * way[i]!;
  return more >= 0;
}

/**
 * The other robot is to blame and drives on. In doubt it brings this one wherever the two go now,
 * even if this one's driver happens to press the same way.
 */
export const isShoved = (encounter: Encounter, team: Team): boolean =>
  isTouched(encounter) &&
  encounter.parties[otherTeam(team)].guiltySince !== null &&
  drives(encounter, otherTeam(team));

/** Shows the encounter the next state, before any rule asks about it. */
export function follow(encounter: Encounter, view: StateView): void {
  const { state } = view;
  const { parties } = encounter;
  // A referee may also come in the middle of a match.
  const step = state.time - (encounter.time ?? state.time);
  encounter.time = state.time;
  for (const robot of state.robots) noteDrive(encounter, robot, step);
  encounter.touches = noteTouches(encounter.touches, view, (robot) => answersFor(encounter, robot));
  for (const { team } of state.robots) {
    parties[team].gifts = noteGifts(parties[team].gifts, view, team, {
      isIdle: isIdle(encounter, team),
      touches: encounter.touches,
    });
  }
  if (state.robots.length < 2) return;

  const apart = since(state.time, encounter.touchedAt);
  if (apart >= FREE_TO_LEAVE) encounter.starters = [];
  if (apart >= HIT_PAUSE) {
    for (const team of TEAMS) Object.assign(parties[team], { guiltySince: null, ...NOTHING_DONE });
  }
  if (areLinked(view)) noteMeeting(encounter, view);
  for (const team of TEAMS) {
    if (parties[team].hasPaid && hasBackedOff(encounter, view, team)) {
      Object.assign(parties[team], NOTHING_DONE);
    }
  }

  if (view.robotsTouch && !encounter.robotsTouch) judgeTouch(encounter, view);
  noteRoom(encounter, view);
  encounter.robotsTouch = view.robotsTouch;
  for (const team of TEAMS) {
    if (view.reaching.has(team) && since(state.time, parties[team].closedAt) < CLAW_CLOSES) {
      encounter.starters = [team];
    }
  }
  if (encounter.touchedAt === state.time) {
    for (const robot of state.robots) notePush(encounter, robot, step);
  }
  encounter.before = [
    ...encounter.before.filter(({ time }) => state.time - time < HIT_LOOK_BACK),
    {
      time: state.time,
      robots: { blue: byItself(encounter, view, 'blue'), red: byItself(encounter, view, 'red') },
    },
  ];
}

/**
 * Who answers for what a robot touches: itself, or the other one that shoves it along while its own
 * wheels do nothing. A robot that only stands there answers for its own arm.
 */
function answersFor(encounter: Encounter, robot: RobotState): Team {
  const { team, velocity, yawRate } = robot;
  const other = otherTeam(team);
  const speed = Math.hypot(velocity[0], velocity[2]) + Math.abs(yawRate) * axleOf(robot);
  const isPushed = speed > PUSHED_SPEED && isTouched(encounter) && !isIdle(encounter, other);
  return isPushed && isIdle(encounter, team) ? other : team;
}

/**
 * Follows how far the two have got away from each other since their last touch. Where a claw touched,
 * the claw has to be away: a robot that turns on the spot keeps the distance of the drivetrains.
 */
function noteRoom(encounter: Encounter, view: StateView): void {
  const { lastTouch } = encounter;
  if (view.robotsTouch) {
    const claws = [...view.reaching];
    const room = roomBetween(view, claws);
    encounter.lastTouch = { claws, room, mostRoom: room };
  } else if (lastTouch) {
    const mostRoom = Math.max(lastTouch.mostRoom, roomBetween(view, lastTouch.claws));
    encounter.lastTouch = { ...lastTouch, mostRoom };
  }
}

function noteMeeting(encounter: Encounter, { state }: StateView): void {
  encounter.touchedAt = state.time;
  encounter.metAt = {
    blue: frontAxle(robotOf(state, 'blue')),
    red: frontAxle(robotOf(state, 'red')),
  };
}

/**
 * Its own way back since the last touch counts, and not the room between the two: a robot that was
 * rammed can roll ahead, and whoever catches up with it is still at the same push.
 */
function hasBackedOff({ metAt }: Encounter, { state }: StateView, team: Team): boolean {
  if (!metAt) return false;
  const other = metAt[otherTeam(team)];
  const now = frontAxle(robotOf(state, team));
  return distance(now, other) - distance(metAt[team], other) >= HIT_ROOM;
}

function roomBetween(view: StateView, claws: readonly Team[]): number {
  if (claws.length === 0) {
    return gapBetween(robotOf(view.state, 'blue').footprint, robotOf(view.state, 'red').footprint);
  }
  const rooms = claws.map((team) =>
    gapBetween(
      [flat(robotOf(view.state, team).toolPoint)],
      robotOf(view.state, otherTeam(team)).footprint,
    ),
  );
  return Math.min(...rooms);
}

const wereClearlyApart = ({ lastTouch }: Encounter): boolean =>
  lastTouch !== null && lastTouch.mostRoom - lastTouch.room >= HIT_ROOM;

/** The two touch, directly or through pieces that lie against each other. */
function areLinked(view: StateView): boolean {
  if (view.robotsTouch) return true;
  const chain = new Set(view.onRobot.blue);
  // The loop also visits what is added while it runs.
  for (const id of chain) {
    if (view.onRobot.red.has(id)) return true;
    for (const next of view.neighbours(id)) chain.add(next);
  }
  return false;
}

function noteDrive(encounter: Encounter, robot: RobotState, step: number): void {
  const party = encounter.parties[robot.team];
  const { drive, yawRate, gripClosed } = robot;
  if (drive.forward !== 0 || drive.turn !== 0) party.ordered = encounter.time;
  if (gripClosed && !party.gripClosed) party.closedAt = encounter.time;
  party.gripClosed = gripClosed;

  const [x, , z] = rotate(robot.rotation, [1, 0, 0]);
  const forward = explained(
    drive.forward * FULL_SPEED,
    robot.velocity[0] * x + robot.velocity[2] * z,
  );
  const turn = explained(drive.turn * FULL_TURN, yawRate);
  const fade = Math.max(0, 1 - step / LATELY);
  const add = (sum: Way, way: Way): Way => [
    sum[0] * fade + way[0] * step,
    sum[1] * fade + way[1] * step,
    sum[2] * fade + way[2] * step,
  ];
  party.own = add(party.own, [forward * x, forward * z, turn]);
  party.way = add(party.way, [...travel(encounter, robot), yawRate]);
}

/**
 * The speed that an order explains. It may be twice the real one: a robot rolls on after an order at
 * least as far as it came during it. An order against the movement counts in full.
 */
const explained = (order: number, speed: number): number =>
  order * speed > 0 ? Math.sign(order) * Math.min(Math.abs(order), 2 * Math.abs(speed)) : order;

/** From the middle of a robot forward to the axle around which it turns, in metres. */
const axleOf = ({ robotId }: RobotState): number => turnsAbout(getRobot(robotId));

/** The middle of that axle on the floor. It stays where it is when the robot turns round. */
export function frontAxle(robot: RobotState): Vec2 {
  const [x, , z] = robot.position;
  const [ahead, , aside] = rotate(robot.rotation, [axleOf(robot), 0, 0]);
  return [x + ahead, z + aside];
}

/** How fast a robot moves along x and z. One that turns by itself swings round its front axle. */
function travel(encounter: Encounter, robot: RobotState): Vec2 {
  const { team, rotation, velocity, yawRate } = robot;
  const swing = turns(encounter, team) ? yawRate * axleOf(robot) : 0;
  const [x, , z] = rotate(rotation, [1, 0, 0]);
  return [velocity[0] + swing * z, velocity[2] - swing * x];
}

/** Adds what the other robot does to this one. */
function notePush(encounter: Encounter, robot: RobotState, step: number): void {
  const { starters, parties } = encounter;
  const pusher = otherTeam(robot.team);
  if (isIdle(encounter, pusher) || drives(encounter, robot.team)) return;
  if (starters.length > 0 && !starters.includes(pusher)) return;
  const { pushed } = parties[pusher];
  const [x, z] = travel(encounter, robot);
  parties[pusher].pushed = [pushed[0] + x * step, pushed[1] + z * step];
  if (Math.hypot(...parties[pusher].pushed) <= PUSH_DISTANCE) return;
  const { hasPaid, guiltySince } = parties[pusher];
  // Whoever only drives off and drags the other one along does not come back for a second push.
  if (!hasPaid && (guiltySince === null || isPushedAway(encounter, pusher))) {
    Object.assign(parties[pusher], { guiltySince: encounter.time, byPush: true, hasPaid: true });
  }
  if (starters.length === 0) encounter.starters = [pusher];
}

/** The other one went away from the pusher, and not after it. */
function isPushedAway({ metAt, parties }: Encounter, pusher: Team): boolean {
  if (!metAt) return false;
  const [from, to] = [metAt[pusher], metAt[otherTeam(pusher)]];
  const [x, z] = parties[pusher].pushed;
  return x * (to[0] - from[0]) + z * (to[1] - from[1]) > 0;
}

/** Nobody counts for the speed that something else gave it. */
function byItself(encounter: Encounter, view: StateView, team: Team): Motion {
  const { position, velocity, yawRate } = robotOf(view.state, team);
  return {
    position,
    velocity: drives(encounter, team) ? velocity : [0, 0, 0],
    yawRate: turns(encounter, team) ? yawRate : 0,
  };
}

const STILL: Record<Team, number> = { blue: 0, red: 0 };

/** Names who brought the speed into this touch, and judges whether it was a hit. */
function judgeTouch(encounter: Encounter, view: StateView): void {
  const { blue, red } = encounter.before
    .map(({ robots }) => closing(view, robots))
    .reduce((best, next) => (next.blue + next.red > best.blue + best.red ? next : best), STILL);
  const brought = { blue, red };
  const fast = TEAMS.filter(
    (team) => brought[team] > 0 && brought[team] >= HIT_EQUAL_SHARE * brought[otherTeam(team)],
  );
  if (encounter.starters.length === 0) encounter.starters = fast;
  if (blue + red <= HIT_SPEED) return;
  // Backing off and ramming again is no part of the first crash.
  const isNew = wereClearlyApart(encounter);
  for (const team of fast) {
    if (!encounter.starters.includes(team)) continue;
    const party = encounter.parties[team];
    if (isNew || !party.hasPaid) {
      Object.assign(party, { guiltySince: encounter.time, byPush: false, hasPaid: true });
    }
  }
}

const flat = ([x, , z]: Vec3): Vec2 => [x, z];
const distance = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The claw that touches, or else the corner of a drivetrain that is nearest to the other robot. */
function meetingPoint({ state, reaching }: StateView): Vec2 {
  const claw = state.robots.find(({ team }) => reaching.has(team));
  if (claw) return flat(claw.toolPoint);
  const [one, other] = [state.robots[0]!, state.robots[1]!];
  const near = (robot: RobotState, to: RobotState): [Vec2, number] =>
    robot.footprint
      .map((corner): [Vec2, number] => [corner, distance(corner, flat(to.position))])
      .reduce((best, next) => (next[1] < best[1] ? next : best));
  const [a, b] = [near(one, other), near(other, one)];
  return a[1] < b[1] ? a[0] : b[0];
}

/**
 * How fast two robots bring the place where they touch towards each other, in m/s, each with its
 * share; negative means away. Driving and turning both count, so a claw that swings round has speed
 * although the middle of its robot stands still.
 */
function closing(view: StateView, robots: Record<Team, Motion>): Record<Team, number> {
  const at = meetingPoint(view);
  const blue = flat(robotOf(view.state, 'blue').position);
  const red = flat(robotOf(view.state, 'red').position);
  const between = distance(blue, red) || 1;
  const towardsRed = ({ position, velocity, yawRate }: Motion): number =>
    ((velocity[0] + yawRate * (at[1] - position[2])) * (red[0] - blue[0]) +
      (velocity[2] - yawRate * (at[0] - position[0])) * (red[1] - blue[1])) /
    between;
  return { blue: towardsRed(robots.blue), red: -towardsRed(robots.red) };
}
