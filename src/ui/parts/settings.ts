/** The questions behind `Settings`, shared by the home screen and the pause menu. */
import { PACE_OF_LEVEL } from '../../progress/choices';
import type { CameraMode, PieceLook, Quality, Settings } from '../../progress/types';
import type { AssistLevel, Pace } from '../../control/types';
import type { RobotDefinition } from '../../robots/types';
import type { TreeValue } from '../../spec/rules';
import { inWords, keyFor } from '../logic/key-names';
import { LEVEL_NAMES } from '../logic/names';
import { choice, type Choice } from './choice';
import { keyHelp } from './keys';

export { LEVEL_NAMES };

export const CAMERA_NAMES: Record<CameraMode, string> = {
  driver: 'Driver',
  chase: 'Behind',
  top: 'Above',
  claw: 'Claw',
};

type Change = (change: Partial<Settings>) => void;

/** The first words a beginner reads about the ring and the number keys. */
const GUIDE = `A ring shows where the hand comes down. Keys ${keyFor('pose:pickup-block')} to ${keyFor('pose:place-cone')} find the right height.`;

export interface LevelChoice {
  readonly element: HTMLElement;
  /** What the hard level asks for depends on the robot. */
  show(level: AssistLevel, robot: RobotDefinition): void;
}

export function levelChoice(screen: string, change: Change): LevelChoice {
  let handKeys = '';
  const levels = choice<AssistLevel>({
    name: `${screen}-level`,
    title: 'Help',
    options: [
      {
        value: 'easy',
        label: LEVEL_NAMES.easy,
        note: `Helps you drive straight. ${GUIDE}`,
      },
      {
        value: 'medium',
        label: LEVEL_NAMES.medium,
        note: `You steer alone. ${GUIDE}`,
      },
      {
        value: 'hard',
        label: LEVEL_NAMES.hard,
        note: () =>
          `You steer alone, without the ring, and find every height by hand with ${handKeys}.`,
      },
    ],
    onChoose: (level) => change({ level, pace: PACE_OF_LEVEL[level] }),
  });
  return {
    element: levels.element,
    show(level, robot) {
      handKeys = inWords(
        keyHelp(robot, 'hard').arm.flatMap((group) => group.lines.flatMap((line) => line.keys)),
      );
      levels.set(level);
    },
  };
}

export const paceChoice = (screen: string, change: Change): Choice<Pace> =>
  choice({
    name: `${screen}-pace`,
    title: 'Robot speed',
    options: [
      { value: 'calm', label: 'Calm', note: 'Slow turns, easy to aim. Good for a first match.' },
      {
        value: 'normal',
        label: 'Normal',
        note: 'All the speed, with a soft start and gentle turns.',
      },
      { value: 'full', label: 'Full', note: 'Starts and turns at once. Hard to aim.' },
    ],
    onChoose: (pace) => change({ pace }),
  });

export const qualityChoice = (screen: string, change: Change): Choice<Quality> =>
  choice({
    name: `${screen}-quality`,
    title: 'Picture quality',
    options: [
      { value: 'auto', label: 'Auto', note: 'Goes down by itself when the picture gets slow.' },
      { value: 'high', label: 'High', note: 'Best look. Needs a fast computer.' },
      { value: 'balanced', label: 'Balanced', note: 'Good look, made for laptops.' },
      { value: 'fast', label: 'Fast', note: 'Simple look for slow computers.' },
    ],
    onChoose: (quality) => change({ quality }),
  });

export const cameraChoice = (screen: string, change: Change): Choice<CameraMode> =>
  choice({
    name: `${screen}-camera`,
    title: 'Camera',
    options: [
      {
        value: 'driver',
        label: CAMERA_NAMES.driver,
        note: 'You stand outside the field, as in the real match.',
      },
      { value: 'chase', label: CAMERA_NAMES.chase, note: 'Follows behind the robot.' },
      { value: 'top', label: CAMERA_NAMES.top, note: 'Looks down on the whole field.' },
      { value: 'claw', label: CAMERA_NAMES.claw, note: 'Looks at the claw from close by.' },
    ],
    onChoose: (camera) => change({ camera }),
  });

export const pieceChoice = (screen: string, change: Change): Choice<PieceLook> =>
  choice({
    name: `${screen}-pieces`,
    title: 'Piece colour',
    options: [
      { value: 'white', label: 'White', note: 'Plain foam, as it is sold.' },
      { value: 'colour', label: 'Colour', note: 'Painted, as in the official pictures.' },
    ],
    onChoose: (pieceLook) => change({ pieceLook }),
  });

export const treeChoice = (screen: string, change: Change): Choice<TreeValue> => {
  const note = 'The rule text adds up to 140 points, the poster says 90.';
  return choice({
    name: `${screen}-tree`,
    title: 'Points for a finished tree',
    options: [
      { value: 140, label: '140', note },
      { value: 90, label: '90', note },
    ],
    onChoose: (treeValue) => change({ treeValue }),
  });
};
