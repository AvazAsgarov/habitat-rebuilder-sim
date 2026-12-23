/** Every key a player can press, in the words of the key help. What the keys do lives in src/control. */
import { RULES } from '../../spec/rules';

export interface KeyLine {
  /** Keys as printed on the keyboard; the arrows are drawn. */
  readonly keys: readonly string[];
  readonly text: string;
  /** Shorter words for the help during a match; lines without them are left out there. */
  readonly brief?: string;
  /** ready: only where the arm has ready positions. hand: only useful where it has none. */
  readonly arm?: 'ready' | 'hand';
}

export interface KeyGroup {
  readonly title: string;
  readonly lines: readonly KeyLine[];
}

/** The driving keys: forward, left, back, right. */
export const LETTERS = ['W', 'A', 'S', 'D'] as const;
export const ARROWS = ['up', 'left', 'down', 'right'] as const;

export const KEY_GROUPS = {
  drive: {
    title: 'Drive',
    lines: [
      { keys: ['Shift'], text: 'Hold to drive slowly. Best with the left Shift', brief: 'Slow' },
    ],
  },
  claw: {
    title: 'Claw',
    lines: [{ keys: ['Space'], text: 'Grip or let go', brief: 'Grip / let go' }],
  },
  match: {
    title: 'Match',
    lines: [
      { keys: ['C'], text: 'Next camera' },
      {
        keys: ['T'],
        text: `Rescue a stuck robot (costs ${-RULES['P-TOUCH'].points})`,
        brief: 'Rescue',
      },
      { keys: ['L'], text: 'Penalty list', brief: 'Penalty list' },
      { keys: ['H'], text: 'Show or hide the keys', brief: 'Hide keys' },
      { keys: ['Esc'], text: 'Pause' },
    ],
  },
  ready: {
    title: 'Move the arm (Easy and Medium)',
    lines: [
      { keys: ['1'], text: 'Down to pick up a block', brief: 'Pick up block', arm: 'ready' },
      { keys: ['2'], text: 'Down to pick up a cone', brief: 'Pick up cone', arm: 'ready' },
      { keys: ['3'], text: 'Up to carry', brief: 'Carry', arm: 'ready' },
      { keys: ['4'], text: 'Place the first block', brief: 'First block', arm: 'ready' },
      { keys: ['5'], text: 'Place the second block', brief: 'Second block', arm: 'ready' },
      { keys: ['6'], text: 'Place the cone', brief: 'Place cone', arm: 'ready' },
    ],
  },
  hand: {
    title: 'Move the arm by hand',
    lines: [
      { keys: ['E', 'Q'], text: 'Arm up, arm down', brief: 'Arm up / down', arm: 'hand' },
      {
        keys: ['R', 'F'],
        text: 'Wrist up, wrist down (Hard only)',
        brief: 'Wrist up / down',
        arm: 'hand',
      },
    ],
  },
} as const satisfies Record<string, KeyGroup>;
