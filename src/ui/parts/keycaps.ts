/** Keys drawn as keycaps: alone, as the two driving clusters, and as the help for one robot. */
import type { KeySet, Side } from '../../control';
import type { AssistLevel } from '../../control/types';
import type { ModeDefinition } from '../../modes/types';
import type { RobotDefinition } from '../../robots/types';
import { JOB_NAMES, type Job } from '../logic/calls';
import { crewSigns, type KeySigns } from '../logic/key-names';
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
  return el(
    'div',
    { class: 'key-overview' },
    el('div', {}, section(drive, clusters), section(match)),
    el('div', {}, section(grip), ...arm.map((group) => section(group))),
  );
}

const entry = (sign: SVGSVGElement | HTMLElement, text: string): HTMLElement =>
  el('div', {}, el('dt', {}, sign), el('dd', {}, text));
const entries = (...groups: readonly KeyGroup[]): HTMLElement[] =>
  briefLines(groups).map(({ keys, brief }) => entry(keycaps(keys), brief!));
/** Whoever sees the ring for the first time finds here what it means. */
const ringEntry = (level: AssistLevel): HTMLElement[] =>
  level === 'hard' ? [] : [entry(icon('ring'), 'Hand comes down')];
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
  return [
    ...ringEntry(level),
    entry(keycaps(LETTERS), 'Drive'),
    ...entries(drive, grip, ...arm, match),
  ];
}

/**
 * The same for one of two people: what is on their side of the keyboard. In a crew, `job` says which
 * half of the work that is.
 */
export function ownKeys(
  robot: RobotDefinition,
  level: AssistLevel,
  signs: KeySigns,
  job: Job | null = null,
): HTMLElement[] {
  const { drive, grip, arm } = keyHelp(robot, level, null, signs);
  const rescue = entry(keycaps([signs.page('rescue')]), 'Rescue');
  return [
    ...(job === 'operator' ? [] : [entry(keycaps(driveKeys(signs)), 'Drive'), ...entries(drive)]),
    ...(job === 'driver' ? [] : [...entries(grip, ...arm), ...ringEntry(level)]),
    ...(job === 'operator' ? [] : [rescue]),
  ];
}

/** For two people with one robot: what the one at the wheels has, then what the other one has. */
export function crewKeyList(
  robot: RobotDefinition,
  level: AssistLevel,
  set: KeySet,
  driver: Side,
): HTMLElement[] {
  const signs = crewSigns(set, driver);
  return (['driver', 'operator'] as const).flatMap((job) => [
    el('div', {}, el('dt', { class: 'job', 'data-owner': job }, JOB_NAMES[job])),
    ...ownKeys(robot, level, signs, job),
  ]);
}
