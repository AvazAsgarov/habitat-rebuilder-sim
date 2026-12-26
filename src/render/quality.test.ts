import { describe, expect, it } from 'vitest';
import { LEVELS, pixelRatio, QualityGovernor } from './quality';

const HOUR = 3600_000;

/** Feeds pictures of a given length and returns how often the level changed. */
function run(governor: QualityGovernor, ms: number, total: number): number {
  let changes = 0;
  for (let time = 0; time < total; time += ms) if (governor.update(ms)) changes += 1;
  return changes;
}

describe('quality', () => {
  it('starts balanced on automatic and stays there while pictures are quick', () => {
    const governor = new QualityGovernor('auto');
    expect(governor.level).toBe('balanced');
    expect(run(governor, 1000 / 60, HOUR / 60)).toBe(0);
    expect(governor.level).toBe('balanced');
  });

  it('steps down after about a second of slow pictures, once, and never flips back', () => {
    const governor = new QualityGovernor('auto');
    run(governor, 1000 / 60, 5000);
    let time = 0;
    while (!governor.update(33)) time += 33;
    expect(time).toBeGreaterThan(500);
    expect(time).toBeLessThan(2100);
    expect(governor.level).toBe('fast');
    expect(run(governor, 1000 / 144, 60_000) + run(governor, 40, 60_000)).toBe(0);
    expect(governor.level).toBe('fast');
  });

  it('empties the hall before it makes the picture coarser', () => {
    const governor = new QualityGovernor('auto');
    expect(governor.hall).toBe(LEVELS.balanced.hall);
    const untilChange = (ms: number): number => {
      let time = 0;
      while (!governor.update(ms, governor.hall > 0)) time += ms;
      return time;
    };
    // Every second picture comes too late.
    expect(untilChange(25)).toBeLessThan(3000);
    expect([governor.level, governor.hall]).toEqual(['balanced', 0]);
    expect(run(governor, 1000 / 60, 60_000)).toBe(0);
    expect(untilChange(25)).toBeLessThan(3000);
    expect([governor.level, governor.hall]).toEqual(['fast', 0]);
  });

  it('does not wait for the hall when that cannot help', () => {
    const slow = new QualityGovernor('auto');
    while (!slow.update(40, true));
    expect(slow.level).toBe('fast');
    const practice = new QualityGovernor('auto');
    while (!practice.update(25, false));
    expect(practice.level).toBe('fast');
  });

  it('steps down on a computer that needs very long for every picture', () => {
    const governor = new QualityGovernor('auto');
    expect(run(governor, 400, 5000)).toBe(1);
    expect(governor.level).toBe('fast');
  });

  it('empties the hall at once with the first step of a computer that needs very long', () => {
    const governor = new QualityGovernor('auto');
    while (!governor.update(400, true));
    expect([governor.level, governor.hall]).toEqual(['fast', 0]);
  });

  it('is not misled by single hiccups, by loading or by a hidden tab', () => {
    const governor = new QualityGovernor('auto');
    expect(run(governor, 60, 1400)).toBe(0);
    for (let i = 0; i < 2000; i++) {
      expect(governor.update(i % 20 === 0 ? 90 : 1000 / 60)).toBe(false);
      if (i % 500 === 0) expect(governor.update(20_000)).toBe(false);
    }
    governor.settle();
    expect(run(governor, 60, 1400)).toBe(0);
  });

  it('leaves a level that the player has chosen alone', () => {
    const governor = new QualityGovernor('high');
    expect(run(governor, 80, 30_000)).toBe(0);
    expect(governor.level).toBe('high');
    governor.set('fast');
    expect(governor.level).toBe('fast');
    governor.set('auto');
    expect(governor.level).toBe('balanced');
  });

  it('draws no more pixels than the level allows, on any screen', () => {
    for (const level of ['high', 'balanced', 'fast'] as const) {
      for (const [width, height, device] of [
        [1920, 1080, 1],
        [1536, 864, 1.25],
        [3840, 2160, 2],
        [390, 844, 3],
        [1, 1, 1],
      ] as const) {
        const ratio = pixelRatio(level, width, height, device);
        expect(ratio).toBeGreaterThan(0);
        expect(ratio ** 2 * width * height).toBeLessThanOrEqual(LEVELS[level].pixels * 1.001);
      }
    }
    expect(pixelRatio('balanced', 1920, 1080, 1)).toBe(1);
  });
});
