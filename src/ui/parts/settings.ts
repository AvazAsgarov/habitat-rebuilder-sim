/** The questions behind `Settings`, shared by the home screen and the pause menu. */
import type { CameraMode, PieceLook, Quality, Settings } from '../../progress/types';
import type { AssistLevel } from '../../control/types';
import type { TreeValue } from '../../spec/rules';
import { choice, type Choice } from './choice';

export const LEVEL_NAMES: Record<AssistLevel, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export const CAMERA_NAMES: Record<CameraMode, string> = {
  driver: 'Driver',
  chase: 'Behind',
  top: 'Above',
  claw: 'Claw',
};

type Change = (change: Partial<Settings>) => void;

export const levelChoice = (screen: string, change: Change): Choice<AssistLevel> =>
  choice({
    name: `${screen}-level`,
    title: 'Help',
    options: [
      {
        value: 'easy',
        label: LEVEL_NAMES.easy,
        note: 'The robot helps you drive straight. Keys 1 to 6 move the arm for you.',
      },
      {
        value: 'medium',
        label: LEVEL_NAMES.medium,
        note: 'You steer alone. Keys 1 to 6 move the arm for you.',
      },
      {
        value: 'hard',
        label: LEVEL_NAMES.hard,
        note: 'You steer alone and move the arm by hand with E, Q, R and F.',
      },
    ],
    onChoose: (level) => change({ level }),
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
