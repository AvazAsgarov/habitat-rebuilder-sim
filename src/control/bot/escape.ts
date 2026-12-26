/** What a bot does when it cannot go on: it makes room, works itself free or asks for help. */
import { CONTAINER_SPOTS, FIELD_SIZE } from '../../spec/field';
import { MATCH_SECONDS } from '../../spec/rules';
import { follow } from '../autopilot/driving';
import type { Keys, Player, Stand } from '../autopilot/player';
import { LAST_RESCUE } from '../repair';
import type { Action } from '../types';
import type { Guard } from './guard';
import { gapToRival } from './rival';
import { Survey, type Outlook } from './survey';
import type { Trouble } from './trouble';
import { wayOut } from './way-out';
import { wayAside } from './ways';

/** Seconds that it waits aside to let the other robot pass. */
const LET_PASS = 0.6;
/** Closer than this it is in the way of the other robot. */
const IN_THE_WAY = 0.15;
/** It is free when it has got this far, in metres. */
const FREE = 0.08;
/** After this many tries in a row it cannot help itself. */
const HOPELESS = 6;
/** With the right to push, it knows that sooner. */
const GIVES_UP = 3;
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
/** Seconds until the next one. A robot that is caught again and again saves its points. */
const NEXT_RESCUE = 60;

export class Escape {
  /** How often in a row it could not get off the other robot. */
  private pinned = 0;
  private rescuedAt = -Infinity;

  constructor(
    private readonly player: Player,
    private readonly guard: Guard,
    private readonly outlook: () => Outlook,
  ) {}

  get isInTheWay(): boolean {
    return new Survey(this.player).mayTrespass || gapToRival(this.player) < IN_THE_WAY;
  }

  /** Makes room for the other robot and lets it pass. */
  *stepAside(): Keys {
    const { player, guard } = this;
    const start = player.stand;
    if (this.pinned > 0 && this.outlook().mayPush) return yield* this.pushFree();
    const way = yield* wayAside(player, this.outlook());
    guard.reset();
    if (way) yield* guard.unless(follow(player, way), () => null, isInTheWay);
    this.pinned = distance(player.stand, start) > FREE ? 0 : this.pinned + 1;
    if (this.pinned > HOPELESS) yield* this.callForHelp();
    else if (!this.outlook().chase) yield* player.wait(LET_PASS);
  }

  /**
   * The other robot holds this one, so it may push. Nobody can tell which way works, so it tries the
   * keys and goes on with those that move it, until it has room to turn.
   */
  private *pushFree(): Keys {
    const { player, guard } = this;
    const start = player.stand;
    for (const keys of this.keysToPush()) {
      const since = player.time;
      while (player.time - since < LONGEST) {
        yield* player.hold(...keys);
        const [x, , z] = player.own.velocity;
        if (player.time - since > TRIES_KEY && Math.hypot(x, z) < MOVES) break;
        if (player.state.tick % 12 === 0 && new Survey(player).hasRoomToTurn(player.stand)) break;
      }
      if (!this.outlook().mayPush || new Survey(player).hasRoomToTurn(player.stand)) break;
    }
    guard.reset();
    this.pinned = distance(player.stand, start) > FREE ? 0 : this.pinned + 1;
    if (this.pinned > GIVES_UP) yield* this.callForHelp();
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
      const end = player.time + ATTEMPT;
      while (player.time < end) yield* player.hold(...keys);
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

  /** The team lifts the robot free, for the price of a rescue. */
  private *callForHelp(pause = NEXT_RESCUE): Keys {
    const { player } = this;
    this.pinned = 0;
    const isTooSoon = player.time - this.rescuedAt < pause;
    const isTooLate = MATCH_SECONDS - player.time < LAST_RESCUE;
    if (isTooSoon || isTooLate) return yield* player.wait(LET_PASS);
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
const isInTheWay = (trouble: Trouble): boolean => trouble !== 'pushed';
