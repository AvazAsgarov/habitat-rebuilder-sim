/** How to build one tree with a robot: every step with the keys to press, in order. */
import type { AssistLevel } from '../../control/types';
import type { RobotDefinition, TreeStep } from '../../robots/types';
import { keyFor } from '../logic/key-names';
import { recipeKeys, type Press } from '../logic/recipe-keys';
import { el } from './dom';
import { icon } from './icons';
import { keycap } from './keycaps';

const PLACES: Record<TreeStep['over'], string> = {
  block: 'Stop over a block',
  cone: 'Stop over a cone',
  container: 'Stop over a container',
};

/** An arrow means one after the other, a plus means together. */
const inOrder = (presses: readonly Press[]): HTMLElement =>
  el(
    'span',
    { class: 'keys in-order' },
    ...presses.flatMap((keys, index) => [
      index === 0 ? null : icon('right'),
      ...keys.flatMap((key, at) => [at === 0 ? null : '+', keycap(key)]),
    ]),
  );

/** What the driver has to know on the hard level: nothing stops by itself there. */
function handNote(presses: readonly Press[]): string {
  const rolls = keyFor('tool-up');
  const hold = 'You chose Hard: hold each key until the height is right.';
  return presses.some((keys) => keys.includes(rolls))
    ? `${hold} Keep ${rolls} down until the piece is inside.`
    : hold;
}

export function treeRecipe(robot: RobotDefinition, level: AssistLevel): HTMLElement {
  const keys = recipeKeys(robot, level);
  return el(
    'div',
    { class: 'recipe' },
    el(
      'p',
      {},
      level === 'hard'
        ? handNote(keys.flat())
        : 'Press the keys one after the other. Wait each time until the robot has finished moving.',
    ),
    el(
      'ol',
      {},
      ...robot.recipe.map((step, index) =>
        el(
          'li',
          {},
          el(
            'div',
            {},
            el('span', { class: 'recipe-place' }, icon(step.over), PLACES[step.over]),
            el('strong', {}, step.text),
          ),
          inOrder(keys[index]!),
        ),
      ),
    ),
  );
}
