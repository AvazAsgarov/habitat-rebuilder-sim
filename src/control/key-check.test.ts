import { beforeEach, describe, expect, test } from 'vitest';
import { KEY_SETS, KeyCheck, keySet, SIDES, type KeySet, type Side } from './index';

const [arrows, letters] = [keySet('arrows'), keySet('letters')];

/**
 * How a real laptop is wired: the rows and columns of the first Chromebooks, as the Linux kernel
 * lists them (cros-ec-keyboard.dtsi). Only the keys that matter here.
 */
const ROWS = [
  '-      -      -      KeyB   -            -            KeyN   -         Equal       -      -',
  '-      -      -      KeyG   -            -            KeyH   -         Quote       -      Backspace',
  '-      -      -      KeyT   -            BracketRight KeyY   -         BracketLeft -      -',
  '-      -      -      Digit5 -            -            Digit6 -         Minus       -      Backslash',
  '-      KeyA   KeyD   KeyF   KeyS         KeyK         KeyJ   -         Semicolon   KeyL   Enter',
  '-      KeyZ   KeyC   KeyV   KeyX         Comma        KeyM   ShiftLeft Slash       Period Space',
  '-      Digit1 Digit3 Digit4 Digit2       Digit8       Digit7 -         Digit0      Digit9 ArrowDown ArrowRight',
  '-      KeyQ   KeyE   KeyR   KeyW         KeyI         KeyU   -         KeyP        KeyO   ArrowUp   ArrowLeft',
].map((row) => row.split(/ +/));

/**
 * Three keys in the corners of a rectangle look like a fourth one in the last corner. Such a
 * keyboard does not report the key that would cause it, until some of the others go up.
 */
function wiring() {
  const reported = new Set<string>();
  const usedIn = (row: readonly string[], codes: ReadonlySet<string>): number[] =>
    row.flatMap((code, column) => (codes.has(code) ? [column] : []));
  const isClear = (codes: ReadonlySet<string>): boolean =>
    ROWS.every((one) =>
      ROWS.every((other) => {
        const [mine, theirs] = [usedIn(one, codes), usedIn(other, codes)];
        if (one === other || !mine.some((column) => theirs.includes(column))) return true;
        return theirs.every((column) => {
          const code = one[column] ?? '-';
          return code === '-' || codes.has(code);
        });
      }),
    );
  return {
    press(code: string): boolean {
      if (!isClear(new Set([...reported, code]))) return false;
      reported.add(code);
      return true;
    },
  };
}

let check: KeyCheck;
beforeEach(() => {
  check = new KeyCheck(arrows);
});
const wanted = (): string[] => SIDES.flatMap((side) => check.state.hold[side]);
/** Both hold what this step asks for, on a keyboard that loses these keys. */
const holdAll = (isLost: (code: string) => boolean = () => false): void => {
  const codes = wanted();
  for (const code of codes) if (!isLost(code)) check.press(code);
  for (const code of codes) check.release(code);
};

test('asks both for a slow curve and the claw, and goes on when all of it arrives at once', () => {
  expect(check.state).toMatchObject({ step: 0, steps: 3, down: [], lost: [], isDone: false });
  expect(check.state.hold).toEqual({
    left: ['KeyW', 'KeyA', 'ShiftLeft', 'Space'],
    right: ['ArrowUp', 'ArrowLeft', 'Slash', 'Enter'],
  });
  const [last, ...others] = wanted();
  for (const code of others) check.press(code);
  expect(check.state).toMatchObject({ step: 0, down: others });
  check.press(last!);
  expect(check.state.step).toBe(1);
  check.letGo();
  holdAll();
  holdAll();
  expect(check.state).toMatchObject({ step: 3, isDone: true, hold: { left: [], right: [] } });
  expect(check.best).toBe(arrows);
});

test('one key after the other is not enough', () => {
  for (const code of wanted()) {
    check.press(code);
    check.release(code);
  }
  expect(check.state.step).toBe(0);
});

