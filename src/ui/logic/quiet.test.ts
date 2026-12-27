import { expect, test } from 'vitest';
import { ASKED_MS, LONGEST_MS, Quiet, QUIET_MS, type Key } from './quiet';

const SPACE = { key: ' ', code: 'Space' };
const ENTER = { key: 'Enter', code: 'Enter' };
const OTHER_ENTER = { key: 'Enter', code: 'NumpadEnter' };
const CLAWS = [SPACE, ENTER, OTHER_ENTER];
const DRIVE = { key: 'w', code: 'KeyW' };
const ARROW = { key: 'ArrowDown', code: 'ArrowDown' };

type Name = Pick<Key, 'key' | 'code'>;
const down = (name: Name, at: number, repeat = false): Key => ({ ...name, repeat, at });
const up = (name: Name, at: number): Key => ({ ...name, repeat: false, at });

/** The match ends at 0. The page is there at once, but it is seen only when it is drawn. */
function page(needed = QUIET_MS, drawnAt = 0): Quiet {
  const quiet = new Quiet();
  quiet.wait(needed);
  if (drawnAt < Infinity) quiet.begin(drawnAt);
  return quiet;
}

/** Whether a finger that goes down and up again presses a button, as a browser does it. */
function presses(quiet: Quiet, name: Name, at: number, lasts = 80): boolean {
  const isDown = quiet.press(down(name, at));
  const isUp = quiet.release(up(name, at + lasts));
  return name === SPACE ? isDown && isUp : isDown;
}

test('no claw key presses a button in the first second, at whichever moment it comes', () => {
  expect(QUIET_MS).toBeGreaterThanOrEqual(1000);
  for (const drawnAt of [0, 40, 900]) {
    for (const name of CLAWS) {
      for (let at = 0; at < drawnAt + QUIET_MS; at += 10) {
        expect(presses(page(QUIET_MS, drawnAt), name, at), `${name.code} at ${at}`).toBe(false);
      }
    }
  }
});

test('afterwards the first press counts', () => {
  for (const name of CLAWS) expect(presses(page(), name, QUIET_MS)).toBe(true);
});

test('a page that nobody can see yet takes no press, however long that lasts', () => {
  for (const name of CLAWS) expect(presses(page(QUIET_MS, Infinity), name, 60_000)).toBe(false);
});

test('a press counts by the moment of the press and not by when a busy page hears of it', () => {
  const quiet = page(QUIET_MS, 500);
  // It was made before the page was drawn, and arrives when the page has long been listening.
  expect(presses(quiet, ENTER, 300)).toBe(false);
  expect(presses(quiet, ENTER, 1500)).toBe(true);
});

test('a key that is down from the match presses nothing, neither held nor let go', () => {
  for (const name of CLAWS) {
    const quiet = page();
    for (let at = 0; at < 9000; at += 30) expect(quiet.press(down(name, at, true))).toBe(false);
    expect(quiet.release(up(name, 9000))).toBe(false);
    expect(presses(quiet, name, 9100)).toBe(true);
  }
});

test('a press that begins on the page presses once, even when it is held', () => {
  const quiet = page();
  expect(quiet.press(down(ENTER, 2000))).toBe(true);
  for (let at = 2500; at < 4000; at += 30) expect(quiet.press(down(ENTER, at, true))).toBe(false);
});

test('whoever goes on playing makes the page wait until a second after the last key', () => {
  const quiet = page();
  for (let at = 0; at <= 1800; at += 150) {
    expect(presses(quiet, at % 300 ? ENTER : SPACE, at, 60)).toBe(false);
  }
  expect(quiet.isOpen(1860 + QUIET_MS - 1)).toBe(false);
  expect(quiet.isOpen(1860 + QUIET_MS)).toBe(true);
});

test('one of two lets go of the key for driving, and the claw of the other one still waits', () => {
  const quiet = page();
  expect(quiet.release(up(DRIVE, 800))).toBe(true);
  expect(presses(quiet, ENTER, 1700)).toBe(false);
});

test('nobody waits longer than three seconds, even if somebody never stops', () => {
  const quiet = page();
  let first = Infinity;
  for (let at = 0; at < 5000; at += 100) {
    if (presses(quiet, ENTER, at, 50)) first = Math.min(first, at);
  }
  expect(first).toBe(LONGEST_MS);
});

