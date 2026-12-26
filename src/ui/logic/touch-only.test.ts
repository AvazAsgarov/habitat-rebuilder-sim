import { expect, it } from 'vitest';
import { isKeyboard, isTouchOnly } from './touch-only';

it.each([
  ['a phone', true, false, 390, true],
  ['a phone with a pen', true, true, 412, true],
  ['a tablet', true, false, 820, true],
  ['a tablet with keyboard and touchpad', true, true, 820, false],
  ['a laptop', false, true, 768, false],
  ['a laptop with a touch screen', false, true, 720, false],
  ['a small window on a laptop', false, true, 400, false],
])('%s', (_, isCoarse, hasFine, shortSide, expected) => {
  expect(isTouchOnly({ isCoarse, hasFine, shortSide })).toBe(expected);
});

it('knows the keys of a keyboard from the buttons of a phone', () => {
  expect(['KeyW', 'Digit1', 'ArrowUp', 'Space', 'Enter'].every(isKeyboard)).toBe(true);
  expect(['AudioVolumeUp', 'Power', 'BrowserBack', 'Unidentified', ''].some(isKeyboard)).toBe(
    false,
  );
});
