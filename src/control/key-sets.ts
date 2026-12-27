/**
 * Keys for two people in front of one keyboard, by KeyboardEvent.code. No key belongs to both. The
 * reasons are in docs/design/simulator-design.md, "Two people, one keyboard".
 */
import type { Team } from '../spec/field';
import { KEYS, PAGE_KEYS, type KeyMap } from './keys';
import type { Action } from './types';

/** Where somebody sits. The left one drives blue, or shares the robot with the right one. */
export type Side = 'left' | 'right';
export const SIDES: readonly Side[] = ['left', 'right'];
/** Between two friends, and as the first player of every match. */
export const TEAM_AT: Readonly<Record<Side, Team>> = { left: 'blue', right: 'red' };

export type KeySetId = 'arrows' | 'letters';

export interface KeySet {
  readonly id: KeySetId;
  readonly title: string;
  /** Everything that a robot can do, for each of them. */
  readonly keys: Readonly<Record<Side, KeyMap>>;
  /** Keys of the page that each of them has for themselves. */
  readonly page: Readonly<Record<Side, Readonly<Record<'camera' | 'rescue', string>>>>;
  /** Keys of the page that belong to both. */
  readonly both: Readonly<
    Record<'help' | 'replay' | 'penalties' | 'pause' | 'back' | 'sound', string>
  >;
}

/**
 * The left hand side is the one that a single player has: whoever has practised alone knows it. Its
 * Shift key is the only one that anybody uses. While both are down, Windows does not tell that the
 * first one was let go, so one robot would stay slow for as long as the other one is.
 */
const LEFT: KeyMap = {
  ...Object.fromEntries(
    Object.entries(KEYS).filter(([code]) => !code.startsWith('Arrow') && code !== 'ShiftRight'),
  ),
  KeyZ: 'slow',
};
const LEFT_PAGE = { camera: PAGE_KEYS.camera, rescue: PAGE_KEYS.rescue };
/**
 * A rescue costs points, so its key is held for a moment, and none lies beside a key that a finger of
 * the right hand holds. With the letters only `B` is like that, and only an arrow for the camera.
 */
const RIGHT_PAGE = {
  arrows: { camera: 'KeyO', rescue: 'KeyM' },
  letters: { camera: 'ArrowLeft', rescue: 'KeyB' },
} as const;
const { help, replay, penalties, pause, back } = PAGE_KEYS;
/** The usual one is a rescue with the arrows, and with the letters it lies beside keys that are held. */
const sound = 'KeyY';

/** In the same order as 1 to 6. */
const DIGITS: KeyMap = {
  Digit7: 'pose:pickup-block',
  Digit8: 'pose:pickup-cone',
  Digit9: 'pose:carry',
  Digit0: 'pose:place-1',
  Minus: 'pose:place-2',
  Equal: 'pose:place-cone',
};
const HAND: KeyMap = { BracketLeft: 'arm-down', BracketRight: 'arm-up' };

/** The usual one first. */
export const KEY_SETS: readonly [KeySet, ...KeySet[]] = [
  {
    id: 'arrows',
    title: 'Arrows',
    keys: {
      left: LEFT,
      right: {
        ArrowUp: 'forward',
        ArrowDown: 'back',
        ArrowLeft: 'left',
        ArrowRight: 'right',
        Slash: 'slow',
        Enter: 'grip',
        ...DIGITS,
        ...HAND,
        Semicolon: 'tool-down',
        Quote: 'tool-up',
      },
    },
    page: { left: LEFT_PAGE, right: RIGHT_PAGE.arrows },
    both: { help, replay, penalties, pause, back, sound },
  },
  {
    // For keyboards that lose a key of the first set: letters are wired in another way than arrows.
    id: 'letters',
    title: 'Letters',
    keys: {
      left: LEFT,
      right: {
        KeyI: 'forward',
        KeyK: 'back',
        KeyJ: 'left',
        KeyL: 'right',
        Quote: 'slow',
        KeyP: 'grip',
        ...DIGITS,
        ...HAND,
        Period: 'tool-down',
        Slash: 'tool-up',
      },
    },
    page: { left: LEFT_PAGE, right: RIGHT_PAGE.letters },
    both: { help, replay, penalties: 'KeyG', pause, back, sound },
  },
];

/** The set with this name, or the usual one. */
export const keySet = (id: string): KeySet => KEY_SETS.find((set) => set.id === id) ?? KEY_SETS[0];

const WHEELS: ReadonlySet<Action> = new Set(['forward', 'back', 'left', 'right', 'slow']);

/** The hand that would drive lies on these keys anyway, so there they move the arm by hand. */
const ARM_BY_HAND: Partial<Record<Action, Action>> = {
  forward: 'arm-up',
  back: 'arm-down',
  left: 'tool-down',
  right: 'tool-up',
};

/** One has the wheels, the other one has the arm and the claw. Together they are one player. */
export function crewKeys({ keys }: KeySet, driver: Side): Readonly<Record<Side, KeyMap>> {
  const drives = (action: Action) => (WHEELS.has(action) ? action : undefined);
  const operates = (action: Action) => (WHEELS.has(action) ? ARM_BY_HAND[action] : action);
  const of = (side: Side): KeyMap => changed(keys[side], side === driver ? drives : operates);
  return { left: of('left'), right: of('right') };
}

const changed = (keys: KeyMap, change: (action: Action) => Action | undefined): KeyMap =>
  Object.fromEntries(
    Object.entries(keys).flatMap(([code, action]) => {
      const next = change(action);
      return next ? [[code, next]] : [];
    }),
  );
