/** What a bot does when it cannot go on: it makes room, works itself free or asks for help. */
import { wrapAngle } from '../../shared/math';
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
import { wayOut } from './way-out';
import { wayAside, wayHome } from './ways';

/** Seconds that it waits aside to let the other robot pass. */
const LET_PASS = 0.6;
/** Closer than this it is in the way of the other robot. */
const IN_THE_WAY = 0.15;
/** It is free when it has got this far, in metres. */
const FREE = 0.08;
/** After so many seconds in the same place it cannot help itself. */
const HOPELESS = 8;
/** With the right to push, it knows that sooner. */
const GIVES_UP = 5;
/** When the last try is longer ago than this, in seconds, it was free in between. */
const FORGETS = 2;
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
  /** Where and since when it has been trying to get off the other robot. */
  private held = { from: { x: 0, z: 0 }, since: 0, until: -Infinity };
  private rescuedAt = -Infinity;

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

  /** Makes room for the other robot and lets it pass. */
  *stepAside(): Keys {
    const { player } = this;
    const { mayPush } = this.outlook();
    const seconds = this.heldFor();
    if (seconds > (mayPush ? GIVES_UP : HOPELESS) && this.mayCall()) yield* this.callForHelp();
    else if (seconds > 0 && mayPush) yield* this.pushFree();
    else yield* this.makeRoom();
    this.held.until = player.time;
  }

  private *makeRoom(): Keys {
    const { player, guard } = this;
    const outlook = this.outlook();
    const way = yield* wayAside(player, outlook);
    guard.reset();
    // Nobody flees from a robot that has given up.
    const isOver = () => (outlook.chase && !this.outlook().chase ? 'over' : null);
    if (way) yield* guard.unless(follow(player, way), isOver, isInTheWay);
    else yield* player.wait(LOOK_AGAIN);
    if (!outlook.chase) yield* player.wait(LET_PASS);
  }

  /** Drives back over the line, on the shortest way. When the other robot blocks it, the team helps. */
  *goHome(): Keys {
    const { player, guard } = this;
    if (this.heldFor() > GIVES_UP && this.mayCall()) return yield* this.callForHelp();
    const outlook = this.outlook();
    const way = yield* wayHome(player, outlook);
    guard.reset();
    if (way) yield* guard.unless(follow(player, way), () => null, isInTheWay);
    else if (outlook.mayPush) yield* this.hold(this.keysHome(), TRIES_KEY);
    else yield* player.wait(LOOK_AGAIN);
    guard.reset();
    this.held.until = player.time;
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

  /** Seconds that it has been trying to get away from this place, one try after the other. */
  private heldFor(): number {
    const { stand, time } = this.player;
    const { from, until } = this.held;
    const isSame = time - until < FORGETS && Math.hypot(stand.x - from.x, stand.z - from.z) < FREE;
    if (!isSame) this.held = { from: stand, since: time, until: time };
    return time - this.held.since;
  }

  /**
   * The other robot holds this one, so it may push. Nobody can tell which way works, so it tries the
   * keys and goes on with those that move it, until it has room to turn.
   */
  private *pushFree(): Keys {
    const { player } = this;
    for (const keys of this.keysToPush()) {
      const since = player.time;
      while (player.time - since < LONGEST) {
        yield* player.hold(...keys);
        if (player.time - since > TRIES_KEY && this.speed < MOVES) break;
        if (this.isAtLine(keys[0]!)) break;
        if (player.state.tick % 12 === 0 && new Survey(player).hasRoomToTurn(player.stand)) break;
      }
      if (!this.outlook().mayPush || new Survey(player).hasRoomToTurn(player.stand)) break;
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

  /** Leaves a narrow place with short moves. False when that is not possible either. */
  *manoeuvre(): Keys<boolean> {
    const { player, guard } = this;
    const way = yield* wayOut(player);
    guard.reset();
    if (!way) return false;
    yield* guard.unless(follow(player, way), () => null);
    guard.reset();
    return true;
  }

  /**
   * Rocks back and forth, and asks for help when that does not work. It never shoves the other robot:
   * a robot that is held and stands still pays nothing, but pushing back is a hit of its own.
   */
  *getFree(): Keys {
    const { player, guard } = this;
    const start = player.stand;
    for (const keys of WRIGGLE) {
      if (this.isAtLine(keys[0])) continue;
      yield* this.hold(keys, ATTEMPT);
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
    yield* this.callForHelp(0);
    this.guard.reset();
  }

  /** So soon after the last rescue, or so late in the match, the next one is not worth its points. */
  mayCall(pause = NEXT_RESCUE): boolean {
    const { time } = this.player;
    return time - this.rescuedAt >= pause && MATCH_SECONDS - time >= LAST_RESCUE;
  }

  /** The team lifts the robot free, for the price of a rescue. */
  *callForHelp(pause = NEXT_RESCUE): Keys {
    const { player } = this;
    if (!this.mayCall(pause)) return yield* player.wait(LET_PASS);
    this.rescuedAt = player.time;
    yield* player.rescue();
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

/** A robot that drives away from another one may still touch it for a while. */
const isInTheWay = (trouble: Trouble): boolean => trouble !== 'pushed' && trouble !== 'across';
