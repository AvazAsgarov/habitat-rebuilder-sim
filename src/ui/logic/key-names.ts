/** What is printed on the keys, found from what they do. Every text about a key starts here. */
import {
  crewKeys,
  JUDGE_KEYS,
  KEYS,
  PAGE_KEYS,
  REPLAY_KEYS,
  RULE_KEYS,
  SPEED_KEYS,
  SPOT_KEYS,
  type KeyMap,
  type KeySet,
  type ReplaySpeed,
  type Side,
} from '../../control';
import type { Action } from '../../control/types';

const SIGNS: Readonly<Record<string, string>> = {
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
};

/** "KeyW" is W, "ArrowUp" is up. */
export const nameOf = (code: string): string =>
  SIGNS[code] ??
  code
    .replace(/^(Key|Digit)/, '')
    .replace(/^Shift.*/, 'Shift')
    .replace('Escape', 'Esc')
    .replace(/^Arrow(.*)/, (_, name: string) => name.toLowerCase());

/** In a sentence: "with S", but "with the down arrow". */
export const inWords = (sign: string): string =>
  /^(up|down|left|right)$/.test(sign) ? `the ${sign} arrow` : sign;

/** Keys that everybody has for themselves, next to those of the robot. */
export type OwnPageKey = 'camera' | 'rescue';

/** The keys of one person, by what is printed on them. */
export interface KeySigns {
  /** All keys for an action, the usual one first. */
  all(action: Action): string[];
  /** The key for an action; the first one where two do the same. */
  of(action: Action): string;
  page(name: OwnPageKey): string;
  /** What to do for a rescue: "Press T", or for one of two people "Hold T". */
  readonly rescue: { readonly long: string; readonly short: string };
}

function signsOf(
  map: KeyMap,
  page: Readonly<Record<OwnPageKey, string>>,
  isHeld: boolean,
): KeySigns {
  const all = (action: Action): string[] => [
    ...new Set(
      Object.keys(map)
        .filter((code) => map[code] === action)
        .map(nameOf),
    ),
  ];
  const key = inWords(nameOf(page.rescue));
  return {
    all,
    of: (action) => all(action)[0]!,
    page: (name) => nameOf(page[name]),
    rescue: isHeld
      ? { long: `Hold ${key}`, short: `hold ${key}` }
      : { long: `Press ${key}`, short: key },
  };
}

/** Whoever plays alone has them all. */
export const ALONE: KeySigns = signsOf(KEYS, PAGE_KEYS, false);

/** One of two friends. */
export const friendSigns = ({ keys, page }: KeySet, side: Side): KeySigns =>
  signsOf(keys[side], page[side], true);

/** Two people with one robot: each action has a key on one of the two sides. */
export function crewSigns(set: KeySet, driver: Side): KeySigns {
  const keys = crewKeys(set, driver);
  return signsOf({ ...keys.left, ...keys.right }, set.page[driver], true);
}

export const keysFor = ALONE.all;
export const keyFor = ALONE.of;

/** The key for something that the page does itself. */
export const pageKey = (name: keyof typeof PAGE_KEYS): string => nameOf(PAGE_KEYS[name]);

export const replayKey = (name: keyof typeof REPLAY_KEYS): string => nameOf(REPLAY_KEYS[name]);

export const judgeKey = (name: keyof typeof JUDGE_KEYS): string => nameOf(JUDGE_KEYS[name]);

/** For the first, second and so on of the rules on the screen. */
export const ruleKey = (index: number): string => nameOf(RULE_KEYS[index]!);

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
