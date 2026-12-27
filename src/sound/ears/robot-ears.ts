/**
 * Listens to one robot. It only looks at where its parts are in every picture: what turns, slides,
 * rolls and is stopped by something. So a bot, a friend and a replay sound without anybody telling
 * how, and nothing can be heard that cannot be seen.
 */
import { isPowered, type Joint, type PoweredJoint, type RobotDefinition } from '../../robots/types';
import { BUMPER, CONTAINER_SPOTS, FIELD_SIZE } from '../../spec/field';
import { SERVO } from '../../spec/kit';
import { dot, sub, type Vec3 } from '../../shared/math';
import { STRIDE } from '../../sim/frame';
import type { KnockName } from '../make/knocks';
import { directionOf, turnOf, wayOf, wrapped } from './places';

/** One blow, with its speed in m/s. */
export interface Blow {
  readonly name: KnockName;
  readonly speed: number;
  /** Across the field, in metres from its middle. */
  readonly x: number;
}

export interface RobotNoise {
  /** Turns of the wheels a second, positive forwards. */
  left: number;
  right: number;
  /** Turns a second of the arm or the lift, positive upwards. */
  lever: number;
  /** Turns a second of the rollers that pull pieces in. */
  rollers: number;
  /** The faster one of the servos, as turns a second of its shaft. */
  servo: number;
  /** The servos of the hand stand and push: against a piece, or against the band that closes them. */
  holds: boolean;
  /** m/s over the ground. */
  rolls: number;
  /** m/s between the wheels and the ground. */
  slips: number;
  /** Share of the wheels on the bumper. */
  onBumper: number;
  /** Where it is across the field, in metres from the middle. */
  x: number;
  /** What hit it, or what it hit, since the last picture. */
  blows: Blow[];
}

/** Farther than this in one picture is no movement: a rescue, or the way back in time. */
const JUMP = 0.2;
/** Slower than this share of its full speed, a servo only trembles under the load. */
const TREMBLE = 0.05;
/** m/s that a wheel loses at once, up or down. A robot that drives on flat foam stays far below. */
const BUMP = 0.16;
/**
 * m/s that a robot loses at once, sideways or ahead. Tyres on foam can brake it by about 9 m/s2, and
 * that is 0.15 m/s from one picture to the next.
 */
const HIT = 0.32;
/** Seconds without a second blow of the same kind. The sound of the first one is still there. */
const REST = 0.09;
/** Metres between the middles of two robots that touch, at most. */
const TOUCH = 0.72;
/** From the middle of a robot to its farthest corner of the drive base. */
const HALF_ROBOT = 0.27;

/** m/s of a finger that closes, and of one that has met something. */
const CLOSES = 0.05;
const HOLDS = 0.015;
/** Metres that a finger comes in for a grip, at least. */
const CLOSING = 0.006;
/** Metres. Closer than this to its closed place, a finger holds nothing. */
const EMPTY = 0.004;
/** Metres. So much less open than the narrowest open hand, a finger was stopped by a piece. */
const STOPPED = 0.004;

const Z: Vec3 = [0, 0, 1];
const X: Vec3 = [1, 0, 0];

interface Probe {
  readonly parent: number;
  readonly child: number;
  readonly joint: PoweredJoint;
  readonly voice: 'lever' | 'rollers' | 'servo';
  /** Distance of the two parts while the joint is at zero. */
  readonly zero: number;
  before: number;
}

interface WheelProbe {
  readonly at: number;
  readonly side: 'left' | 'right';
  readonly radius: number;
  turned: number;
  x: number;
  y: number;
  z: number;
  /** m/s upwards. */
  rises: number;
  rest: number;
}

export class RobotEars {
  readonly noise: RobotNoise = {
    left: 0,
    right: 0,
    lever: 0,
    rollers: 0,
    servo: 0,
    holds: false,
    rolls: 0,
    slips: 0,
    onBumper: 0,
    x: 0,
    blows: [],
  };
  private readonly probes: readonly Probe[];
  private readonly wheels: readonly WheelProbe[];
  /** One finger speaks for the whole hand. */
  private readonly finger: Probe | undefined;
  private readonly closed: number;
  /** The narrowest open hand. */
  private readonly open: number;
  private readonly closedByBand: boolean;
  private closing = false;
  /** Where the finger is on its way, in metres. */
  private opening = 0;
  /** The farthest that it was open since it closed last. */
  private widest = 0;
  private known = false;
  /** Speed over the ground in the last picture. */
  private vx = 0;
  private vz = 0;
  private moving = false;
  private rest = 0;
  private x = 0;
  private z = 0;

