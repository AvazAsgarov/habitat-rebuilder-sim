import { beforeEach, expect, test } from 'vitest';
import { Thrift } from './thrift';

let clock = 0;
let thrift: Thrift;
beforeEach(() => {
  clock = 0;
  thrift = new Thrift();
});

/** Pictures that are drawn in one second, on a screen that shows so many. */
function drawn(screen = 60): number {
  let pictures = 0;
  for (let i = 0; i < screen; i++, clock += 1000 / screen) if (!thrift.skips(clock)) pictures += 1;
  return pictures;
}

/** News ten times a second, for so many seconds. */
function hear(isLate: boolean, seconds: number): void {
  for (const end = clock + seconds * 1000; clock < end; clock += 100) thrift.hear(isLate, clock);
}

test('draws every picture as long as the match keeps up, or is late only for a moment', () => {
  expect(drawn()).toBe(60);
  hear(true, 3.5);
  hear(false, 0.1);
  hear(true, 3.5);
  expect(drawn()).toBe(60);
});

test('draws half of them once the match has been late for a while', () => {
  hear(true, 5);
  expect(drawn()).toBe(30);
  // A quick screen shows no more than 40 a second, and a slow one loses none.
  expect(drawn(144)).toBeLessThanOrEqual(40);
  expect(drawn(30)).toBe(30);
});

test('a computer that was only busy gets all of them back', () => {
  hear(true, 5);
  hear(false, 14);
  expect(drawn()).toBe(30);
  hear(false, 2);
  expect(drawn()).toBe(60);
  hear(false, 60);
  expect(drawn()).toBe(60);
});

test('a pause says nothing about the computer, however long it is', () => {
  hear(true, 3);
  clock += 60_000;
  hear(true, 0.5);
  expect(drawn()).toBe(60);
  hear(true, 2);
  hear(false, 10);
  clock += 60_000;
  hear(false, 3);
  expect(drawn()).toBe(30);
  hear(false, 4);
  expect(drawn()).toBe(60);
});

test('a weak computer tries all of them more and more rarely', () => {
  // It is late whenever nothing is left out.
  let changes = 0;
  for (let second = 0; second < 180; second++) {
    const before = thrift.isOn;
    hear(!thrift.isOn, 1);
    if (thrift.isOn !== before) changes += 1;
  }
  // On after 4 seconds, and in three minutes three tries that end again.
  expect(changes).toBe(7);
});
