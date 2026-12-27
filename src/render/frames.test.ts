import { describe, expect, it } from 'vitest';
import { FrameBlender } from './frames';
import type { SceneFrame } from '../sim/types';

const at = (x: number, rotation: readonly number[] = [0, 0, 0, 1]): SceneFrame => ({
  pieces: new Float32Array([x, 0, 0, ...rotation]),
  robots: [new Float32Array([0, x, 0, 0, 0, 0, 1])],
});

/** Metres per millisecond. */
const SPEED = 0.001;

/** Plays a steady movement and returns what each picture shows, with the newest position then. */
function play(
  screenHz: number,
  { clock, late = () => 0 }: { clock: boolean; late?: (picture: number) => number },
): { shown: number; newest: number }[] {
  const blender = new FrameBlender();
  const step = 1000 / 120;
  let time = 0;
  let newest = 0;
  return Array.from({ length: screenHz * 3 }, (_, picture) => {
    const now = (picture * 1000) / screenHz;
    blender.sample(now);
    const shown = blender.pieces[0] ?? 0;
    const result = { shown, newest };
    // As in the game: the page asks after each picture and the physics answers in whole steps.
    const arrival = now + 3 + late(picture);
    while (time + step <= arrival) time += step;
    newest = time * SPEED;
    blender.push(at(newest), arrival, clock ? time : null);
    return result;
  });
}

const steps = (pictures: { shown: number }[]): number[] =>
  pictures.slice(1).map(({ shown }, i) => shown - pictures[i]!.shown);

describe('blending between frames', () => {
  it('shows the first frame at once', () => {
    const blender = new FrameBlender();
    expect(blender.ready).toBe(false);
    blender.push(at(1), 500);
    expect(blender.ready).toBe(true);
    expect(blender.sample(500)).toBe(true);
    expect(blender.pieces[0]).toBe(1);
    expect(blender.robot(0)[1]).toBe(1);
  });

  it('shows a dent that springs back in a piece that lies still', () => {
    const blender = new FrameBlender();
    const pressed = (depth: number): SceneFrame => ({
      ...at(1),
      dents: new Float32Array([0.03, 0, 0, -depth, 0, 0]),
    });
    blender.push(pressed(0.004), 0);
    blender.sample(0);
    blender.push(pressed(0.002), 10);
    expect(blender.sample(5)).toBe(true);
    expect(blender.dents![3]).toBeCloseTo(-0.003, 4);
    expect(blender.dents![0]).toBeCloseTo(0.03, 6);
    // In a replay the same place may come without the dent.
    blender.set(at(1));
    blender.sample(20);
    expect(blender.dents).toBeUndefined();
    blender.set(pressed(0.002));
    expect(blender.sample(30)).toBe(true);
    expect(blender.dents![3]).toBeCloseTo(-0.002, 6);
  });

  it.each([60, 120, 144])('moves evenly on a screen with %i pictures a second', (hz) => {
    const moves = steps(play(hz, { clock: true })).slice(hz);
    const even = (SPEED * 1000) / hz;
    for (const move of moves) expect(Math.abs(move / even - 1)).toBeLessThan(0.12);
  });

  it('stays even when the answers of the physics arrive at uneven times', () => {
    const late = (picture: number): number => (picture * 7) % 11;
    const moves = steps(play(60, { clock: true, late })).slice(60);
    const even = SPEED * (1000 / 60);
    for (const move of moves) expect(Math.abs(move / even - 1)).toBeLessThan(0.15);
  });

  it('never runs ahead of the newest frame and stays close behind it', () => {
    for (const clock of [true, false]) {
      for (const { shown, newest } of play(144, { clock }).slice(20)) {
        expect(shown).toBeLessThanOrEqual(newest + 1e-6);
        expect(newest - shown).toBeLessThan(SPEED * 30);
      }
    }
  });

  it('turns the short way and keeps rotations at length one', () => {
    const blender = new FrameBlender();
    const half = Math.PI / 8;
    blender.push(at(0, [0, Math.sin(half), 0, Math.cos(half)]), 0);
    blender.sample(0);
    // Nearly the same rotation, written with the opposite sign.
    blender.push(at(0, [0, -Math.sin(half + 0.1), 0, -Math.cos(half + 0.1)]), 20);
    blender.sample(10);
    const [x, y, z, w] = blender.pieces.slice(3);
    expect(Math.hypot(x!, y!, z!, w!)).toBeCloseTo(1, 6);
    // Both signs mean the same rotation.
    const angle = Math.atan(y! / w!);
    expect(angle).toBeGreaterThan(half);
    expect(angle).toBeLessThan(half + 0.1);
  });

  it('does not slide across the field when something is moved by hand', () => {
    const blender = new FrameBlender();
    blender.push(at(0), 0);
    blender.sample(0);
    blender.push(at(1), 16);
    blender.sample(5);
    expect(blender.pieces[0]).toBe(1);
  });

  it('reports a still picture, so that nothing is drawn twice', () => {
    const blender = new FrameBlender();
    blender.push(at(0.5), 0);
    blender.sample(0);
    blender.push(at(0.5), 16);
    expect(blender.sample(16)).toBe(false);
    expect(blender.sample(200)).toBe(false);
  });

  it('tells what was noted at the moment that it shows, not at the newest one', () => {
    const blender = new FrameBlender<number>();
    const step = 1000 / 60;
    for (let i = 0; i < 60; i++) {
      // The note is the place at that moment.
      blender.push(at(i * 0.01), i * step, i * step, i * 0.01);
      blender.sample(i * step + 2);
      expect(Math.abs(blender.note! - blender.pieces[0]!)).toBeLessThan(0.0051);
    }
    expect(blender.pieces[0]).toBeLessThan(0.59);
    blender.reset();
    expect(blender.note).toBeUndefined();
  });

  it('copies the arrays, because the physics may write into them again', () => {
    const blender = new FrameBlender();
    const frame = at(0.1);
    blender.push(frame, 0);
    frame.pieces[0] = 9;
    blender.sample(0);
    expect(blender.pieces[0]).toBeCloseTo(0.1);
  });
});