  constructor(robot: RobotDefinition) {
    const partAt = new Map(robot.parts.map(({ id }, i) => [id, i]));
    this.probes = robot.joints.flatMap((joint): Probe[] => {
      // A bar that only moves along with another part makes no sound.
      if (!isPowered(joint)) return [];
      const voice = voiceOf(joint);
      const [parent, child] = [partAt.get(joint.parent)!, partAt.get(joint.child)!];
      return [{ parent, child, joint, voice, zero: zeroOf(robot, joint), before: 0 }];
    });
    const { joints, closed, closedByBand = false } = robot.gripper;
    this.finger = this.probes.find(({ joint }) => joint.id === joints[0]);
    this.closed = closed;
    this.open = Math.min(...Object.values(robot.poses).map(({ open }) => open));
    this.closedByBand = closedByBand;
    this.wheels = robot.wheels.map(({ side, radius }, i) => ({
      at: robot.parts.length + i,
      side,
      radius,
      turned: 0,
      x: 0,
      y: 0,
      z: 0,
      rises: 0,
      rest: 0,
    }));
  }

  /** The next picture shows something else than the one before. */
  forget(): void {
    this.known = false;
  }

  /** `dt`: seconds of the match since the last picture. `others`: the other robots in this one. */
  hear(values: Float32Array, dt: number, others: readonly Float32Array[]): RobotNoise {
    const { noise } = this;
    noise.blows = [];
    const [x, z] = [values[0]!, values[2]!];
    const jumped = this.known && Math.hypot(x - this.x, z - this.z) > JUMP;
    if (!this.known || jumped) {
      this.start(values);
      // Its team has set it down.
      if (jumped) noise.blows.push({ name: 'bump', speed: 0.5, x });
      return noise;
    }
    noise.x = x;
    this.hearJoints(values, dt);
    this.hearHand(values, dt, x);
    this.hearWheels(values, dt);
    this.hearHits(values, dt, others);
    [this.x, this.z] = [x, z];
    return noise;
  }

  private start(values: Float32Array): void {
    const { noise } = this;
    noise.left = noise.right = noise.lever = noise.rollers = noise.servo = 0;
    noise.rolls = noise.slips = 0;
    noise.holds = false;
    noise.x = values[0]!;
    for (const probe of this.probes) probe.before = placeOf(values, probe);
    if (this.finger) this.opening = this.widest = this.finger.before - this.finger.zero;
    this.closing = false;
    for (const wheel of this.wheels) {
      wheel.turned = turnOf(values, 0, wheel.at, Z);
      const at = wheel.at * STRIDE;
      [wheel.x, wheel.y, wheel.z] = [values[at]!, values[at + 1]!, values[at + 2]!];
      wheel.rises = 0;
    }
    [this.x, this.z] = [values[0]!, values[2]!];
    this.known = true;
    this.moving = false;
  }

  /** The fingers close and are stopped: by what they hold, or by each other. */
  private hearHand(values: Float32Array, dt: number, x: number): void {
    const { finger } = this;
    if (!finger) return;
    const now = placeOf(values, finger) - finger.zero;
    const speed = (this.opening - now) / dt;
    this.opening = now;
    this.widest = Math.max(this.widest, now);
    this.noise.holds = Math.abs(speed) < HOLDS && this.isUnderLoad(now);
    if (speed > CLOSES) this.closing = true;
    if (!this.closing || speed > HOLDS) return;
    this.closing = false;
    const way = this.widest - now;
    this.widest = now;
    // On the bumper the fingers tremble, and that is no grip.
    if (way < CLOSING) return;
    const isEmpty = now < this.closed + EMPTY;
    this.noise.blows.push({ name: isEmpty ? 'clack' : 'grab', speed: 1, x });
  }

  /** A hand that a band closes works to stay open. Every other hand works to hold a piece. */
  private isUnderLoad(opening: number): boolean {
    if (opening < this.closed + EMPTY) return false;
    return this.closedByBand || opening < this.open - STOPPED;
  }

  private hearJoints(values: Float32Array, dt: number): void {
    const { noise } = this;
    noise.lever = noise.rollers = noise.servo = 0;
    for (const probe of this.probes) {
      const now = placeOf(values, probe);
      const { joint, voice } = probe;
      const way = joint.type === 'hinge' ? wrapped(now - probe.before) : now - probe.before;
      probe.before = now;
      const speed = way / dt;
      if (voice === 'servo') {
        const share = Math.abs(speed) / joint.speed;
        const turns = share < TREMBLE ? 0 : (Math.min(share, 1.2) * SERVO.speed) / (2 * Math.PI);
        noise.servo = Math.max(noise.servo, turns);
      } else if (voice === 'lever') {
        noise.lever = speed / (2 * Math.PI);
      } else {
        noise.rollers = Math.max(noise.rollers, Math.abs(speed) / (2 * Math.PI));
      }
    }
  }

