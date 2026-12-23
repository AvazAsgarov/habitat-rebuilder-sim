/** Keys drawn as keycaps, alone, as the two driving clusters, and as the full overview. */
import { el } from './dom';
import { icon, type IconName } from './icons';
import { ARROWS, KEY_GROUPS, LETTERS, type KeyGroup } from './keys';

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

export const letterCluster = (): HTMLElement => cluster(LETTERS);
export const arrowCluster = (): HTMLElement => cluster(ARROWS);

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

/** Every key, for the home screen and the pause menu. */
export const keyOverview = (): HTMLElement =>
  el(
    'div',
    { class: 'key-overview' },
    el(
      'div',
      {},
      section(
        KEY_GROUPS.drive,
        el('p', { class: 'drive-keys' }, letterCluster(), el('span', {}, 'or'), arrowCluster()),
      ),
      section(KEY_GROUPS.claw),
      section(KEY_GROUPS.match),
    ),
    el('div', {}, section(KEY_GROUPS.ready), section(KEY_GROUPS.hand)),
  );
