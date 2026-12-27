/** The questions about the settings: what each one asks, and where its answer is kept. */
import { paceOf } from '../../progress';
import type { Settings } from '../../progress/types';
import { CAMERA_NAMES, FACING_NAMES, PACE_NAMES } from './names';

export interface Question<T extends string | number> {
  /** Names the radio buttons, together with the screen. */
  readonly id: string;
  /** For the style sheet, where one question looks different. */
  readonly class?: string;
  readonly title: string;
  readonly options: readonly {
    readonly value: T;
    readonly label: string;
    readonly note?: string;
  }[];
  /** Stands there instead of the note of an answer, where the style sheet finds no room for more. */
  readonly noRoom?: string;
  /** The answer that counts now. */
  read(settings: Settings): T;
  /** What changes with this answer. */
  answer(value: T): Partial<Settings>;
}

/** Takes the kind of value from the answers. */
const question = <T extends string | number>(one: Question<T>): Question<T> => one;

const MORE_COVERED = 'Penalty cards cover more of the field.';
export const TEXT = question({
  id: 'text',
  class: 'choice-text',
  title: 'Text size',
  options: [
    { value: 'normal', label: 'Normal' },
    { value: 'large', label: 'Large', note: MORE_COVERED },
    { value: 'largest', label: 'Very large', note: MORE_COVERED },
  ],
  noRoom: 'Larger text needs a larger window.',
  read: ({ textSize }) => textSize,
  answer: (textSize) => ({ textSize }),
});

/** Not for two friends: there the left one is always blue. */
const SIDE = question({
  id: 'side',
  title: 'Your side',
  options: [
    { value: 'blue', label: 'Blue', note: 'You start on the left.' },
    { value: 'red', label: 'Red', note: 'You start on the right.' },
  ],
  read: ({ side }) => side,
  answer: (side) => ({ side }),
});

const FACING = question({
  id: 'facing',
  title: 'Start direction',
  options: [
    {
      value: 'containers',
      label: FACING_NAMES.containers,
      note: 'Your robot looks at them.',
    },
    {
      value: 'nursery',
      label: FACING_NAMES.nursery,
      note: 'Saves the first turn. Drills start as always.',
    },
  ],
  read: ({ facing }) => facing,
  answer: (facing) => ({ facing }),
});

export const PACE = question({
  id: 'pace',
  title: 'Robot speed',
  options: [
    { value: 'calm', label: PACE_NAMES.calm, note: 'Slow and easy to aim.' },
    { value: 'normal', label: PACE_NAMES.normal, note: 'Fast, with gentle turns.' },
    { value: 'full', label: PACE_NAMES.full, note: 'Turns fast. Hard to aim.' },
  ],
  read: paceOf,
  answer: (pace) => ({ pace }),
});

const BREAKDOWNS = question({
  id: 'breakdowns',
  title: 'Breakdowns',
  options: [
    { value: 'off', label: 'Off', note: 'The robot survives everything.' },
    { value: 'on', label: 'On', note: 'A hard crash breaks a chain or the hand.' },
  ],
  read: ({ breakdowns }) => (breakdowns ? 'on' : 'off'),
  answer: (value) => ({ breakdowns: value === 'on' }),
});

export const VOLUME = question({
  id: 'volume',
  title: 'Sound',
  options: [
    { value: 0, label: 'Off' },
    { value: 1, label: 'Low' },
    { value: 2, label: 'Medium' },
    { value: 3, label: 'High' },
  ],
  read: ({ volume }) => volume,
  answer: (volume) => ({ volume }),
});

export const QUALITY = question({
  id: 'quality',
  title: 'Picture quality',
  options: [
    { value: 'auto', label: 'Auto', note: 'Gets simpler when the picture is slow.' },
    { value: 'high', label: 'High', note: 'Needs a fast computer.' },
    { value: 'balanced', label: 'Balanced', note: 'For laptops.' },
    { value: 'fast', label: 'Fast', note: 'For slow computers.' },
  ],
  read: ({ quality }) => quality,
  answer: (quality) => ({ quality }),
});

export const CAMERA = question({
  id: 'camera',
  title: 'Camera',
  options: [
    {
      value: 'driver',
      label: CAMERA_NAMES.driver,
      note: 'As in the real match. The small picture is extra help.',
    },
    { value: 'chase', label: CAMERA_NAMES.chase, note: 'Follows the robot.' },
    { value: 'top', label: CAMERA_NAMES.top, note: 'The whole field.' },
    { value: 'claw', label: CAMERA_NAMES.claw, note: 'Close to the claw.' },
  ],
  read: ({ camera }) => camera,
  answer: (camera) => ({ camera }),
});

const PIECES = question({
  id: 'pieces',
  title: 'Piece colour',
  options: [
    { value: 'white', label: 'White', note: 'Plain foam.' },
    { value: 'colour', label: 'Colour', note: 'As in the official pictures.' },
  ],
  read: ({ pieceLook }) => pieceLook,
  answer: (pieceLook) => ({ pieceLook }),
});

const SOURCES = 'The rules say 140, the poster says 90.';
const TREE = question({
  id: 'tree',
  title: 'Points for a finished tree',
  options: [
    { value: 140, label: '140', note: SOURCES },
    { value: 90, label: '90', note: SOURCES },
  ],
  read: ({ treeValue }) => treeValue,
  answer: (treeValue) => ({ treeValue }),
});

/**
 * All of them, as the settings page asks them. Whoever needs larger text has to find it before
 * anything else.
 */
export const QUESTIONS: readonly Question<string | number>[] = [
  TEXT,
  SIDE,
  FACING,
  PACE,
  BREAKDOWNS,
  VOLUME,
  QUALITY,
  CAMERA,
  PIECES,
  TREE,
];
