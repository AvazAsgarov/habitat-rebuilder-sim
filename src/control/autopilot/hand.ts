/** Claw and arm: presses the keys of a recipe and waits until the hand has done what they ask. */
import type { ReadyPose } from '../../robots/types';
import { length, sub } from '../../shared/math';
import { robotOf } from '../../sim/robot-of';
import type { WorldState } from '../../sim/types';
import type { Keys, Player } from './player';
import { beside } from './sight';

/** The hand is still when nothing in it has moved more than this, in metres, for this long. */
const STILL = 0.001;
const CALM = 0.1;
/** It needs a moment to begin, and rollers need one to get hold of a piece. */
const BEGIN = 0.15;
/** Rollers and a jammed piece may never come to rest. */
const PATIENCE = 1.8;
const NEAR_HAND = 0.06;

export function* pressAll(player: Player, keys: readonly (ReadyPose | 'grip')[]): Keys {
  for (const key of keys) {
    yield* player.press(key === 'grip' ? 'grip' : `pose:${key}`);
    yield* settle(player);
  }
}

/** Brings the claw into the state that the next step expects. */
export function* setGrip(player: Player, closed: boolean): Keys {
  if (player.own.gripClosed !== closed) yield* pressAll(player, ['grip']);
}

/** Lets go of everything close to the floor, so that it stays upright, and raises the empty hand. */
export function* putDown(player: Player): Keys {
  yield* pressAll(player, ['pickup-block']);
  yield* setGrip(player, false);
  yield* pressAll(player, ['carry']);
}

function* settle(player: Player): Keys {
  yield* player.wait(BEGIN);
  const end = player.time + PATIENCE;
  const seen = [player.state];
  while (player.time < end) {
    yield* player.hold();
    seen.push(player.state);
    if (player.time - seen[0]!.time < CALM) continue;
    if (isStill(player, seen.shift()!)) return;
  }
}

/** Since then, neither the hand nor its fingers nor a piece in it or right under it has moved. */
function isStill({ own, state, robot, team }: Player, before: WorldState): boolean {
  const old = robotOf(before, team);
  const [x, , z] = own.toolPoint;
  return (
    length(sub(own.toolPoint, old.toolPoint)) < STILL &&
    robot.gripper.joints.every(
      (id) => Math.abs(own.joints[id]!.position - old.joints[id]!.position) < STILL,
    ) &&
    state.pieces.every(
      (piece) =>
        beside(piece, x, z) > NEAR_HAND ||
        length(sub(piece.position, before.pieces[piece.id]!.position)) < STILL,
    )
  );
}
