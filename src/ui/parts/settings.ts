/** The questions behind `Settings`, shared by the home screen and the pause menu. */
import type {
  CameraMode,
  PieceLook,
  Quality,
  Settings,
  TextSize,
  Volume,
} from '../../progress/types';
import type { Pace } from '../../control/types';
import type { Facing, Team } from '../../spec/field';
import type { TreeValue } from '../../spec/rules';
import { FACING_NAMES, PACE_NAMES } from '../logic/names';
import { choice, type Choice } from './choice';

export const CAMERA_NAMES: Record<CameraMode, string> = {
  driver: 'Driver',
  chase: 'Behind',
  top: 'Above',
  claw: 'Claw',
};

type Change = (change: Partial<Settings>) => void;

/** Not for two friends: there the left one is always blue. */
export const sideChoice = (screen: string, change: Change): Choice<Team> =>
  choice({
    name: `${screen}-side`,
    title: 'Your side',
    options: [
      { value: 'blue', label: 'Blue', note: 'You start on the left.' },
      { value: 'red', label: 'Red', note: 'You start on the right.' },
    ],
    onChoose: (side) => change({ side }),
  });

export const facingChoice = (screen: string, change: Change): Choice<Facing> =>
  choice({
    name: `${screen}-facing`,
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
    onChoose: (facing) => change({ facing }),
  });

export const paceChoice = (
  screen: string,
  change: (part: { readonly pace: Pace }) => void,
  title = 'Robot speed',
): Choice<Pace> =>
  choice({
    name: `${screen}-pace`,
    title,
    options: [
      { value: 'calm', label: PACE_NAMES.calm, note: 'Slow and easy to aim.' },
      { value: 'normal', label: PACE_NAMES.normal, note: 'Fast, with gentle turns.' },
      { value: 'full', label: PACE_NAMES.full, note: 'Turns fast. Hard to aim.' },
    ],
    onChoose: (pace) => change({ pace }),
  });

export const breakdownsChoice = (screen: string, change: Change): Choice<'off' | 'on'> =>
  choice({
    name: `${screen}-breakdowns`,
    title: 'Breakdowns',
    options: [
      { value: 'off', label: 'Off', note: 'The robot survives everything.' },
      { value: 'on', label: 'On', note: 'A hard crash breaks a chain or the hand.' },
    ],
    onChoose: (answer) => change({ breakdowns: answer === 'on' }),
  });

export const qualityChoice = (screen: string, change: Change): Choice<Quality> =>
  choice({
    name: `${screen}-quality`,
    title: 'Picture quality',
    options: [
      { value: 'auto', label: 'Auto', note: 'Gets simpler when the picture is slow.' },
      { value: 'high', label: 'High', note: 'Needs a fast computer.' },
      { value: 'balanced', label: 'Balanced', note: 'For laptops.' },
      { value: 'fast', label: 'Fast', note: 'For slow computers.' },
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
        note: 'As in the real match. The small picture is extra help.',
      },
      { value: 'chase', label: CAMERA_NAMES.chase, note: 'Follows the robot.' },
      { value: 'top', label: CAMERA_NAMES.top, note: 'The whole field.' },
      { value: 'claw', label: CAMERA_NAMES.claw, note: 'Close to the claw.' },
    ],
    onChoose: (camera) => change({ camera }),
  });

export const volumeChoice = (screen: string, change: Change): Choice<Volume> =>
  choice({
    name: `${screen}-volume`,
    title: 'Sound',
    options: [
      { value: 0, label: 'Off' },
      { value: 1, label: 'Low' },
      { value: 2, label: 'Medium' },
      { value: 3, label: 'High' },
    ],
    onChoose: (volume) => change({ volume }),
  });

export const textChoice = (screen: string, change: Change): Choice<TextSize> => {
  // The style sheet shows it only where the text cannot grow any more.
  const note = 'Larger text needs a larger window.';
  const made = choice<TextSize>({
    name: `${screen}-text`,
    title: 'Text size',
    options: [
      { value: 'normal', label: 'Normal', note },
      { value: 'large', label: 'Large', note },
      { value: 'largest', label: 'Very large', note },
    ],
    onChoose: (textSize) => change({ textSize }),
  });
  made.element.classList.add('choice-text');
  return made;
};

export const pieceChoice = (screen: string, change: Change): Choice<PieceLook> =>
  choice({
    name: `${screen}-pieces`,
    title: 'Piece colour',
    options: [
      { value: 'white', label: 'White', note: 'Plain foam.' },
      { value: 'colour', label: 'Colour', note: 'As in the official pictures.' },
    ],
    onChoose: (pieceLook) => change({ pieceLook }),
  });

export const treeChoice = (screen: string, change: Change): Choice<TreeValue> => {
  const note = 'The rules say 140, the poster says 90.';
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
