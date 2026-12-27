/** What a bot does when it cannot go on: it makes room, works itself free or asks for help. */
import { wrapAngle, type Vec3 } from '../../shared/math';
import { CONTAINER_SPOTS, FIELD_SIZE } from '../../spec/field';
import { MATCH_SECONDS } from '../../spec/rules';
import { follow } from '../autopilot/driving';
import type { Keys, Player, Stand } from '../autopilot/player';
import { LAST_RESCUE } from '../repair';
import type { Action } from '../types';
import { isAcross } from './border';
import type { Guard } from './guard';
import { gapToRival } from './rival';
import { towards } from './steps';
import { Survey, type Outlook } from './survey';
import type { Trouble } from './trouble';
import { wayAside, wayHome } from './ways';

/** Seconds that it waits aside to let the other robot pass. */
const LET_PASS = 0.6;
/** Closer than this it is in the way of the other robot. */
const IN_THE_WAY = 0.15;
/** It is free when it has got this far, in metres. */
const FREE = 0.08;
/** After so many seconds without room to turn it cannot help itself. */
const HOPELESS = 8;
/** It knows that sooner with the right to push, or when nobody will make room. */
const GIVES_UP = 5;
/** Nobody should think that the program has stopped. So after so many seconds it always calls. */
const LONGEST_STAND = 15;
/** Seconds until it looks again when it sees no way at all. */
const LOOK_AGAIN = 0.1;
const HALF = FIELD_SIZE / 2;
/** Seconds for a look around once it is free. */
const LOOK_AROUND = 0.4;
/** Seconds of trying to get free, one movement after the other. */
const ATTEMPT = 0.8;
const WRIGGLE = [
  ['back'],
  ['forward'],
  ['back', 'left'],
  ['forward', 'right'],
  ['back', 'right'],
  ['forward', 'left'],
] as const;
/** It goes on with a key as long as the robot moves faster than this, in m/s. */
const MOVES = 0.08;
/** Seconds that it tries a key before it judges it, and the longest time for one. */
const TRIES_KEY = 0.35;
const LONGEST = 1.6;
/** It stops so many metres before the line to the other side, and rolls on for a part of a second. */
const BEFORE_LINE = 0.12;
const ROLLS_ON = 0.22;
/** Up to this angle to the line, in radians, it turns while it drives home. */
const ALONG_LINE = 1;
/** Seconds until the next one. A robot that is caught again and again saves its points. */
const NEXT_RESCUE = 30;

export class Escape {
  /** Where and since when nothing has worked, or null. */
  private trouble: { readonly at: Stand; readonly since: number } | null = null;
  private rescuedAt = -Infinity;
  /** Where the robots were after the last rescue, until something works again. */
  private rescued: readonly Vec3[] | null = null;

  constructor(
    private readonly player: Player,
    private readonly guard: Guard,
    private readonly outlook: () => Outlook,
  ) {}

  get isInTheWay(): boolean {
    return new Survey(this.player).mayTrespass || gapToRival(this.player) < IN_THE_WAY;
  }

  /** It cannot turn where it is, so it does not get away by itself. */
  get isHeld(): boolean {
    return !new Survey(this.player).hasRoomToTurn(this.player.stand);
  }

  /** Call after every move, whether it worked or not. */
  note(hasWorked: boolean): void {
    const { stand, time } = this.player;
    if (hasWorked) this.trouble = this.rescued = null;
    else if (!this.trouble || distance(stand, this.trouble.at) > FREE)
      this.trouble = { at: stand, since: time };
  }

  /** Seconds in which nothing has worked, one try after the other in the same place. */
  get failingFor(): number {
    return this.trouble ? this.player.time - this.trouble.since : 0;
  }

  /** No way leads on. It asks for help, but only when it is held or when it has stood for long. */
  *askForHelp(isAnybodyMoving: boolean): Keys<boolean> {
    const seconds = this.failingFor;
    if (seconds > LONGEST_STAND && this.mayCall(0)) {
      yield* this.callForHelp(0);
      return true;
    }
    if (seconds <= (isAnybodyMoving ? HOPELESS : GIVES_UP) || !this.isHeld || !this.mayCall())
      return false;
    yield* this.callForHelp();
    return true;
  }

  /** Makes room for the other robot and lets it pass. */
  *stepAside(): Keys {
    const { mayPush } = this.outlook();
    const seconds = this.failingFor;
    if (seconds > (mayPush ? GIVES_UP : HOPELESS) && this.mayCall()) yield* this.callForHelp();
    else if (seconds > 0 && mayPush) yield* this.pushFree();
    else yield* this.makeRoom();
  }

  private *makeRoom(): Keys {
    const { player, guard } = this;
    const outlook = this.outlook();
    const way = yield* wayAside(player, outlook);
    guard.reset();
    // Nobody flees from a robot that has given up.
    const isOver = () => (outlook.chase && !this.outlook().chase ? 'over' : null);
    if (way) yield* guard.unless(follow(player, way), isOver, stopsTheWay);
    else yield* player.wait(LOOK_AGAIN);
    if (!outlook.chase) yield* player.wait(LET_PASS);
  }

  /** Drives back over the line, on the shortest way. When the other robot blocks it, the team helps. */
  *goHome(): Keys {
    const { player, guard } = this;
    if (this.failingFor > GIVES_UP && this.mayCall()) return yield* this.callForHelp();
    const outlook = this.outlook();
    const way = yield* wayHome(player, outlook);
    guard.reset();
    if (way) yield* guard.unless(follow(player, way), () => null, stopsTheWay);
    else if (outlook.mayPush) yield* this.hold(this.keysHome(), TRIES_KEY);
    else yield* player.wait(LOOK_AGAIN);
    guard.reset();
  }

