/** The finished sounds, looked at as numbers: how loud, how long, how bright. */
import { expect, test } from 'vitest';
import { KIT_DB, makeCrowd, makeSounds, type Made } from '.';
import { loudnessOf, peakOf, type Wave } from './dsp';
import { KNOCK_NAMES } from './knocks';
import { SIGNALS } from './signals';

const RATE = 48000;
const kit = [...makeSounds(RATE)];
const signals = kit.filter((made) => made.kind === 'signal');
const knocks = kit.filter((made) => made.kind === 'knock');
const all = [...signals, ...knocks];
const named = all.map((made) => ({ name: made.name, made }));
const waveOf = (name: string): Wave => all.find((made) => made.name === name)!.waves[0]!;

/** Seconds until a sound has lost 20 dB for good. */
function lasts(wave: Wave): number {
  const limit = peakOf(wave) / 10;
  let last = wave.length - 1;
  while (Math.abs(wave[last]!) <= limit) last--;
  return last / RATE;
}

/** Hz about which half of the changes lie: a dull sound has a low number. */
function brightness(wave: Wave): number {
  let [power, slope] = [0, 0];
  for (let i = 1; i < wave.length; i++) {
    power += wave[i]! ** 2;
    slope += (wave[i]! - wave[i - 1]!) ** 2;
  }
  return (Math.sqrt(slope / power) * RATE) / (2 * Math.PI);
}

test('the kit is whole, and the motors come first', () => {
  expect(kit.slice(0, 3).map(({ kind }) => kind)).toEqual(['hiss', 'wander', 'body']);
  expect(signals.map(({ name }) => name).sort()).toEqual(Object.keys(SIGNALS).sort());
  expect(knocks.map(({ name }) => name).sort()).toEqual([...KNOCK_NAMES].sort());
});

test.each(named)('$name begins and ends without a click', ({ made }) => {
  for (const wave of made.waves) {
    expect(wave.every(Number.isFinite)).toBe(true);
    expect(Math.abs(wave[0]!)).toBeLessThan(0.02 * peakOf(wave));
    expect(Math.abs(wave.at(-1)!)).toBeLessThan(0.01 * peakOf(wave));
  }
});

test.each(named)('$name has the loudness that all have, and room above it', ({ made }) => {
  expect(Math.max(...made.waves.map((wave) => loudnessOf(wave, RATE)))).toBeCloseTo(KIT_DB, 0);
  for (const wave of made.waves) expect(peakOf(wave)).toBeLessThan(1.5);
});

test('two makings are the same to the last number', () => {
  const again: Made[] = [...makeSounds(RATE)];
  expect(again.map(({ waves }) => waves.map(peakOf))).toEqual(
    kit.map(({ waves }) => waves.map(peakOf)),
  );
});

test.each([8000, 44100, 96000])('a loudspeaker with %i numbers a second gets the same', (rate) => {
  for (const { kind, waves } of makeSounds(rate)) {
    for (const wave of waves) expect(wave.every(Number.isFinite)).toBe(true);
    if (kind !== 'signal' && kind !== 'knock') continue;
    for (const wave of waves) expect(peakOf(wave)).toBeLessThan(1.6);
  }
});

test('no two takes of a blow are the same', () => {
  for (const { waves } of knocks) {
    const sums = waves.map((wave) => wave.reduce((sum, value) => sum + Math.abs(value), 0));
    expect(new Set(sums).size).toBe(waves.length);
  }
});

test('foam is dull and short, plastic is hard, and a crash rattles on', () => {
  expect(lasts(waveOf('foam-mat'))).toBeLessThan(0.05);
  expect(lasts(waveOf('foam-foam'))).toBeLessThan(0.05);
  expect(brightness(waveOf('foam-box'))).toBeLessThan(brightness(waveOf('clack')));
  expect(lasts(waveOf('crash'))).toBeGreaterThan(lasts(waveOf('foam-foam')));
  expect(brightness(waveOf('bump'))).toBeLessThan(brightness(waveOf('snap')));
});

test('what comes often is short', () => {
  for (const name of ['tick', 'count', 'block-1', 'block-2', 'whistle']) {
    expect(lasts(waveOf(name))).toBeLessThan(0.45);
  }
  for (const { waves } of signals) expect(waves[0]!.length / RATE).toBeLessThan(2.5);
});

test('spectators sit on both sides and never stop for a breath together', () => {
  const { waves, rate } = makeCrowd();
  expect(waves).toHaveLength(2);
  const [left, right] = waves as [Wave, Wave];
  const quarter = rate / 4;
  const parts = Array.from({ length: Math.floor(left.length / quarter) }, (_, i) => {
    const part = left.subarray(i * quarter, (i + 1) * quarter);
    return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / quarter);
  });
  expect(Math.min(...parts)).toBeGreaterThan(Math.max(...parts) / 4);
  // The end of the loop goes over into its beginning.
  expect(Math.abs(left[0]! - left.at(-1)!)).toBeLessThan(0.3 * peakOf(left));
  const same = left.reduce((sum, value, i) => sum + value * right[i]!, 0);
  const own = left.reduce((sum, value) => sum + value * value, 0);
  expect(same / own).toBeLessThan(0.8);
});
