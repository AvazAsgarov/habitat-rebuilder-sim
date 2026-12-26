/** Points and penalties for the state in which the match ends. */
import { CONTAINER_SPOTS, type Team } from '../spec/field';
import type { RuleId, TreeValue } from '../spec/rules';
import { ruleEvent } from './event';
import { graspedBy } from './hands';
import { containerOf, heldByAny, looseOn } from './places';
import { countedStacks, findStacks, touchTrees } from './stacks';
import type { StateView } from './state-view';
import type { RuleEvent } from './types';

/** All that a state is worth. During play it can still get better. */
export function judgeState(
  view: StateView,
  team: Team,
  treeValue: TreeValue,
  given: readonly number[],
): RuleEvent[] {
  const items: RuleEvent[] = [];
  const count = (rule: RuleId, ...pieces: readonly number[]): void => {
    items.push(ruleEvent(view, rule, team, pieces));
  };
  const held = heldByAny(view);
  const grasped = graspedBy(view, team);

  CONTAINER_SPOTS.forEach((spot, container) => {
    if (spot.team !== team) return;
    const inside = view.state.pieces
      .filter((piece) => containerOf(view, piece) === container)
      .map((piece) => piece.id);

    const stacks = findStacks(view, container, inside, grasped);
    for (const { first, second, cone } of countedStacks(stacks)) {
      count('S-BLOCK1', first);
      if (second === null) continue;
      count('S-BLOCK2', second);
      if (cone === null) continue;
      count('S-CONE', cone);
      if (treeValue === 140) count('S-TREE', first, second, cone);
    }

    const placed = inside.filter((id) => !held.has(id));
    for (const id of placed) {
      if (view.wallsAt(id).includes(container)) count('P-WALL', id);
    }
    for (const a of placed) {
      for (const b of view.neighbours(a)) {
        if (a < b && placed.includes(b) && touchTrees(view, stacks, a, b)) count('P-TREE', a, b);
      }
    }
  });

  for (const id of looseOn(view, team, given)) count('P-LOOSE', id);
  return items;
}
