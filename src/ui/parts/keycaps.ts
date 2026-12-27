/** Keys drawn as keycaps: alone, as the two driving clusters, and as the help for one robot. */
import type { KeySet, Side } from '../../control';
import type { AssistLevel } from '../../control/types';
import type { ModeDefinition } from '../../modes/types';
import type { RobotDefinition } from '../../robots/types';
import { JOB_NAMES, type Job } from '../logic/crew-calls';
import { crewSigns, nameOf, type KeySigns } from '../logic/key-names';
import type { Press } from '../logic/recipe-keys';
import { el } from './dom';
import { icon, type IconName } from './icons';
import { ARROWS, briefLines, keyHelp, LETTERS, type KeyGroup } from './keys';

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

/** An arrow means one after the other, a plus means together. */
export const keysInOrder = (presses: readonly Press[]): HTMLElement =>
  el(
    'span',
    { class: 'keys in-order' },
    ...presses.flatMap((keys, index) => [
      index === 0 ? null : icon('right'),
      ...keys.flatMap((key, at) => [at === 0 ? null : '+', keycap(key)]),
    ]),
  );

/** Four keys in the shape they have on the keyboard. */
export const cluster = (keys: readonly string[]): HTMLElement =>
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
export function keyOverview(
  robot: RobotDefinition,
  level: AssistLevel,
  mode: ModeDefinition | null = null,
): HTMLElement {
  const { drive, grip, arm, match } = keyHelp(robot, level, mode);
  const clusters = el(
    'p',
    { class: 'drive-keys' },
    cluster(LETTERS),
    el('span', {}, 'or'),
    cluster(ARROWS),
  );
  const ring = el(
    'p',
    { class: 'ring-note' },
    icon('ring'),
    'The ring shows where the hand comes down',
  );
  return el(
    'div',
    { class: 'key-overview' },
    el('div', {}, section(drive, clusters), section(match)),
    el(
      'div',
      {},
      section(grip),
      ...arm.map((group) => section(group)),
      level === 'hard' ? null : ring,
    ),
  );
}

const entry = (sign: SVGSVGElement | HTMLElement, text: string): HTMLElement =>
  el('div', {}, el('dt', {}, sign), el('dd', {}, text));
const entries = (...groups: readonly KeyGroup[]): HTMLElement[] =>
  briefLines(groups).map(({ keys, brief }) => entry(keycaps(keys), brief!));
const driveKeys = ({ of }: KeySigns): string[] => [
  of('forward'),
  of('left'),
  of('back'),
  of('right'),
];

/** The few words that fit into the match display. */
export function matchKeys(
  robot: RobotDefinition,
  level: AssistLevel,
  mode: ModeDefinition,
): HTMLElement[] {
  const { drive, grip, arm, match } = keyHelp(robot, level, mode);
  return [entry(keycaps(LETTERS), 'Drive'), ...entries(drive, grip, ...arm, match)];
}

/** What one of two people has on their side of the keyboard, in the order of a trip. */
function sideKeys(robot: RobotDefinition, level: AssistLevel, signs: KeySigns) {
  const { drive, grip, arm } = keyHelp(robot, level, null, signs);
  return {
    wheels: [entry(keycaps(driveKeys(signs)), 'Drive'), ...entries(drive)],
    grip: entries(grip),
    arm: entries(...arm),
    rescue: entry(keycaps([signs.page('rescue')]), 'Rescue'),
  };
}

/** For one of two friends. `camera` is the name of the present one, which changes. */
export function friendKeyList(
  robot: RobotDefinition,
  level: AssistLevel,
  signs: KeySigns,
  camera: HTMLElement,
): HTMLElement[] {
  const { wheels, grip, arm, rescue } = sideKeys(robot, level, signs);
  const view = el(
    'div',
    {},
    el('dt', {}, keycaps([signs.page('camera')])),
    el('dd', {}, 'Camera: ', camera),
  );
  return [...wheels, ...grip, view, ...arm, rescue];
}

/** For two people with one robot: what the one at the wheels has, then what the other one has. */
export function crewKeyList(
  robot: RobotDefinition,
  level: AssistLevel,
  set: KeySet,
  driver: Side,
): HTMLElement[] {
  const { wheels, grip, arm, rescue } = sideKeys(robot, level, crewSigns(set, driver));
  const of = (job: Job): HTMLElement =>
    el('div', {}, el('dt', { class: 'job', 'data-owner': job }, JOB_NAMES[job]));
  const { help, penalties } = set.both;
  return [
    of('driver'),
    ...wheels,
    rescue,
    of('operator'),
    ...grip,
    ...arm,
    entry(keycaps([nameOf(penalties)]), 'Penalties'),
    entry(keycaps([nameOf(help)]), 'Hide'),
  ];
}
