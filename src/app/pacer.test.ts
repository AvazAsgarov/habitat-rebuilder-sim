import { expect, test } from 'vitest';
import { Pacer } from './pacer';

test('runs in real time whatever the picture rate', () => {
  for (const fps of [30, 60, 75, 144]) {
    const pacer = new Pacer(120);
    let steps = 0;
    for (let frame = 0; frame <= fps * 10; frame++) steps += pacer.due((frame * 1000) / fps);
    expect(Math.abs(steps - 1200), `${fps} fps`).toBeLessThanOrEqual(1);
  }
});

test('gives an even number of steps at 60 pictures per second', () => {
  const pacer = new Pacer(120);
  pacer.due(0);
  for (let frame = 1; frame < 600; frame++) expect(pacer.due((frame * 1000) / 60)).toBe(2);
});

test('runs late instead of jumping after a long gap', () => {
  const pacer = new Pacer(120);
  pacer.due(0);
  expect(pacer.due(5000)).toBe(12);
  expect(pacer.due(5000)).toBe(0);
});

/**
 * Plays for some seconds on a computer that needs `stepMs` for one step. The page sends an input for
 * every picture, or at once while the pacer is behind, but only when the last one is answered.
 */
function playOn(stepMs: number, seconds = 20) {
  const PICTURE = 1000 / 60;
  const pacer = new Pacer(120);
  let [now, steps, updates, longest, slowFor] = [0, 0, 0, 0, 0];
  while (now < seconds * 1000) {
    const due = pacer.due(now);
    const work = due * stepMs + 0.3;
    pacer.took(due, due * stepMs);
    steps += due;
    updates += 1;
    const next = pacer.isBehind ? now + work : Math.ceil((now + work) / PICTURE) * PICTURE;
    if (updates > 30) longest = Math.max(longest, next - now);
    if (pacer.isSlow) slowFor += next - now;
    now = next;
  }
  const speed = steps / 120 / seconds;
  return { speed, longest, updates: updates / seconds, slow: slowFor / 1000 / seconds };
}

test.each([4, 7, 8, 8.5, 9, 10, 12, 16, 25])(
  'with %d ms for a step the match is as fast as it can be, and the keys stay quick',
  (stepMs) => {
    const { speed, longest, updates, slow } = playOn(stepMs);
    const possible = Math.min(1, 1000 / 120 / stepMs);
    expect(speed).toBeGreaterThan(possible * 0.95);
    expect(longest).toBeLessThan(51);
    expect(updates).toBeGreaterThan(24);
    if (possible === 1) expect(slow).toBe(0);
    if (possible < 0.9) expect(slow).toBeGreaterThan(0.85);
  },
);

test('a computer around the limit is not called slow and quick in turn', () => {
  const pacer = new Pacer(120);
  let now = 0;
  const seen: boolean[] = [];
  // Every input comes after a gap of which the pacer catches up only a tenth of a second.
  const play = (gapMs: number, times: number): void => {
    for (let i = 0; i < times; i++) pacer.took(pacer.due((now += gapMs)), 1);
    seen.push(pacer.isSlow);
  };
  play(100, 50);
  play(120, 50);
  for (let i = 0; i < 4; i++) play(106, 50);
  play(100, 50);
  expect(seen).toEqual([false, true, true, true, true, true, false]);
});

test('one hiccup does not make a computer slow, and is caught up in small portions', () => {
  const pacer = new Pacer(120);
  let steps = 0;
  let most = 0;
  for (let picture = 0; picture < 600; picture++) {
    // The page was busy with something else for a tenth of a second.
    const late = picture > 300 ? 100 : 0;
    const due = pacer.due((picture * 1000) / 60 + late);
    pacer.took(due, due * 6);
    steps += due;
    most = Math.max(most, due);
    expect(pacer.isSlow).toBe(false);
  }
  expect(most).toBeLessThanOrEqual(5);
  expect(steps).toBeGreaterThan(1200);
});

test('time spent paused does not count', () => {
  const pacer = new Pacer(120);
  pacer.due(0);
  pacer.reset();
  expect(pacer.due(60_000)).toBe(0);
  expect(pacer.due(60_050)).toBe(6);
});

test('a clock that goes backwards does no harm', () => {
  const pacer = new Pacer(120);
  pacer.due(1000);
  expect(pacer.due(900)).toBe(0);
  expect(pacer.due(950)).toBe(6);
});
