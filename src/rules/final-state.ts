/** Points and penalties for the state in which the match ends. */
import { CONTAINER_SPOTS, type Team } from '../spec/field';
import type { RuleId, TreeValue } from '../spec/rules';
import { ruleEvent } from './event';
import { graspedBy } from './hands';
import { containerOf, heldByAny, looseOn } from './places';
import { countedStacks } from './stacks';
import type { StateView } from './state-view';
import { standsOn } from './support';
import type { RuleEvent } from './types';

export function judgeFinalState(view: StateView, team: Team, treeValue: TreeValue): RuleEvent[] {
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

    for (const { first, second, cone } of countedStacks(view, container, inside, grasped)) {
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
        if (a < b && placed.includes(b) && !sameStack(view, a, b)) count('P-TREE', a, b);
      }
    }
  });

  for (const id of looseOn(view, team)) count('P-LOOSE', id);
  return items;
}

/** Two pieces of one stack only touch where one stands on the other. */
function sameStack(view: StateView, a: number, b: number): boolean {
  const [one, other] = [view.piece(a), view.piece(b)];
  return standsOn(one, other) || standsOn(other, one);
}
