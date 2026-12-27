import { describe, expect, it } from 'vitest';
import { wrapAngle } from '../shared/math';
import { idlePose, type CameraPose, type Point } from './cameras';
import { MenuHand } from './menu-hand';
import { MENU } from './menu-view';
import { orbitOf } from './orbit';
import { project } from './testing';

const ASPECT = 16 / 9;
const DT = 1 / 60;
const menu = (): CameraPose => idlePose(0, ASPECT, MENU);
const distance = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(...a.map((value, i) => value - b[i]!));
const rest = (hand: MenuHand): CameraPose => {
  for (let i = 0; i < 120; i++) hand.update(menu(), DT);
  return hand.update(menu(), DT);
};

describe('the robot in the hand', () => {
  it('changes nothing until it is touched, and again after it was let go', () => {
    const hand = new MenuHand();
    const before = hand.update(menu(), DT);
    for (const i of [0, 1, 2]) expect(before.position[i]).toBeCloseTo(menu().position[i]!, 9);
    hand.turn(0.4, 0.2);
    hand.zoom(0.4, [0.7, 0.2], ASPECT);
    expect(hand.isNear).toBe(true);
    hand.letGo();
    expect(hand.isNear).toBe(false);
    const after = rest(hand);
    for (const i of [0, 1, 2]) expect(after.position[i]).toBeCloseTo(menu().position[i]!, 4);
  });

  it('turns the way the hand goes', () => {
    const hand = new MenuHand();
    const before = orbitOf(hand.update(menu(), DT));
    hand.turn(0.1, 0.05);
    const after = orbitOf(rest(hand));
    expect(wrapAngle(after.azimuth - before.azimuth)).toBeCloseTo(-0.1 * Math.PI * 1.1, 3);
    expect(after.elevation - before.elevation).toBeCloseTo(0.05 * Math.PI * 1.1, 3);
  });

  // Slow clicks of the wheel, quick ones, and a touch pad that reports with every picture.
  it.each([60, 6, 1])(
    'keeps the detail under the pointer, a step every %i pictures',
    (pictures) => {
      const hand = new MenuHand();
      const before = hand.update(menu(), DT);
      const detail: Point = [before.target[0] + 0.1, 0.12, before.target[2] + 0.02];
      const at = project(before, ASPECT, detail);
      for (let step = 0; step < 8; step++) {
        hand.zoom(0.87, [at.x, at.y], ASPECT);
        for (let i = 0; i < pictures; i++) hand.update(menu(), DT);
      }
      const end = project(rest(hand), ASPECT, detail);
      // The detail is a little nearer than the middle of the robot, so it moves a little.
      expect(Math.hypot(end.x - at.x, end.y - at.y)).toBeLessThan(0.12);
    },
  );

  it('comes nearer without a jump', () => {
    const hand = new MenuHand();
    let last = orbitOf(hand.update(menu(), DT)).distance;
    hand.zoom(0.6, [0.4, 0], ASPECT);
    for (let i = 0; i < 60; i++) {
      const now = orbitOf(hand.update(menu(), DT)).distance;
      expect(now).toBeLessThanOrEqual(last + 1e-9);
      expect(now / last).toBeGreaterThan(0.9);
      last = now;
    }
    expect(last / orbitOf(menu()).distance).toBeCloseTo(0.6, 2);
  });

  it('forgets everything for another robot, and nothing for the same one', () => {
    const hand = new MenuHand();
    const touch = (): void => {
      hand.meet('one');
      hand.zoom(0.4, [0, 0], ASPECT);
    };
    touch();
    hand.meet('one');
    expect(hand.isNear).toBe(true);
    for (const next of ['two', null]) {
      touch();
      hand.meet(next);
      expect(hand.isNear).toBe(false);
    }
  });

  it('keeps the robot in the picture, wherever the wheel is turned', () => {
    const hand = new MenuHand();
    const { target } = hand.update(menu(), DT);
    for (let step = 0; step < 60; step++) {
      hand.zoom(step % 20 < 12 ? 0.8 : 1.25, [1, 0.9], ASPECT);
      expect(distance(rest(hand).target, target)).toBeLessThan(0.45);
    }
  });

  it('never looks from below the mat', () => {
    const hand = new MenuHand();
    hand.update(menu(), DT);
    hand.turn(0, -3);
    for (let i = 0; i < 20; i++) hand.zoom(0.8, [0.5, -0.9], ASPECT);
    for (let i = 0; i < 120; i++) {
      const { position, target } = hand.update(menu(), DT);
      expect(position[1]).toBeGreaterThan(0.015);
      expect(target[1]).toBeGreaterThan(0);
    }
    // It comes back as soon as the hand does.
    const lowest = orbitOf(rest(hand)).elevation;
    hand.turn(0, 0.05);
    expect(orbitOf(rest(hand)).elevation).toBeGreaterThan(lowest + 0.1);
  });
});