  private hearWheels(values: Float32Array, dt: number): void {
    const { noise } = this;
    const ahead = directionOf(values, 0, X);
    let onBumper = 0;
    let slips = 0;
    let bump = 0;
    let bumpX = 0;
    noise.left = noise.right = 0;
    for (const wheel of this.wheels) {
      const at = wheel.at * STRIDE;
      const [x, y, z] = [values[at]!, values[at + 1]!, values[at + 2]!];
      const turned = turnOf(values, 0, wheel.at, Z);
      // Forwards is clockwise when you look at the right side of the robot.
      const turns = -wrapped(turned - wheel.turned) / (2 * Math.PI) / dt;
      const speed = ((x - wheel.x) * ahead[0] + (z - wheel.z) * ahead[2]) / dt;
      const rises = (y - wheel.y) / dt;
      // A chain that jumped off lets its wheel roll along: the motor turns the other one.
      if (Math.abs(turns) > Math.abs(noise[wheel.side])) noise[wheel.side] = turns;
      slips = Math.max(slips, Math.abs(turns * 2 * Math.PI * wheel.radius - speed));
      if (Math.abs(z - BUMPER.centerZ) < BUMPER.width / 2) onBumper += 1;
      const lost = Math.abs(rises - wheel.rises);
      wheel.rest -= dt;
      if (lost > BUMP && wheel.rest <= 0) {
        wheel.rest = REST;
        if (lost > bump) [bump, bumpX] = [lost, x];
      }
      [wheel.turned, wheel.x, wheel.y, wheel.z, wheel.rises] = [turned, x, y, z, rises];
    }
    noise.onBumper = onBumper / this.wheels.length;
    noise.slips = slips;
    // Both wheels of an axle come down together. That is one knock.
    if (bump) noise.blows.push({ name: 'bump', speed: bump, x: bumpX });
  }

  private hearHits(values: Float32Array, dt: number, others: readonly Float32Array[]): void {
    const [x, z] = [values[0]!, values[2]!];
    const [vx, vz] = [(x - this.x) / dt, (z - this.z) / dt];
    const lost = this.moving ? Math.hypot(vx - this.vx, vz - this.vz) : 0;
    [this.vx, this.vz] = [vx, vz];
    this.moving = true;
    this.rest -= dt;
    this.noise.rolls = Math.hypot(vx, vz);
    if (lost < HIT || this.rest > 0) return;
    this.rest = REST;
    this.noise.blows.push({ name: whatStands(x, z, others), speed: lost, x });
  }
}

/** Both robots feel a crash, but it is one: the harder of the two. */
export function onceCrashed(blows: readonly Blow[]): readonly Blow[] {
  const crashes = blows.filter(({ name }) => name === 'crash');
  if (crashes.length < 2) return blows;
  const hardest = crashes.reduce((most, one) => (one.speed > most.speed ? one : most));
  return blows.filter((blow) => blow.name !== 'crash' || blow === hardest);
}

/** What a robot at this place has run into. */
function whatStands(x: number, z: number, others: readonly Float32Array[]): KnockName {
  if (others.some((other) => Math.hypot(other[0]! - x, other[2]! - z) < TOUCH)) return 'crash';
  const border = FIELD_SIZE / 2 - HALF_ROBOT - 0.05;
  if (Math.max(Math.abs(x), Math.abs(z)) > border) return 'wall';
  if (z < CONTAINER_SPOTS[0]!.position[2] + 0.4) return 'foam-box';
  return 'bump';
}

function voiceOf({ drive, min, max }: PoweredJoint): Probe['voice'] {
  if (drive.type === 'servo') return 'servo';
  return Number.isFinite(max - min) ? 'lever' : 'rollers';
}

function zeroOf({ parts }: RobotDefinition, { parent, child, axis }: Joint): number {
  const at = (id: string): Vec3 => parts.find((part) => part.id === id)!.at;
  return dot(sub(at(child), at(parent)), axis);
}

const placeOf = (values: Float32Array, { parent, child, joint }: Probe): number =>
  joint.type === 'hinge'
    ? turnOf(values, parent, child, joint.axis)
    : wayOf(values, parent, child, joint.axis);
