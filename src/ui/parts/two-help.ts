/** Help for two people while the match waits: whose keys lie where, and for each the way to a tree. */
import { keySet, SIDES, type Side } from '../../control';
import type { Settings } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import { crewSigns, friendSigns, nameOf } from '../logic/key-names';
import { keyZones } from '../logic/key-zones';
import { OWNER_NAMES, peopleOf } from '../logic/people';
import { callList } from './crew-calls';
import { el } from './dom';
import { createKeyboard } from './keyboard';
import { keycaps } from './keycaps';
import { treeRecipe } from './recipe';

/** `canRewind`: a crew in a mode in which the players may go back in time. */
export function twoKeys(
  settings: Settings,
  robots: readonly RobotDefinition[],
  canRewind: boolean,
): HTMLElement {
  const set = keySet(settings.keySet);
  const people = peopleOf(settings, robots);
  const keyboard = createKeyboard('Whose keys lie where on the keyboard');
  keyboard.show(keyZones(set, people));
  const { help, replay, penalties, sound, pause, back } = set.both;
  const forBoth = [
    [help, 'Keys on, off'],
    [replay, 'Replay'],
    [penalties, 'Penalties'],
    [sound, 'Sound on, off'],
    [pause, 'Pause'],
    ...(canRewind ? [[back, 'Only in the pause: 5 seconds back']] : []),
  ] as const;
  return el(
    'div',
    { class: 'two-help' },
    keyboard.element,
    el('div', { class: 'two-help-names' }, ...SIDES.map((side) => tape(people[side].owner))),
    el(
      'dl',
      { class: 'two-help-both' },
      ...forBoth.map(([code, text]) =>
        el('div', {}, el('dt', {}, keycaps([nameOf(code)])), el('dd', {}, text)),
      ),
    ),
    settings.crew ? el('h2', {}, 'Say it out loud') : null,
    settings.crew ? callList() : null,
  );
}

/** Friends have a robot each, and two robots need two recipes. */
export function twoRecipes(settings: Settings, robots: readonly RobotDefinition[]): HTMLElement {
  const set = keySet(settings.keySet);
  const people = peopleOf(settings, robots);
  const recipeOf = (side: Side): HTMLElement => {
    const { robot, level } = people[side];
    const signs = settings.crew ? crewSigns(set, settings.driver) : friendSigns(set, side);
    return treeRecipe(robot, level, signs);
  };
  if (settings.crew) return recipeOf('left');
  return el(
    'div',
    { class: 'two-recipes' },
    ...SIDES.map((side) => el('section', {}, tape(people[side].owner), recipeOf(side))),
  );
}

const tape = (owner: keyof typeof OWNER_NAMES): HTMLElement =>
  el('h2', { class: 'two-tape', 'data-owner': owner }, OWNER_NAMES[owner]);
