/**
 * The key help for one robot on one help level. It lists only keys that do something there. What the
 * keys do lives in src/control; what they are good for comes with the robot.
 */
import type { AssistLevel } from '../../control/types';
import { POSES } from '../../robots';
import type { KeyText, RobotDefinition } from '../../robots/types';
import { RULES } from '../../spec/rules';
import { keyFor, keysFor, pageKey } from '../logic/key-names';

export interface KeyLine {
  /** Keys as printed on the keyboard; the arrows are drawn. */
  readonly keys: readonly string[];
  readonly text: string;
  /** Shorter words for the help during a match; lines without them are left out there. */
  readonly brief?: string;
}

export interface KeyGroup {
  readonly title: string;
  readonly lines: readonly KeyLine[];
}

export interface KeyHelp {
  readonly drive: KeyGroup;
  readonly grip: KeyGroup;
  /** The arm or the lift: ready positions, moves by hand, or both. */
  readonly arm: readonly KeyGroup[];
  readonly match: KeyGroup;
}

/** The driving keys, twice: the left hand has letters, the right hand arrows. */
const DRIVE = (['forward', 'left', 'back', 'right'] as const).map(keysFor);
export const LETTERS = DRIVE.map(([letter]) => letter!);
export const ARROWS = DRIVE.map(([, arrow]) => arrow!);

const READY_POSES = POSES.filter((pose) => pose !== 'start');

const line = (keys: readonly string[], { text, brief }: KeyText): KeyLine => ({
  keys,
  text,
  brief,
});

export function keyHelp({ keys }: RobotDefinition, level: AssistLevel): KeyHelp {
  const [arm, other] = keys.hand;
  const upAndDown = [keyFor('arm-up'), keyFor('arm-down')];
  return {
    drive: {
      title: 'Drive',
      lines: [
        {
          keys: [keyFor('slow')],
          text: 'Hold to go slowly. Best with the left Shift',
          brief: 'Slow',
        },
      ],
    },
    grip: { title: 'Grip', lines: [line([keyFor('grip')], keys.grip)] },
    arm:
      level === 'hard'
        ? [
            {
              title: 'Move by hand',
              lines: [
                line(upAndDown, arm),
                ...(other ? [line([keyFor('tool-up'), keyFor('tool-down')], other)] : []),
              ],
            },
          ]
        : [
            {
              title: 'Ready positions',
              lines: READY_POSES.map((pose) => line([keyFor(`pose:${pose}`)], keys.ready[pose])),
            },
            { title: 'Small corrections', lines: [{ keys: upAndDown, text: arm.text }] },
          ],
    match: {
      title: 'Match',
      lines: [
        { keys: [pageKey('camera')], text: 'Next camera' },
        { keys: ['Mouse'], text: 'Drag to look around, wheel to zoom' },
        {
          keys: [pageKey('rescue')],
          text: `Rescue a stuck robot (costs ${-RULES['P-TOUCH'].points})`,
          brief: 'Rescue',
        },
        { keys: [pageKey('penalties')], text: 'Penalty list', brief: 'Penalty list' },
        { keys: [pageKey('help')], text: 'Show or hide the keys', brief: 'Hide keys' },
        { keys: [pageKey('pause')], text: 'Pause' },
      ],
    },
  };
}
