import { BOT_SKILLS } from '../control/bot';
import { ROBOTS } from '../robots';
import {
  CAMERAS,
  KEY_BARS,
  LEVELS,
  PACE_OF_LEVEL,
  PACES,
  PIECE_LOOKS,
  QUALITIES,
  TREE_VALUES,
  isOneOf,
} from './choices';
import { isRecord, read, write } from './storage';
import type { Settings } from './types';

const NAME = 'settings';

export const DEFAULT_SETTINGS: Settings = {
  level: 'easy',
  pace: PACE_OF_LEVEL.easy,
  treeValue: 140,
  quality: 'auto',
  pieceLook: 'colour',
  camera: 'driver',
  keyBar: 'auto',
  robotId: ROBOTS[0]!.id,
  botSkill: 'rookie',
  botRobot: 'same',
  modeId: 'free-practice',
};

export function loadSettings(): Settings {
  const stored = read(NAME);
  if (!isRecord(stored)) return DEFAULT_SETTINGS;
  const pick = <K extends keyof Settings>(key: K, choices: readonly Settings[K][]): Settings[K] => {
    const value = stored[key];
    return isOneOf(choices, value) ? value : DEFAULT_SETTINGS[key];
  };
  const level = pick('level', LEVELS);
  const ids = ROBOTS.map((robot) => robot.id);
  return {
    level,
    pace: isOneOf(PACES, stored.pace) ? stored.pace : PACE_OF_LEVEL[level],
    treeValue: pick('treeValue', TREE_VALUES),
    quality: pick('quality', QUALITIES),
    pieceLook: pick('pieceLook', PIECE_LOOKS),
    camera: pick('camera', CAMERAS),
    keyBar: pick('keyBar', KEY_BARS),
    robotId: pick('robotId', ids),
    botSkill: pick('botSkill', BOT_SKILLS),
    botRobot: pick('botRobot', ['same', ...ids]),
    modeId: typeof stored.modeId === 'string' ? stored.modeId : DEFAULT_SETTINGS.modeId,
  };
}

/**
 * Keeps what is different from `before`. The rest may have been changed in another tab meanwhile,
 * and this one must not turn that back.
 */
export function saveSettings(settings: Settings, before?: Settings): void {
  const changed = Object.entries(settings).filter(
    ([key, value]) => value !== before?.[key as keyof Settings],
  );
  write(NAME, { ...loadSettings(), ...Object.fromEntries(changed) });
}
