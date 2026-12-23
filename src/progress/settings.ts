import { ROBOTS } from '../robots';
import { CAMERAS, LEVELS, PIECE_LOOKS, QUALITIES, TREE_VALUES, isOneOf } from './choices';
import { isRecord, read, write } from './storage';
import type { Settings } from './types';

const NAME = 'settings';

export const DEFAULT_SETTINGS: Settings = {
  level: 'easy',
  treeValue: 140,
  quality: 'auto',
  pieceLook: 'colour',
  camera: 'driver',
  robotId: ROBOTS[0]!.id,
};

export function loadSettings(): Settings {
  const stored = read(NAME);
  if (!isRecord(stored)) return DEFAULT_SETTINGS;
  const pick = <K extends keyof Settings>(key: K, choices: readonly Settings[K][]): Settings[K] => {
    const value = stored[key];
    return isOneOf(choices, value) ? value : DEFAULT_SETTINGS[key];
  };
  return {
    level: pick('level', LEVELS),
    treeValue: pick('treeValue', TREE_VALUES),
    quality: pick('quality', QUALITIES),
    pieceLook: pick('pieceLook', PIECE_LOOKS),
    camera: pick('camera', CAMERAS),
    robotId: pick(
      'robotId',
      ROBOTS.map((robot) => robot.id),
    ),
  };
}

export function saveSettings(settings: Settings): void {
  write(NAME, settings);
}
