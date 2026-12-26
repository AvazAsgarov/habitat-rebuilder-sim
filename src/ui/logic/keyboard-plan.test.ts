import { describe, expect, test } from 'vitest';
import { crewKeys, KEY_SETS, SIDES, type KeyMap } from '../../control';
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
/** Everything on which a finger rests while the robot drives. */
const HELD: readonly Action[] = ['forward', 'back', 'left', 'right', 'slow', 'grip'];
const heldIn = (keys: KeyMap): string[] =>
  Object.keys(keys).filter((code) => HELD.includes(keys[code]!));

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

describe.each(KEY_SETS)('with the $id', ({ keys, page }) => {
  test.each(SIDES)('no finger on the %s slips from a held key to the rescue', (side) => {
    const { rescue, camera } = page[side];
    expect(heldIn(keys[side]).filter((held) => touch(held, rescue))).toEqual([]);
    expect(touch(camera, rescue)).toBe(false);
  });

  test('nor on the right to the camera. On the left it is the key of a single player', () => {
    expect(heldIn(keys.right).filter((held) => touch(held, page.right.camera))).toEqual([]);
  });

  test('no key for a robot or a camera lies beside the rescue of the other team', () => {
    const { left, right } = page;
    const besideLeft = [...Object.keys(keys.right), right.camera];
    expect(besideLeft.filter((code) => touch(code, left.rescue))).toEqual([]);
    const besideRight = [...Object.keys(keys.left), left.camera];
    // The space key is long. The left thumb lies on its other end.
    expect(besideRight.filter((code) => touch(code, right.rescue) && code !== 'Space')).toEqual([]);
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
