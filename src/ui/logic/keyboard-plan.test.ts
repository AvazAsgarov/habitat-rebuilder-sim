import { describe, expect, test } from 'vitest';
import { crewKeys, KEY_SETS, SIDES, type KeyMap, type KeySet, type Side } from '../../control';
import type { Action } from '../../control/types';
import { KEYBOARD } from './keyboard-plan';

const placeOf = (code: string) => KEYBOARD.find((key) => key.code === code)!;
/** Two keys that one finger can hit by mistake for each other: their edges meet. */
function touch(one: string, other: string): boolean {
  const [a, b] = [placeOf(one), placeOf(other)];
  const shared = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const rows = Math.abs(a.y - b.y);
  return rows === 0 ? Math.abs(shared) < 0.01 : rows === 1 && shared > 0.01;
}
/** Keys that a finger holds, or rests on, while the robot moves. The arm and the hand: on Hard. */
const HELD: readonly Action[] = [
  ...(['forward', 'back', 'left', 'right', 'slow', 'grip'] as const),
  ...(['arm-up', 'arm-down', 'tool-up', 'tool-down'] as const),
];
const besides = (codes: readonly string[], key: string): string[] =>
  codes.filter((code) => touch(code, key));
/** Every way to share these keys: two friends, and a crew with either of them at the wheels. */
const seatings = (set: KeySet): readonly Readonly<Record<Side, KeyMap>>[] => [
  set.keys,
  ...SIDES.map((driver) => crewKeys(set, driver)),
];
/** All keys that anybody holds, whoever plays. */
const heldBy = (set: KeySet, side: Side): string[] => [
  ...new Set(
    seatings(set).flatMap((keys) =>
      Object.entries(keys[side]).flatMap(([code, does]) => (HELD.includes(does) ? [code] : [])),
    ),
  ),
];

test('knows which keys lie beside each other', () => {
  const touching = (of: string): string[] =>
    KEYBOARD.map(({ code }) => code).filter((code) => code !== of && touch(code, of));
  expect(touching('KeyN')).toEqual(['KeyH', 'KeyJ', 'KeyB', 'KeyM', 'Space']);
  expect(touching('Backspace')).toEqual(['Equal', 'BracketRight', 'Backslash']);
  expect(touching('ArrowRight')).toEqual(['ArrowDown']);
});

test('the drawing has a place for every key of two people', () => {
  for (const { keys, page, both } of KEY_SETS) {
    const all = SIDES.flatMap((side) => [...Object.keys(keys[side]), ...Object.values(page[side])]);
    for (const code of all) expect(placeOf(code), code).toBeDefined();
    // Escape stands alone in a row of its own, which the drawing leaves out.
    const { pause, ...others } = both;
    for (const code of Object.values(others)) expect(placeOf(code), code).toBeDefined();
    expect(placeOf(pause)).toBeUndefined();
  }
});

describe.each(KEY_SETS)('with the $id', (set) => {
  const { page, both } = set;
  const { left, right } = page;
  const held = SIDES.flatMap((side) => heldBy(set, side));

  test('on the right no held key lies beside the rescue, whoever holds it', () => {
    // The space key is long. A thumb would have to lie on both of them for half a second.
    expect(besides(held, right.rescue)).toEqual(['Space']);
    expect(touch(right.camera, right.rescue)).toBe(false);
  });

  test('on the left it is the key of one player alone, and only on Hard two held keys touch it', () => {
    expect(besides(held, left.rescue).sort()).toEqual(['KeyF', 'KeyR']);
    const byHand = ['tool-up', 'tool-down'];
    expect([set.keys.left.KeyR, set.keys.left.KeyF]).toEqual(byHand);
    expect(touch(left.camera, left.rescue)).toBe(false);
  });

  test('no key that the right player holds lies beside their camera', () => {
    expect(besides(heldBy(set, 'right'), right.camera)).toEqual([]);
  });

  test('keys of both that touch a rescue are only tapped, and a tap costs nothing', () => {
    const touching = Object.values(both).filter((code) => code !== both.pause);
    const found = SIDES.map((side) => besides(touching, page[side].rescue));
    // Whoever makes one of them a key that is held has to find another place for it.
    expect(found).toEqual(
      set.id === 'arrows'
        ? [['KeyY'], []]
        : [
            ['KeyG', 'KeyY'],
            ['KeyH', 'KeyV', 'KeyG'],
          ],
    );
  });

  test('no held key lies beside the one for the sound', () => {
    expect(besides(held, both.sound)).toEqual([]);
  });
});

test('for a crew the way back lies beside the cone, so it must not work while they drive', () => {
  // When this changes, the key may work in a match of two again. See rewindByKey in src/app/game.ts.
  for (const set of KEY_SETS) {
    const operator = crewKeys(set, 'left').right;
    const cone = Object.keys(operator).find((code) => operator[code] === 'pose:place-cone')!;
    expect(touch(cone, set.both.back)).toBe(true);
  }
});
