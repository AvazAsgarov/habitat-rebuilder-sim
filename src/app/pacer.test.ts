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
