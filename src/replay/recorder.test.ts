import { expect, test } from 'vitest';
import { IDENTITY } from '../shared/math';
import { FakeWorld } from '../rules/testing/fake-world';
import { scene } from '../rules/testing/scene';
import type { RuleEvent } from '../rules/types';
import { START_POSES } from '../spec/field';
import { Recorder } from './index';

const PENALTY: RuleEvent = {
  rule: 'P-CROSS',
  team: 'blue',
  points: -50,
  time: 1,
  pieces: [],
  at: [0, 0, 0],
};

function recording(keepSeconds?: number) {
  const world = new FakeWorld(
    {
      pieces: [
        { kind: 'block', position: [0, 0, 0], rotation: IDENTITY },
        { kind: 'cone', position: [1, 0, 0], rotation: IDENTITY },
      ],
      robots: [{ team: 'blue', robotId: 'class-bot-plus', pose: START_POSES.blue }],
    },
    () => scene(),
  );
  const recorder = new Recorder(world, keepSeconds);
  recorder.record(world.observe(), []);
  const run = (seconds: number, events: readonly RuleEvent[] = []): void => {
    for (let i = 0; i < seconds * world.rate; i++) {
      world.step({});
      recorder.record(world.observe(), i === 0 ? events : []);
    }
  };
  return { world, recorder, run };
}

test('keeps 60 positions per second', () => {
  const { recorder, run } = recording();
  run(12);
  expect([recorder.start, recorder.end]).toEqual([0, 12]);
  // The fake world writes the tick into every number.
  expect(recorder.frameAt(0)!.pieces).toEqual(new Float32Array(14).fill(0));
  expect(recorder.frameAt(1)!.pieces[0]).toBe(120);
  expect(recorder.frameAt(1 + 1 / 60)!.pieces[0]).toBe(122);
  expect(recorder.frameAt(7.5)!.robots).toEqual([new Float32Array(63).fill(900)]);
  expect(recorder.frameAt(99)!.pieces[13]).toBe(1440);
  expect(recorder.frameAt(-1)!.pieces[0]).toBe(0);
});

test('keeps a complete state every 5 seconds', () => {
  const { world, recorder, run } = recording();
  run(12);
  expect(world.saved.map((saved) => saved.tick)).toEqual([0, 600, 1200]);
  expect(recorder.savedBefore(9.9)!.tick).toBe(600);
  expect(recorder.savedBefore(10)!.tick).toBe(1200);
  expect(recorder.savedBefore(3)!.tick).toBe(0);
});

test('keeps every event', () => {
  const { recorder, run } = recording();
  run(1, [PENALTY]);
  run(1, [PENALTY]);
  expect(recorder.events).toEqual([PENALTY, PENALTY]);
});

test('a very long session drops its oldest minutes and frees their states', () => {
  const { world, recorder, run } = recording(20);
  run(60);
  expect(recorder.end).toBe(60);
  expect(recorder.start).toBeGreaterThanOrEqual(35);
  expect(recorder.start).toBeLessThanOrEqual(40);
  expect(recorder.frameAt(10)!.pieces[0]).toBe(recorder.start * 120);
  expect(world.saved.filter((saved) => !saved.released).length).toBeLessThanOrEqual(5);
});

test('dispose frees every state', () => {
  const { world, recorder, run } = recording();
  run(12);
  recorder.dispose();
  expect(world.saved.every((saved) => saved.released)).toBe(true);
  expect(recorder.frameAt(1)).toBeNull();
  expect(recorder.savedBefore(1)).toBeNull();
});
