import { describe, expect, test } from 'vitest';
import { ArmDriver, KEYS } from '../../control';
import type { Action, AssistLevel } from '../../control/types';
import { ROBOTS } from '../../robots';
import type { RobotDefinition } from '../../robots/types';
import { scene } from '../../rules/testing/scene';
import { ARROWS, keyHelp, LETTERS, pressKey } from './keys';

const LEVELS: readonly AssistLevel[] = ['easy', 'medium', 'hard'];
const CASES = ROBOTS.flatMap((robot) => LEVELS.map((level) => ({ robot, level, id: robot.name })));

/** The label on a key for its code: "KeyW" is W, "ArrowUp" is up. */
const labelOf = (code: string): string =>
  code
    .replace(/^(Key|Digit)/, '')
    .replace(/^Shift.*/, 'Shift')
    .replace(/^Arrow(.*)/, (_, name: string) => name.toLowerCase());

/** What the robot is told after a key was down for a moment, alone or while driving. */
function answer(robot: RobotDefinition, level: AssistLevel, ...actions: Action[]): string {
  const driver = new ArmDriver(robot, level);
  const state = scene().robot('blue', 60, 100, { heading: 45 }).state().robots[0]!;
  const held = new Set(actions);
  const first = driver.update({ held, pressed: held }, state, 0.1);
  return JSON.stringify([first, driver.update({ held, pressed: new Set() }, state, 0.1)]);
}

function works(robot: RobotDefinition, level: AssistLevel, action: Action): boolean {
  const alone = answer(robot, level, action) !== answer(robot, level);
  return alone || answer(robot, level, action, 'back') !== answer(robot, level, 'back');
}

describe.each(CASES)('$id on level $level', ({ robot, level }) => {
  const { drive, grip, arm, match } = keyHelp(robot, level);

  test('the key help names every key that does something, and no other', () => {
    const shown = new Set<string>([
      ...LETTERS,
      ...ARROWS,
      ...[drive, grip, ...arm].flatMap((group) => group.lines.flatMap((line) => line.keys)),
    ]);
    const useful = Object.entries(KEYS).filter(([, action]) => works(robot, level, action));
    expect([...shown].sort()).toEqual([...new Set(useful.map(([code]) => labelOf(code)))].sort());
  });

  test('says it in the words of the robot', () => {
    const texts = [grip, ...arm].flatMap((group) => group.lines.map((line) => line.text));
    const own = level === 'hard' ? robot.keys.hand : Object.values(robot.keys.ready);
    for (const key of [robot.keys.grip, ...own]) if (key) expect(texts).toContain(key.text);
  });

  test('the keys of the page do not drive the robot', () => {
    const page = match.lines.flatMap((line) => line.keys);
    expect(page.sort()).toEqual(['C', 'Esc', 'H', 'L', 'T']);
    for (const code of Object.keys(KEYS)) expect(page).not.toContain(labelOf(code));
  });
});

test('a recipe names the key that asks for each position', () => {
  expect(pressKey('pickup-block')).toBe('1');
  expect(pressKey('place-cone')).toBe('6');
  expect(pressKey('grip')).toBe('Space');
});