  private keysHome(): Action[] {
    const { stand, team } = this.player;
    const home = towards(team) > 0 ? 0 : Math.PI;
    const ahead = wrapAngle(home - stand.heading);
    const drive = Math.abs(ahead) < Math.PI / 2 ? 'forward' : 'back';
    const turn = drive === 'forward' ? ahead : wrapAngle(ahead - Math.PI);
    if (Math.abs(turn) < ALONG_LINE) return [drive];
    return [drive, turn > 0 ? 'left' : 'right'];
  }

  private *hold(keys: readonly Action[], seconds: number): Keys {
    const { player } = this;
    const end = player.time + seconds;
    while (player.time < end) yield* player.hold(...keys);
  }

  /**
   * The other robot holds this one, so it may push. Nobody can tell which way works, so it tries the
   * keys and goes on with those that move it, until it has room to turn. Once the two are apart, it
   * stops at once: whoever touches the other robot again has started a hit of its own.
   */
  private *pushFree(): Keys {
    const { player } = this;
    for (const keys of this.keysToPush()) {
      const since = player.time;
      while (player.time - since < LONGEST) {
        yield* player.hold(...keys);
        if (!this.outlook().mayPush) return this.guard.reset();
        if (player.time - since > TRIES_KEY && this.speed < MOVES) break;
        if (this.isAtLine(keys[0]!)) break;
        if (player.state.tick % 12 === 0 && new Survey(player).hasRoomToTurn(player.stand)) break;
      }
      if (new Survey(player).hasRoomToTurn(player.stand)) break;
    }
    this.guard.reset();
  }

  private get speed(): number {
    const [x, , z] = this.player.own.velocity;
    return Math.hypot(x, z);
  }

  /** With this key it would get over the line before it can stop. */
  private isAtLine(drive: Action): boolean {
    const way = BEFORE_LINE + ROLLS_ON * this.speed;
    return isAcross(this.player, drive === 'forward' ? way : -way);
  }

  /** First to where there is more room, then with a turn. */
  private keysToPush(): (readonly Action[])[] {
    const { stand } = this.player;
    const [ahead, behind] = [1, -1].map((sign) => roomFrom(stand, sign));
    const [first, second] = ahead! > behind! ? FORTH_AND_BACK : [...FORTH_AND_BACK].reverse();
    return [
      [first!],
      [second!],
      ...[first!, second!].flatMap((drive) => [
        [drive, 'left'] as const,
        [drive, 'right'] as const,
      ]),
    ];
  }

  /**
   * Rocks back and forth, and asks for help when that does not work. It never shoves the other robot:
   * a robot that is held and stands still pays nothing, but pushing back is a hit of its own.
   */
  *getFree(): Keys {
    const { player, guard } = this;
    const start = player.stand;
    for (const keys of WRIGGLE) {
      const end = player.time + ATTEMPT;
      while (player.time < end && !this.isAtLine(keys[0])) yield* player.hold(...keys);
      if (distance(player.stand, start) > FREE) {
        yield* player.wait(LOOK_AROUND);
        return guard.reset();
      }
    }
    guard.reset();
    yield* this.callForHelp();
  }

  /** A broken robot builds nothing, so it does not wait for help, however soon that comes again. */
  *getRepaired(): Keys {
    this.rescued = null;
    yield* this.callForHelp(0);
    this.guard.reset();
  }

  /**
   * So soon after the last rescue, or so late in the match, the next one is not worth its points. And
   * when nobody has moved since the last one, the next one would change nothing.
   */
  private mayCall(pause = NEXT_RESCUE): boolean {
    const { time } = this.player;
    if (this.rescued && !this.hasMovedSince(this.rescued)) return false;
    return time - this.rescuedAt >= pause && MATCH_SECONDS - time >= LAST_RESCUE;
  }

  /** When nothing changes, a rescue still comes, at the latest after the longest stand and pause. */
  get isHelpComing(): boolean {
    if (!this.trouble || (this.rescued && !this.hasMovedSince(this.rescued))) return false;
    const { time } = this.player;
    const at = Math.max(time, this.trouble.since + LONGEST_STAND, this.rescuedAt + NEXT_RESCUE);
    return MATCH_SECONDS - at >= LAST_RESCUE;
  }

  private hasMovedSince(places: readonly Vec3[]): boolean {
    return this.player.state.robots.some(
      ({ position: [x, , z] }, i) => Math.hypot(x - places[i]![0], z - places[i]![2]) > FREE,
    );
  }

  /** The team lifts the robot free, for the price of a rescue. */
  *callForHelp(pause = NEXT_RESCUE): Keys {
    const { player } = this;
    if (!this.mayCall(pause)) return yield* player.wait(LET_PASS);
    this.rescuedAt = player.time;
    yield* player.rescue();
    this.trouble = null;
    this.rescued = player.state.robots.map(({ position }) => position);
  }
}

const FORTH_AND_BACK = ['forward', 'back'] as const;

/** Metres that a robot could drive straight before it comes to a wall or to the containers. */
function roomFrom({ x, z, heading }: Stand, sign: number): number {
  const [dx, dz] = [sign * Math.cos(heading), -sign * Math.sin(heading)];
  const along = (at: number, way: number, low: number, high: number): number =>
    Math.abs(way) < 0.01 ? Infinity : ((way > 0 ? high : low) - at) / way;
  return Math.min(along(x, dx, -HALF, HALF), along(z, dz, CONTAINER_SPOTS[0]!.position[2], HALF));
}

const distance = (a: Stand, b: Stand): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Being pushed does not: a robot that drives away from another one may still touch it for a while. */
const stopsTheWay = (trouble: Trouble): boolean => trouble !== 'pushed' && trouble !== 'across';
