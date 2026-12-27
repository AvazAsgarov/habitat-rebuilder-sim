/** Fetches the pieces of a trip, brings them to a container, and notices when one is missing. */
import type { Vec2 } from '../../shared/math';
import { backOff, bringHand, follow } from './driving';
import { pressAll, putDown, setGrip } from './hand';
import type { Journal } from './journal';
import type { Keys, Player } from './player';
import { wayToPiece, wayToSpot, type Choice } from './route';
import { inHand } from './sight';
import { firstPose, type Take, type Trip } from './trips';

/** After this many misses in a row it lets go of everything and begins the trip again. */
const TRIES = 4;

/** Metres that it backs off from something in its way. */
export const AWAY = 0.2;

/** Seconds that a robot without a way waits before it looks again. */
const LOOK_AGAIN = 0.5;

/**
 * Fills the hand. Returns the pieces in the order in which it took them. `missed` counts how often
 * it has missed each piece in this match. With a part of the load it stops as soon as `isTooLate`.
 */
export function* collect(
  player: Player,
  journal: Journal,
  { takes, closed }: Trip,
  load: readonly number[],
  missed: Map<number, number>,
  isTooLate: () => boolean = () => false,
): Keys<readonly number[]> {
  let missesInARow = 0;
  while (load.length < takes.length) {
    // Every round takes at least one step, so that nothing can freeze the match.
    yield* player.hold();
    if (load.length > 0 && isTooLate()) return load;
    const take = takes[load.length]!;
    yield* setGrip(player, closed[load.length]!);
    const { kind, press } = take;
    const wish = { kind, pose: firstPose(press), holding: load.length, missed };
    const choice = wayToPiece(player, wish);
    if (!choice) {
      // With nothing else left, it comes back to the pieces that it had given up.
      missed.clear();
      yield* player.wait(LOOK_AGAIN);
      continue;
    }
    yield* pickUp(player, take, choice);
    const kept = yield* keepLoad(player, [...load, choice.piece.id]);
    if (kept.length > load.length) {
      missesInARow = 0;
    } else if (kept.length < load.length) {
      journal.note(player.time, 'lost', take.text);
    } else {
      journal.note(player.time, 'missed', take.text);
      const { id } = choice.piece;
      missed.set(id, (missed.get(id) ?? 0) + 1);
      missesInARow += 1;
      if (missesInARow === TRIES && load.length > 0) {
        yield* putDown(player);
        return [];
      }
    }
    load = kept;
  }
  return load;
}

/** Drives to a piece and tries to take it. */
export function* pickUp(player: Player, { press }: Take, { piece, route }: Choice): Keys {
  const { id } = piece;
  const pose = firstPose(press);
  if (yield* follow(player, route.legs)) {
    const [x, , z] = player.state.pieces[id]!.position;
    const isThere = yield* bringHand(player, aimAt(player, [x, z]), player.shape.reach(pose));
    if (isThere) return yield* pressAll(player, press);
  }
  yield* getFree(player);
}

/** Backs off from something in the way. When not even that works, the team lifts the robot out. */
function* getFree(player: Player): Keys {
  const from = player.stand;
  yield* backOff(player, AWAY);
  const { x, z } = player.stand;
  if (Math.hypot(x - from.x, z - from.z) < AWAY / 4) yield* player.rescue();
}

/**
 * `stopped`: something was in the way before the container. `lost`: a piece fell on the way.
 * `blocked`: something keeps the hand from the spot.
 */
export type Delivery = 'done' | 'stopped' | 'lost' | 'blocked';

/** Brings the load to a spot and lets go. */
export function* deliver(
  player: Player,
  journal: Journal,
  { place, closed, takes }: Trip,
  load: readonly number[],
  spot: Vec2,
): Keys<Delivery> {
  const pose = firstPose(place.press);
  const route = wayToSpot(player, spot, pose);
  const isClose = route === null || (yield* follow(player, route.legs));
  const held = inHand(player);
  if (!load.every((id) => held.has(id))) {
    journal.note(player.time, 'lost', place.text);
    return 'lost';
  }
  if (!isClose) {
    yield* getFree(player);
    return 'stopped';
  }
  yield* setGrip(player, closed[takes.length]!);
  const isThere = yield* bringHand(player, aimAt(player, spot), player.shape.reach(pose));
  if (!isThere) {
    yield* getFree(player);
    return 'blocked';
  }
  yield* pressAll(player, place.press);
  return 'done';
}

/**
 * The part of the load that is really in the hand: the pieces taken first, up to the first one that
 * is missing. If anything else hangs there, it lets go of everything.
 */
export function* keepLoad(player: Player, load: readonly number[]): Keys<readonly number[]> {
  const held = inHand(player);
  const missing = load.findIndex((id) => !held.has(id));
  const kept = missing < 0 ? load : load.slice(0, missing);
  if (held.size === kept.length) return kept;
  yield* putDown(player);
  return [];
}

/** Where it really aims: beside the target, by up to the mistake that it is allowed to make. */
export function aimAt({ random, options }: Player, [x, z]: Vec2): Vec2 {
  const miss = options.aim * Math.sqrt(random());
  const angle = 2 * Math.PI * random();
  return [x + miss * Math.cos(angle), z + miss * Math.sin(angle)];
}
