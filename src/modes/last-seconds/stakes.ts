/** What a look at the field should tell: what costs points now, and where one piece earns most. */
import type { TeamScore } from '../../rules/types';
import type { Vec3 } from '../../shared/math';
import type { PieceState } from '../../sim/types';
import { CONTAINER } from '../../spec/field';
import { BLOCK, CONE, pieceHeight } from '../../spec/pieces';
import { RULES, type TreeValue } from '../../spec/rules';
import type { Mark } from '../drill';

type Stake = Extract<Mark, { kind: 'stake' }>;

export function stakesOf({ items }: TeamScore, treeValue: TreeValue): readonly Stake[] {
  const cone = RULES['S-CONE'].points + (treeValue === 140 ? RULES['S-TREE'].points : 0);
  return items.flatMap(({ rule, at, points }, i): Stake[] => {
    if (points < 0) return [{ kind: 'stake', at: over(at, CONE.height / 2), points }];
    // The items of one stack follow each other, so the next one tells whether it goes on.
    const next = items[i + 1]?.rule;
    if (rule === 'S-BLOCK1' && next !== 'S-BLOCK2') {
      return [{ kind: 'stake', at: onStack(at, 1), points: RULES['S-BLOCK2'].points }];
    }
    if (rule === 'S-BLOCK2' && next !== 'S-CONE') {
      return [{ kind: 'stake', at: onStack(at, 2), points: cone }];
    }
    return [];
  });
}

/** For a piece that the score does not show. It can move, so its sign has to follow it at every step. */
export const stakeOf = ({ kind, position }: PieceState): Stake => ({
  kind: 'stake',
  at: over(position, pieceHeight(kind) / 2),
  points: RULES['P-LOOSE'].points,
});

const over = ([x, y, z]: Vec3, up: number): Vec3 => [x, y + up, z];
const onStack = ([x, , z]: Vec3, blocks: number): Vec3 => [
  x,
  CONTAINER.floor + blocks * BLOCK.height,
  z,
];
