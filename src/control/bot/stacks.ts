/** Stacks of pieces, always listed from the bottom up: what a robot can hold, and the keys for it. */
import { toolPointIn } from '../../robots/placing';
import type { ReadyPose, RobotDefinition } from '../../robots/types';
import { BLOCK, type PieceKind } from '../../spec/pieces';
import { RULES } from '../../spec/rules';
import { takeOne, tripsOf, type Take } from '../autopilot/trips';

export type Stack = readonly PieceKind[];

export const TREE: Stack = ['block', 'block', 'cone'];

const { 'S-BLOCK1': first, 'S-BLOCK2': second, 'S-CONE': cone, 'S-TREE': whole } = RULES;
const TWO_BLOCKS = first.points + second.points;
/** What a tree is worth when it has none, one, two and all three of its pieces. */
export const WORTH = [0, first.points, TWO_BLOCKS, TWO_BLOCKS + cone.points + whole.points];

const PLACES: readonly ReadyPose[] = ['place-1', 'place-2', 'place-cone'];

/** The keys that set a load down on this many pieces, with the hand above them. */
export const setDownOn = (built: number): Take['press'] => [PLACES[built]!, 'grip', 'carry'];

/** The hand gets high enough to set a cone on two blocks. */
export function canTopOut(robot: RobotDefinition): boolean {
  const height = (pose: ReadyPose) => toolPointIn(robot, pose)[1];
  return height('place-cone') - height('pickup-cone') > 1.5 * BLOCK.height;
}

/** A piece comes into the hand below what is there already, and nothing can stand on a cone. */
export const canAdd = (load: Stack, kind: PieceKind, capacity: number): boolean =>
  load.length === 0 || (kind === 'block' && load.length < capacity);

/** How this robot takes one more piece, as in its own recipe. */
export function takeWith(robot: RobotDefinition, load: Stack, kind: PieceKind): Take {
  if (load.length === 0) return takeOne(kind);
  const { takes } = tripsOf(robot)[0]!;
  return takes.find((take, i) => take.kind === kind && takes[i - 1]?.kind === load[0])!;
}
