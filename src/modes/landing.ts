/**
 * When loose pieces have fallen. For the referee a piece is loose as soon as the hand lets go of it.
 * A picture of that moment shows it in the air, and nobody understands what it did wrong there.
 */
import { rotate } from '../shared/math';
import type { SceneFrame } from '../sim/types';
import { CONE, pieceHeight, pieceRadius, type PieceKind } from '../spec/pieces';

/**
 * Seconds. A robot drops things from less than half a metre, which takes a third of a second, but a
 * tree slides out of the hand slowly.
 */
const LONGEST_FALL = 1;
/** Between two pictures of the recording, in seconds. */
const PICTURE = 1 / 60;
/** So little above the ground nobody sees a gap, in metres. */
const NO_GAP = 0.004;

/** What was recorded, with the kinds of the pieces in the order of the picture. */
export interface Recorded {
  readonly kinds: readonly PieceKind[];
  readonly end: number;
  sceneAt(time: number): SceneFrame;
}

/**
 * The first moment from `time` on at which all these pieces lie as low as they will. That need not be
 * the floor: a piece may come to lie on another one, or on a robot.
 */
export function landedBy(pieces: readonly number[], time: number, recorded: Recorded): number {
  const { kinds, end, sceneAt } = recorded;
  const latest = Math.min(time + LONGEST_FALL, end);
  const heightsAt = (moment: number): number[] => {
    const { pieces: poses } = sceneAt(moment);
    return pieces.map((id) => lowestPoint(kinds[id]!, poses.subarray(id * 7, id * 7 + 7)));
  };
  const ground = heightsAt(latest);
  for (let moment = time; moment < latest; moment += PICTURE) {
    if (heightsAt(moment).every((height, i) => height <= ground[i]! + NO_GAP)) return moment;
  }
  return Math.max(time, latest);
}

function lowestPoint(kind: PieceKind, pose: Float32Array): number {
  const [, y = 0, , a = 0, b = 0, c = 0, d = 1] = pose;
  const half = pieceHeight(kind) / 2;
  const up = rotate([a, b, c, d], [0, 1, 0])[1];
  const across = pieceRadius(kind) * Math.sqrt(Math.max(0, 1 - up * up));
  if (kind === 'block') return y - half * Math.abs(up) - across;
  return y + Math.min(-half * up - across, (half - CONE.tipRadius) * up - CONE.tipRadius);
}