test('says which keys got lost, also when both have let go to say so', () => {
  holdAll((code) => code === 'Enter' || code === 'ArrowLeft');
  expect(check.state.lost).toEqual([]);
  expect(check.giveUp()).toBe(letters);
  expect(check.state.lost).toEqual(['ArrowLeft', 'Enter']);
  check.take(letters);
  expect(check.state).toMatchObject({ step: 0, lost: [] });
});

test('without a set that is any better it names the one that lost the least', () => {
  holdAll((code) => code === 'Enter');
  check.take(check.giveUp()!);
  holdAll((code) => code === 'KeyP' || code === 'KeyA');
  expect(check.giveUp()).toBeNull();
  expect(check.best).toBe(arrows);
});

test('offers no set that asks for the very keys that got lost', () => {
  check = new KeyCheck(arrows, 'left');
  holdAll();
  holdAll();
  // The driver on the left and the digits of the right hand are the same in every set.
  expect(check.state.hold).toEqual({ left: ['KeyS'], right: ['Digit9'] });
  holdAll((code) => code === 'Digit9');
  expect(check.giveUp()).toBeNull();
});

test.each(SIDES)('asks a crew with the driver on the %s only for their own keys', (driver) => {
  check = new KeyCheck(arrows, driver);
  const { left, right } = check.state.hold;
  expect(driver === 'left' ? left : right).toEqual(
    driver === 'left' ? ['KeyW', 'KeyA', 'ShiftLeft'] : ['ArrowUp', 'ArrowLeft', 'Slash'],
  );
  expect(driver === 'left' ? right : left).toEqual(
    driver === 'left' ? ['ArrowDown', 'Enter'] : ['KeyS', 'Space'],
  );
});

test('on Hard, where no ready position works, the arm goes up by hand', () => {
  for (const set of KEY_SETS) {
    check = new KeyCheck(set, undefined, ['right']);
    holdAll();
    holdAll();
    const { left, right } = check.state.hold;
    expect(left.map((code) => set.keys.left[code])).toEqual(['back', 'pose:carry']);
    expect(right.map((code) => set.keys.right[code])).toEqual(['back', 'arm-up']);
  }
});

/** The usual keyboard on USB reports six keys at once, and Shift besides. */
describe('on a keyboard that reports six keys at once', () => {
  const works = (set: KeySet, crewDriver?: Side): boolean => {
    check = new KeyCheck(set, crewDriver);
    for (let step = 0; step < check.state.steps; step++) {
      let reported = 0;
      const codes = wanted();
      const isLost = (code: string) => !code.startsWith('Shift') && ++reported > 6;
      holdAll(isLost);
      if (codes.length > 0 && check.state.step === step) return false;
    }
    return check.state.isDone;
  };

  test('two friends lose a key with both sets, and then no other set is worth a try', () => {
    expect(works(arrows)).toBe(false);
    expect(check.giveUp()).toBe(letters);
    check.take(letters);
    holdAll((code) => code === 'KeyP');
    expect(check.giveUp()).toBeNull();
    expect(works(letters)).toBe(false);
  });

  test.each(SIDES)('a crew with the driver on the %s loses none, as the page then says', (side) => {
    for (const set of KEY_SETS) expect(works(set, side)).toBe(true);
  });
});

describe('on the wiring of a real laptop', () => {
  /** True when both can hold what every step asks for. */
  const works = (set: (typeof KEY_SETS)[number]): boolean => {
    check = new KeyCheck(set);
    for (let step = 0; step < check.state.steps; step++) {
      const keyboard = wiring();
      const codes = wanted();
      for (const code of codes) if (keyboard.press(code)) check.press(code);
      if (check.state.step === step) return false;
      for (const code of codes) check.release(code);
    }
    return check.state.isDone;
  };

  test('the arrows lose a key, the check finds it, and the letters do not', () => {
    expect(works(arrows)).toBe(false);
    expect(check.giveUp()).toBe(letters);
    expect(check.state.lost).not.toEqual([]);
    expect(works(letters)).toBe(true);
  });
});
