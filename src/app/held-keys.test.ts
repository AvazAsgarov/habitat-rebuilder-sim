import { expect, test } from 'vitest';
import { HeldKeys } from './held-keys';

const keys = () => new HeldKeys({ KeyW: 'forward', ArrowUp: 'forward', Space: 'grip' });

test('letting go of one of two keys for the same action keeps it held', () => {
  const held = keys();
  held.press('KeyW');
  held.press('ArrowUp');
  held.release('KeyW');
  expect(held.held()).toEqual(['forward']);
  held.release('ArrowUp');
  expect(held.held()).toEqual([]);
});

test('a held key that repeats counts as one press', () => {
  const held = keys();
  held.press('Space');
  held.press('Space');
  expect(held.takePressed()).toEqual(['grip']);
  held.press('Space');
  expect(held.takePressed()).toEqual([]);
});

test('a quick tap between two pictures is not lost', () => {
  const held = keys();
  held.press('Space');
  held.release('Space');
  expect(held.held()).toEqual([]);
  expect(held.takePressed()).toEqual(['grip']);
});

test('losing the window lets go of everything', () => {
  const held = keys();
  held.press('KeyW');
  held.clear();
  expect(held.held()).toEqual([]);
  expect(held.takePressed()).toEqual([]);
});

test('a key still held after a pause drives on, but counts as no new press', () => {
  const held = keys();
  held.press('Space');
  held.press('KeyW');
  held.clear();
  held.press('Space', true);
  held.press('KeyW', true);
  expect(held.held()).toEqual(['grip', 'forward']);
  expect(held.takePressed()).toEqual([]);
});

test('other keys are left to the page', () => {
  expect(keys().press('Tab')).toBe(false);
});
