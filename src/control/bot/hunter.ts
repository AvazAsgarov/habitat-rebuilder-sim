/** Notices when the other robot comes after this one, and guesses where it will be in a moment. */
import { clamp, headingOf, wrapAngle, type Vec2 } from '../../shared/math';
import type { RobotState } from '../../sim/types';
import { FIELD_SIZE } from '../../spec/field';
import type { Player, Stand } from '../autopilot/player';
import type { Contact } from './contact';
import { moved, outlineOf, turned, type Outline } from './outline';
import { rivalOf } from './rival';

/** It comes when it drives towards this robot for so many seconds, up to this angle. */
const TOWARDS = { angle: 0.45, seconds: 0.6 } as const;
/** When it drives straight at this robot, that is clear much sooner. */
const STRAIGHT = { angle: 0.12, seconds: 0.15 } as const;
/** At the start of a match the first sign counts. Speed in m/s. */
const FIRST_SIGN = { angle: 0.7, seconds: 0.05, speed: 0.3 } as const;
/** Slower than this, in m/s, it does not come. After so many seconds it has stopped. */
const SLOW = 0.15;
const RESTS = 0.8;
/** A robot that has pushed and then does not move for so many seconds hangs somewhere for good. */
const WRECKED = 5;
/** Whoever has pushed this robot is up to it again, for so many seconds, unless it drives away. */
const REMEMBERS = 15;
const LEAVES = { angle: 1.2, seconds: 0.25 } as const;
/** Chance that one more piece gets loose soon. A robot that charges sweeps the nursery. */
export const NEXT_COMES = { calm: 0.4, hunted: 0.7 } as const;
/** So many seconds after a chase it still expects the next one. */
const EXPECTS_NEXT = 30;
/** A driver expects the top speed that it has shown lately. In m/s, and m/s lost in each second. */
const EXPECTED = { least: 0.6, forgets: 0.03 } as const;
/** Radians per second, and how far from its aim it still drives. */
const TURNS = 2.6;
const AIMS = 0.5;
/** Its middle never gets closer to a wall than this, in metres. */
const EDGE = FIELD_SIZE / 2 - 0.19;

export class Hunter {
  private top = 0;
  /** Since when it has been coming, roughly and straight. */
  private comes: number | null = null;
  private comesStraight: number | null = null;
  private mayCome: number | null = null;
  private leaves: number | null = null;
  private movedAt = -Infinity;
  private pushedAt = -Infinity;
  private hasPushed = false;
  private huntedAt = -Infinity;
  private seenAt = 0;

  constructor(
    private readonly player: Player,
    private readonly contact: Contact,
  ) {}

  /** Call once in every step, after the contact. */
  see(): void {
    const { player, contact } = this;
    const { time, own } = player;
    const robot = rivalOf(player);
    if (!robot) return;
    const speed = Math.hypot(robot.velocity[0], robot.velocity[2]);
    this.top = Math.max(speed, this.top - EXPECTED.forgets * (time - this.seenAt));
    this.seenAt = time;
    if (speed > SLOW || contact.isTouched) this.movedAt = time;
    if (contact.mayPush) {
      this.pushedAt = time;
      this.hasPushed = true;
    }
    const [dx, dz] = [own.position[0] - robot.position[0], own.position[2] - robot.position[2]];
    const share =
      (dx * robot.velocity[0] + dz * robot.velocity[2]) / (speed * Math.hypot(dx, dz) || 1);
    const since = (isSo: boolean, before: number | null): number | null =>
      speed > SLOW && isSo ? (before ?? time) : null;
    this.comes = since(share > Math.cos(TOWARDS.angle), this.comes);
    this.comesStraight = since(share > Math.cos(STRAIGHT.angle), this.comesStraight);
    this.mayCome = since(
      speed > FIRST_SIGN.speed && share > Math.cos(FIRST_SIGN.angle),
      this.mayCome,
    );
    this.leaves = since(share < -Math.cos(LEAVES.angle), this.leaves);
    if (this.lasted(this.leaves, LEAVES.seconds)) this.pushedAt = -Infinity;
    if (this.isHunting) this.huntedAt = time;
  }

  /** The other robot is after this one now. */
  get isHunting(): boolean {
    if (this.isStill) return false;
    const comes =
      this.lasted(this.comes, TOWARDS.seconds) || this.lasted(this.comesStraight, STRAIGHT.seconds);
    return comes || this.player.time - this.pushedAt < REMEMBERS;
  }

  /** It may be on its way to this one. Whoever waits until that is clear is too late. */
  get startsToCome(): boolean {
    return this.lasted(this.mayCome, FIRST_SIGN.seconds);
  }

  private lasted(since: number | null, seconds: number): boolean {
    return since !== null && this.player.time - since > seconds;
  }

  /** Chance that one more piece gets loose before this driver has taken one away. */
  get nextComes(): number {
    const isQuiet = this.player.time - this.huntedAt > EXPECTS_NEXT;
    return isQuiet ? NEXT_COMES.calm : NEXT_COMES.hunted;
  }

  /** It has not moved for a while, so waiting for it to leave is no use. */
  get isStill(): boolean {
    return this.player.time - this.movedAt > RESTS;
  }

  /** After a chase it got stuck, and it will stay in the way. */
  get isWreck(): boolean {
    return this.hasPushed && this.player.time - this.movedAt > WRECKED;
  }

  /** The way it would come: always straight at this robot. */
  chase(): Chase | null {
    const robot = this.isHunting ? rivalOf(this.player) : undefined;
    return robot ? new Chase(robot, Math.max(EXPECTED.least, this.top)) : null;
  }
}

export class Chase {
  readonly start: Stand;
  /** What it looks like from above, with its middle at zero and its front along x. */
  private readonly shape: Outline;

  constructor(
    robot: RobotState,
    private readonly speed: number,
  ) {
    const [x, , z] = robot.position;
    this.start = { x, z, heading: headingOf(robot.rotation) };
    this.shape = turned(moved(outlineOf(robot), [-x, -z]), [0, 0], -this.start.heading);
  }

  outlineAt({ x, z, heading }: Stand): Outline {
    return moved(turned(this.shape, [0, 0], heading), [x, z]);
  }

  /** Where it is after a short time, when this robot is there. */
  next({ x, z, heading }: Stand, [toX, toZ]: Vec2, seconds: number): Stand {
    const error = wrapAngle(Math.atan2(z - toZ, toX - x) - heading);
    const most = TURNS * seconds;
    const now = heading + clamp(error, -most, most);
    const way = Math.abs(error) < AIMS ? this.speed * seconds : 0;
    return {
      x: clamp(x + way * Math.cos(now), -EDGE, EDGE),
      z: clamp(z - way * Math.sin(now), -EDGE, EDGE),
      heading: now,
    };
  }
}