test('stars that are still being counted are never cut short', () => {
  const quiet = page(4500);
  expect(presses(quiet, ENTER, 4400)).toBe(false);
  expect(quiet.isOpen(4500)).toBe(true);
});

test('the keys of the page itself make nobody wait', () => {
  const quiet = page();
  for (const code of ['Tab', 'Escape', 'Backspace']) {
    expect(quiet.press(down({ key: code, code }, 900))).toBe(true);
    expect(quiet.release(up({ key: code, code }, 950))).toBe(true);
  }
  expect(quiet.isOpen(QUIET_MS)).toBe(true);
});

test('an arrow key that is held from the match does not walk to another button', () => {
  const quiet = page();
  expect(quiet.press(down(ARROW, 500))).toBe(false);
  expect(quiet.press(down(ARROW, 2900, true))).toBe(false);
  quiet.release(up(ARROW, 2950));
  expect(quiet.press(down(ARROW, 4000))).toBe(true);
  expect(quiet.press(down(ARROW, 4500, true))).toBe(true);
});

test('whoever comes back to the window gets the second again', () => {
  const quiet = page();
  quiet.comeBack(20_000);
  expect(presses(quiet, SPACE, 20_400)).toBe(false);
  expect(presses(quiet, SPACE, 21_500)).toBe(true);
});

test('coming back to the window does not make a page listen that nobody has seen', () => {
  const quiet = page(QUIET_MS, Infinity);
  quiet.comeBack(20_000);
  expect(presses(quiet, SPACE, 30_000)).toBe(false);
});

test('whoever walks round the page with the Tab key leaves it and is back, without a new wait', () => {
  const quiet = page();
  const tab = { key: 'Tab', code: 'Tab' };
  expect(quiet.press(down(tab, 5000))).toBe(true);
  quiet.comeBack(5200);
  expect(presses(quiet, ENTER, 5300)).toBe(true);
});

test('a page that was used does not wait again, but the next one does', () => {
  const quiet = page();
  expect(presses(quiet, SPACE, 5000)).toBe(true);
  quiet.comeBack(5200);
  expect(quiet.isOpen(5200)).toBe(true);
  quiet.wait(QUIET_MS);
  quiet.begin(6000);
  quiet.comeBack(8000);
  expect(quiet.isOpen(8500)).toBe(false);
});

/** Somebody left the match with Enter at 0, and that key goes up a moment later. */
function asked(holdsArrows: boolean): Quiet {
  const quiet = new Quiet(holdsArrows);
  quiet.ask(0);
  quiet.release(up(ENTER, 80));
  return quiet;
}

test('a page that somebody asked for ignores only a second press by mistake', () => {
  for (const name of CLAWS) {
    expect(presses(asked(true), name, ASKED_MS - 10)).toBe(false);
    expect(presses(asked(true), name, ASKED_MS)).toBe(true);
    expect(asked(true).press(down(name, 5000, true))).toBe(false);
  }
});

test('on the home screen an arrow key works at once, and so does Enter after it', () => {
  const home = asked(false);
  expect(home.press(down(ARROW, 90))).toBe(true);
  home.release(up(ARROW, 120));
  expect(presses(home, ENTER, 130)).toBe(true);
});

test('in a break that one player asked for, an arrow key may still belong to the robot', () => {
  const quiet = asked(true);
  expect(quiet.press(down(ARROW, 90))).toBe(false);
  expect(quiet.press(down(ARROW, ASKED_MS))).toBe(true);
});

test('whoever walks on with the Tab key in a break of their own is heard at once', () => {
  const quiet = asked(true);
  quiet.press(down({ key: 'Tab', code: 'Tab' }, 100));
  expect(presses(quiet, ENTER, 150)).toBe(true);
});

test('the Tab key of one does not let the claw of the other one through', () => {
  const quiet = page();
  quiet.press(down({ key: 'Tab', code: 'Tab' }, 100));
  expect(presses(quiet, ENTER, 150)).toBe(false);
});

test('a page that nobody has guarded listens at once', () => {
  expect(presses(new Quiet(), ENTER, 0)).toBe(true);
});
