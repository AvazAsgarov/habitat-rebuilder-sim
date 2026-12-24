/** Keys drawn as keycaps: alone, as the two driving clusters, and as the help for one robot. */
import type { AssistLevel } from '../../control/types';
import type { RobotDefinition } from '../../robots/types';
import { el } from './dom';
import { icon, type IconName } from './icons';
import { ARROWS, keyHelp, LETTERS, type KeyGroup } from './keys';

const ARROW_ICONS: Record<string, IconName> = {
  left: 'arrowLeft',
  up: 'arrowUp',
  down: 'arrowDown',
  right: 'arrowRight',
};

export function keycap(key: string): HTMLElement {
  const arrow = ARROW_ICONS[key];
  if (!arrow) return el('kbd', { class: key.length > 1 ? 'key key-wide' : 'key' }, key);
  return el('kbd', { class: 'key', 'aria-label': `${key} arrow` }, icon(arrow));
}

export const keycaps = (keys: readonly string[]): HTMLElement =>
  el('span', { class: 'keys' }, ...keys.map(keycap));

/** Four keys in the shape they have on the keyboard. */
const cluster = (keys: readonly string[]): HTMLElement =>
  el('span', { class: 'cluster' }, ...keys.map(keycap));

const section = (group: KeyGroup, ...before: HTMLElement[]): HTMLElement =>
  el(
    'section',
    { class: 'key-group' },
    el('h3', {}, group.title),
    ...before,
    el(
      'dl',
      {},
      ...group.lines.map((line) =>
        el('div', {}, el('dt', {}, keycaps(line.keys)), el('dd', {}, line.text)),
      ),
    ),
  );

/** Every key that works, for the home screen and the pause menu. */
export function keyOverview(robot: RobotDefinition, level: AssistLevel): HTMLElement {
  const { drive, grip, arm, match } = keyHelp(robot, level);
  const clusters = el(
    'p',
    { class: 'drive-keys' },
    cluster(LETTERS),
    el('span', {}, 'or'),
    cluster(ARROWS),
  );
  return el(
    'div',
    { class: 'key-overview' },
    el('div', {}, section(drive, clusters), section(grip), section(match)),
    el('div', {}, ...arm.map((group) => section(group))),
  );
}

/** The few words that fit into the match display. */
export function matchKeys(robot: RobotDefinition, level: AssistLevel): HTMLElement[] {
  const { drive, grip, arm, match } = keyHelp(robot, level);
  // Whoever sees the ring for the first time finds here what it means.
  const ring = el('div', {}, el('dt', {}, icon('ring')), el('dd', {}, 'Here the hand comes down'));
  return [
    ...(level === 'hard' ? [] : [ring]),
    el('div', {}, el('dt', {}, keycaps(LETTERS)), el('dd', {}, 'Drive')),
    ...[drive, grip, ...arm, match]
      .flatMap((group) => group.lines)
      .filter((line) => line.brief)
      .map(({ keys, brief }) => el('div', {}, el('dt', {}, keycaps(keys)), el('dd', {}, brief))),
  ];
}
