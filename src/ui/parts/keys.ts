/**
 * The key help for one robot on one help level. It lists only keys that do something there. What the
 * keys do lives in src/control; what they are good for comes with the robot.
 */
import type { AssistLevel } from '../../control/types';
import { allowsRewind } from '../../modes';
import type { ModeDefinition } from '../../modes/types';
import { POSES } from '../../robots';
import type { KeyText, ReadyPose, RobotDefinition } from '../../robots/types';
import { RULES } from '../../spec/rules';
import { ALONE, keysFor, pageKey, type KeySigns } from '../logic/key-names';

/** What the mouse does on every picture of the field. */
export const LOOK_AROUND = 'Drag to look around, wheel to zoom';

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

/** In the one line below the match, keys with the same words stand together. */
const READY_BRIEF: Record<ReadyPose, string> = {
  'pickup-block': 'Pick up',
  'pickup-cone': 'Pick up',
  carry: 'Carry',
  'place-1': 'Place',
  'place-2': 'Place',
  'place-cone': 'Place',
};

const line = (keys: readonly string[], { text, brief }: KeyText): KeyLine => ({
  keys,
  text,
  brief,
});

/** Null for the home screen, where any mode can come next. */
type NextMode = Pick<ModeDefinition, 'drill' | 'opponent'> | null;

/**
 * A match has no key that starts it again, so that nobody loses it by accident. What going back costs
 * has to be read before the first press.
 */
function backLines(mode: NextMode): KeyLine[] {
  const keys = [pageKey('back')];
  // The pause menu shows the list too, and there nobody may lose a run by one wrong key.
  if (mode?.drill) {
    return [{ keys, text: 'Start the drill again (not during a pause)', brief: 'Again' }];
  }
  if (mode && !allowsRewind(mode)) return [];
  const text = `5 seconds back (practice: no best score)${mode ? '' : ', not against a bot'}`;
  return [{ keys, text, brief: '5 s back (practice)' }];
}

export function keyHelp(
  { keys }: RobotDefinition,
  level: AssistLevel,
  mode: NextMode = null,
  signs: KeySigns = ALONE,
): KeyHelp {
  const [arm, other] = keys.hand;
  const upAndDown = [signs.of('arm-up'), signs.of('arm-down')];
  return {
    drive: {
      title: 'Drive',
      lines: [
        {
          keys: [signs.of('slow')],
          text: 'Hold the left one to go slowly',
          brief: 'Slow',
        },
      ],
    },
    grip: { title: 'Grip', lines: [line([signs.of('grip')], keys.grip)] },
    arm:
      level === 'hard'
        ? [
            {
              title: 'Move by hand',
              lines: [
                line(upAndDown, arm),
                ...(other ? [line([signs.of('tool-up'), signs.of('tool-down')], other)] : []),
              ],
            },
          ]
        : [
            {
              title: 'Ready positions',
              lines: READY_POSES.map((pose) => ({
                keys: [signs.of(`pose:${pose}`)],
                text: keys.ready[pose],
                brief: READY_BRIEF[pose],
              })),
            },
            { title: 'Small corrections', lines: [{ keys: upAndDown, text: arm.text }] },
          ],
    match: {
      title: 'Match',
      lines: [
        { keys: [signs.page('camera')], text: 'Next camera' },
        { keys: ['Mouse'], text: LOOK_AROUND },
        {
          keys: [signs.page('rescue')],
          text: `Rescue or repair the robot (${-RULES['P-TOUCH'].points} points, free in your Starting Plot)`,
          brief: 'Rescue',
        },
        // The card of a penalty names this key, at the moment when there is something to see.
        { keys: [pageKey('replay')], text: 'Replay a mistake' },
        ...backLines(mode),
        ...(mode?.drill
          ? []
          : [{ keys: [pageKey('penalties')], text: 'Penalty list', brief: 'Penalties' }]),
        { keys: [pageKey('sound')], text: 'Sound on or off' },
        { keys: [pageKey('help')], text: 'Keys on or off', brief: 'Hide' },
        { keys: [pageKey('pause')], text: 'Pause' },
      ],
    },
  };
}

/** The help in one line: only what has short words, and neighbours with the same words as one. */
export function briefLines(groups: readonly KeyGroup[]): KeyLine[] {
  const lines = groups.flatMap((group) => group.lines);
  return lines.reduce<KeyLine[]>((all, line) => {
    const before = all.at(-1);
    if (!line.brief) return all;
    if (before?.brief !== line.brief) return [...all, line];
    return [...all.slice(0, -1), { ...before, keys: [...before.keys, ...line.keys] }];
  }, []);
}
