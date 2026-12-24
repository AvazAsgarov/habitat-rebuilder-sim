/** The trees of a team as the scoreboard draws them: how high each stack in each container is. */
import type { TeamScore } from '../../rules/types';
import { CONTAINER_SPOTS, CONTAINERS_PER_TEAM } from '../../spec/field';
import { TREES_PER_CONTAINER, type RuleId } from '../../spec/rules';

/** 0 for a free place, 1 for a block, 2 for two blocks, 3 for a finished tree. */
export type Heights = readonly number[];

const LEVELS: Partial<Record<RuleId, number>> = { 'S-BLOCK1': 1, 'S-BLOCK2': 2, 'S-CONE': 3 };

/** One entry per container, from left to right as the drivers see it, and so are its two places. */
export function treesOf({ team, items }: Pick<TeamScore, 'team' | 'items'>): Heights[] {
  const spots = CONTAINER_SPOTS.filter((spot) => spot.team === team);
  const stacks: { x: number; height: number }[][] = spots.map(() => []);
  let stack = { x: 0, height: 0 };
  for (const { rule, at } of items) {
    const level = LEVELS[rule];
    if (!level) continue;
    // The referee lists a stack from the bottom up, so a first block begins a new one.
    if (level === 1) {
      stack = { x: at[0], height: 0 };
      stacks[nearest(spots, at[0])]!.push(stack);
    }
    stack.height = level;
  }
  return stacks.map((inside, index) => {
    const middle = spots[index]!.position[0];
    const heights = inside.sort((a, b) => a.x - b.x).map(({ height }) => height);
    // A lonely stack is drawn on the side where it stands.
    if (heights.length === 1 && inside[0]!.x > middle) heights.unshift(0);
    while (heights.length < TREES_PER_CONTAINER) heights.push(0);
    return heights;
  });
}

export const NO_TREES: readonly Heights[] = Array.from({ length: CONTAINERS_PER_TEAM }, () =>
  Array.from({ length: TREES_PER_CONTAINER }, () => 0),
);

function nearest(spots: readonly { readonly position: readonly number[] }[], x: number): number {
  const distances = spots.map((spot) => Math.abs(spot.position[0]! - x));
  return distances.indexOf(Math.min(...distances));
}
