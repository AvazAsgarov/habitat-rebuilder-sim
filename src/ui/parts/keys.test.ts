import { describe, expect, test } from 'vitest';
import { ArmDriver, KEYS } from '../../control';
import type { Action, AssistLevel } from '../../control/types';
import { getMode } from '../../modes';
import { ROBOTS } from '../../robots';
import type { RobotDefinition } from '../../robots/types';
import { scene } from '../../rules/testing/scene';
import { keysFor } from '../logic/key-names';
import { ARROWS, briefLines, keyHelp, LETTERS } from './keys';

const LEVELS: readonly AssistLevel[] = ['easy', 'medium', 'hard'];
const CASES = ROBOTS.flatMap((robot) => LEVELS.map((level) => ({ robot, level, id: robot.name })));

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
    const useful = Object.values(KEYS).filter((action) => works(robot, level, action));
    expect([...shown].sort()).toEqual([...new Set(useful.flatMap(keysFor))].sort());
  });

  test('says it in the words of the robot', () => {
    const texts = [grip, ...arm].flatMap((group) => group.lines.map((line) => line.text));
    const { grip: own, hand, ready } = robot.keys;
    const moves = level === 'hard' ? hand.map((key) => key!.text) : Object.values(ready);
    expect(texts).toEqual(expect.arrayContaining([own.text, ...moves]));
  });

  test('one line below the match has every key once, and the numbers in groups', () => {
    const lines = briefLines([drive, grip, ...arm, match]);
    const keys = lines.flatMap((line) => line.keys);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining(['Space', 'T', 'H']));
    const numbers = lines.filter((line) => /^\d$/.test(line.keys[0]!));
    expect(numbers.map((line) => line.keys.join(''))).toEqual(
      level === 'hard' ? [] : ['12', '3', '456'],
    );
  });

  test('says before the first press what going back costs, where it is allowed', () => {
    const backIn = (id: string) => {
      const { lines } = keyHelp(robot, level, getMode(id)).match;
      return lines.find((line) => line.keys.includes('Backspace'));
    };
    for (const id of ['free-practice', 'solo-match']) {
      expect(backIn(id)!.brief).toBe('5 s back (practice)');
      expect(backIn(id)!.text).toBe('5 seconds back (practice: no best score)');
    }
    expect(backIn('bot-match')).toBeUndefined();
    expect(backIn('ramp-run')!.brief).toBe('Again');
    // The list stands in the pause menu, where the key does nothing.
    expect(backIn('ramp-run')!.text).toBe('Start the drill again (not during a pause)');
  });

  test('the keys of the page do not drive the robot', () => {
    const page = match.lines.flatMap((line) => line.keys);
    expect(page.sort()).toEqual(['Backspace', 'C', 'Esc', 'H', 'L', 'M', 'Mouse', 'T', 'V']);
    for (const action of Object.values(KEYS)) expect(page).not.toContain(keysFor(action)[0]);
  });
});
