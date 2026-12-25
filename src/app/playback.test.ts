import { describe, expect, test } from 'vitest';
import { REPLAY_SPEEDS } from '../control';
import type { Clip } from '../modes/clips';
import { Playback } from './playback';

const WHOLE = { start: 0, end: 183 };
const PICTURE = 1 / 60;

const clip = (time: number, change: Partial<Clip> = {}): Clip => ({
  kind: 'penalty',
  team: 'blue',
  rule: 'P-HIT',
  points: -100,
  count: 1,
  time,
  first: time,
  from: time - 3,
  to: time + 2,
  at: [0, 0, 0],
  pieces: [],
  ...change,
});

/** Watches until the picture stands still. Returns the seconds this took. */
function watch(playback: Playback, limit = 400): number {
  let seconds = 0;
  while (playback.isPlaying && seconds < limit) {
    playback.advance(PICTURE);
    seconds += PICTURE;
  }
  return seconds;
}

describe('a scene', () => {
  test.each(REPLAY_SPEEDS)('stops at its decision after two seconds, at speed %d', (speed) => {
    const playback = new Playback(WHOLE);
    playback.speed = speed;
    playback.show(clip(50));
    expect(watch(playback)).toBeCloseTo(2, 1);
    expect(playback.time).toBe(50);
  });

  test.each(REPLAY_SPEEDS)('of several decisions shows the first one too, at speed %d', (speed) => {
    const playback = new Playback(WHOLE);
    playback.speed = speed;
    playback.show(clip(50.9, { first: 50, from: 47, count: 3 }));
    expect(playback.time).toBeLessThan(50);
    watch(playback);
    expect(playback.time).toBe(50.9);
  });

  test('goes on to its end, and then starts again', () => {
    const playback = new Playback(WHOLE);
    playback.show(clip(50));
    watch(playback);
    playback.toggle();
    watch(playback);
    expect(playback.time).toBe(52);
    playback.toggle();
    expect(playback.time).toBe(48);
    watch(playback);
    expect(playback.time).toBe(50);
  });

  test('can be watched again at any time, slower as well', () => {
    const playback = new Playback(WHOLE);
    playback.show(clip(50));
    watch(playback);
    playback.speed = 0.25;
    playback.again();
    expect(playback.time).toBe(49.5);
    watch(playback);
    expect(playback.time).toBe(50);
  });

  test('a computer that stumbles does not run over the decision', () => {
    const playback = new Playback(WHOLE);
    playback.show(clip(50));
    playback.advance(30);
    expect(playback.time).toBe(50);
    expect(playback.isPlaying).toBe(false);
  });

  test('a short one at the start begins with the recording', () => {
    const playback = new Playback(WHOLE);
    playback.show(clip(0.5, { from: 0 }));
    expect(playback.time).toBe(0);
  });

  test('one that ends with its decision can be watched again', () => {
    const playback = new Playback(WHOLE);
    playback.show(clip(183, { to: 183 }));
    watch(playback);
    playback.toggle();
    expect(playback.time).toBe(181);
    expect(playback.isPlaying).toBe(true);
  });

  test('is left when the player goes somewhere else', () => {
    const playback = new Playback(WHOLE);
    playback.show(clip(50));
    playback.seek(51);
    expect(playback.clip).not.toBeNull();
    playback.seek(90);
    expect(playback.clip).toBeNull();
    playback.toggle();
    watch(playback);
    expect(playback.time).toBe(183);
  });
});

describe('by hand', () => {
  test('it stops and goes on where it was', () => {
    const playback = new Playback(WHOLE);
    playback.seek(20);
    playback.toggle();
    playback.advance(1);
    playback.toggle();
    playback.advance(1);
    expect(playback.time).toBeCloseTo(21);
  });

  test('without a scene, again means the last two seconds', () => {
    const playback = new Playback(WHOLE);
    playback.seek(20);
    playback.again();
    expect(playback.time).toBe(18);
    expect(playback.isPlaying).toBe(true);
    playback.seek(1);
    playback.again();
    expect(playback.time).toBe(0);
  });

  test('at the end it starts again', () => {
    const playback = new Playback({ start: 60, end: 80 });
    expect(playback.time).toBe(80);
    playback.toggle();
    expect(playback.time).toBe(60);
  });

  test('it never leaves the recording', () => {
    const playback = new Playback({ start: 60, end: 80 });
    playback.seek(0);
    expect(playback.time).toBe(60);
    playback.step(-1);
    expect(playback.time).toBe(60);
    playback.seek(500);
    expect(playback.time).toBe(80);
    playback.step(1);
    expect(playback.time).toBe(80);
  });

  test('picture by picture, there and back', () => {
    const playback = new Playback(WHOLE);
    playback.seek(20);
    for (let i = 0; i < 600; i++) playback.step(1);
    expect(playback.time).toBeCloseTo(30);
    for (let i = 0; i < 600; i++) playback.step(-1);
    expect(playback.time).toBeCloseTo(20);
  });

  test('a decision between two pictures is never stepped over', () => {
    const decision = 20 + 1 / 120;
    const playback = new Playback(WHOLE);
    playback.show(clip(decision));
    watch(playback);
    for (const away of [1, -1] as const) {
      playback.step(away);
      expect(playback.time).not.toBeCloseTo(decision, 3);
      playback.step(away === 1 ? -1 : 1);
      expect(playback.time).toBe(decision);
    }
  });

  test('from a decision between two pictures it goes to the nearest one', () => {
    const playback = new Playback(WHOLE);
    playback.seek(20 + 1 / 120);
    playback.step(1);
    expect(playback.time).toBeCloseTo(20 + 1 / 60);
    playback.seek(20 + 1 / 120);
    playback.step(-1);
    expect(playback.time).toBeCloseTo(20);
  });
});
