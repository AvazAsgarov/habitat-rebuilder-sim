import { KEY_SETS, SIDES } from '../control';
import { BOT_SKILLS } from '../control/bot';
import { ROBOTS } from '../robots';
import { FACINGS, TEAMS } from '../spec/field';
import {
  CAMERAS,
  KEY_BARS,
  LEVELS,
  PACES,
  PIECE_LOOKS,
  QUALITIES,
  TEXT_SIZES,
  TREE_VALUES,
  VOLUMES,
  isOneOf,
} from './choices';
import { checkFor } from './company';
import { isRecord, read, write } from './storage';
import type { FriendSettings, KeysChecked, Settings } from './types';

const NAME = 'settings';

export const DEFAULT_SETTINGS: Settings = {
  level: 'easy',
  pace: null,
  treeValue: 140,
  breakdowns: false,
  quality: 'auto',
  pieceLook: 'colour',
  textSize: 'normal',
  camera: 'driver',
  keyBar: 'auto',
  volume: 2,
  robotId: ROBOTS[0]!.id,
  side: 'blue',
  facing: 'containers',
  botSkill: 'rookie',
  botRobot: 'same',
  crew: false,
  driver: 'left',
  first: null,
  friend: {
    robotId: ROBOTS[0]!.id,
    level: 'easy',
    pace: null,
    camera: 'driver',
    facing: 'containers',
  },
  keySet: KEY_SETS[0].id,
  keysChecked: [],
  modeId: 'free-practice',
};

export function loadSettings(): Settings {
  const stored = read(NAME);
  if (!isRecord(stored)) return DEFAULT_SETTINGS;
  const pick = <K extends keyof Settings>(key: K, choices: readonly Settings[K][]): Settings[K] => {
    const value = stored[key];
    return isOneOf(choices, value) ? value : DEFAULT_SETTINGS[key];
  };
  const ids = ROBOTS.map((robot) => robot.id);
  return {
    level: pick('level', LEVELS),
    pace: pick('pace', PACES),
    treeValue: pick('treeValue', TREE_VALUES),
    breakdowns: pick('breakdowns', [true, false]),
    quality: pick('quality', QUALITIES),
    pieceLook: pick('pieceLook', PIECE_LOOKS),
    textSize: pick('textSize', TEXT_SIZES),
    camera: pick('camera', CAMERAS),
    keyBar: pick('keyBar', KEY_BARS),
    volume: pick('volume', VOLUMES),
    robotId: pick('robotId', ids),
    side: pick('side', TEAMS),
    facing: pick('facing', FACINGS),
    botSkill: pick('botSkill', BOT_SKILLS),
    botRobot: pick('botRobot', ['same', ...ids]),
    crew: pick('crew', [true, false]),
    driver: pick('driver', SIDES),
    first: isRecord(stored.first) ? friendOf(stored.first, ids) : DEFAULT_SETTINGS.first,
    friend: friendOf(stored.friend, ids),
    keySet: pick(
      'keySet',
      KEY_SETS.map(({ id }) => id),
    ),
    keysChecked: checkedOf(stored.keysChecked),
    modeId: typeof stored.modeId === 'string' ? stored.modeId : DEFAULT_SETTINGS.modeId,
  };
}

/** Of a check without a word about what was checked nothing is known. */
function checkedOf(stored: unknown): readonly KeysChecked[] {
  const all = [true, false].flatMap((crew) => KEY_SETS.map(({ id }) => checkFor(crew, id)));
  const checked = Array.isArray(stored) ? all.filter((one) => stored.includes(one)) : [];
  return checked.length > 0 ? checked : DEFAULT_SETTINGS.keysChecked;
}

function friendOf(stored: unknown, ids: readonly string[]): FriendSettings {
  const usual = DEFAULT_SETTINGS.friend;
  if (!isRecord(stored)) return usual;
  const { robotId, level, pace, camera, facing } = stored;
  return {
    robotId: isOneOf(ids, robotId) ? robotId : usual.robotId,
    level: isOneOf(LEVELS, level) ? level : usual.level,
    pace: isOneOf(PACES, pace) ? pace : usual.pace,
    camera: isOneOf(CAMERAS, camera) ? camera : usual.camera,
    facing: isOneOf(FACINGS, facing) ? facing : usual.facing,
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
