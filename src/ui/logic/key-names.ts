/** What is printed on the keys, found from what they do. Every text about a key starts here. */
import {
  KEYS,
  PAGE_KEYS,
  REPLAY_KEYS,
  SPEED_KEYS,
  SPOT_KEYS,
  type ReplaySpeed,
} from '../../control';
import type { Action } from '../../control/types';

/** "KeyW" is W, "ArrowUp" is up. */
const nameOf = (code: string): string =>
  code
    .replace(/^(Key|Digit)/, '')
    .replace(/^Shift.*/, 'Shift')
    .replace('Escape', 'Esc')
    .replace(/^Arrow(.*)/, (_, name: string) => name.toLowerCase());

/** All keys for an action, the usual one first. */
export const keysFor = (action: Action): string[] => [
  ...new Set(
    Object.keys(KEYS)
      .filter((code) => KEYS[code] === action)
      .map(nameOf),
  ),
];

/** The key for an action; the first one where two do the same. */
export const keyFor = (action: Action): string => keysFor(action)[0]!;

/** The key for something that the page does itself. */
export const pageKey = (name: keyof typeof PAGE_KEYS): string => nameOf(PAGE_KEYS[name]);

export const replayKey = (name: keyof typeof REPLAY_KEYS): string => nameOf(REPLAY_KEYS[name]);

export const spotKey = (name: keyof typeof SPOT_KEYS): string => nameOf(SPOT_KEYS[name]);

export const speedKey = (speed: ReplaySpeed): string =>
  nameOf(Object.entries(SPEED_KEYS).find(([, one]) => one === speed)![0]);

export const SPEED_LABELS: Record<ReplaySpeed, string> = {
  1: '1',
  0.5: '\u00bd',
  0.25: '\u00bc',
  0.125: '\u215b',
};

export const SPEED_NAMES: Record<ReplaySpeed, string> = {
  1: 'Normal speed',
  0.5: 'Half speed',
  0.25: 'A quarter of the speed',
  0.125: 'An eighth of the speed',
};
