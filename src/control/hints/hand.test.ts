import { expect, test } from 'vitest';
import { scene, type Scene } from '../../rules/testing/scene';
import { HandWatch, type HandKey } from './hand';

const DT = 1 / 120;

/** South of the bumper and looking at it, with the hand on its foot or free. */
const atFoot = (touches = true, back = 0): Scene => {
  const look = scene().robot('blue', 40, 72 - back, { heading: 90 });
  return touches ? look.touch('robot:blue:mechanism', 'bumper') : look;
};

function after(
  watch: HandWatch,
  seconds: number,
  look = atFoot(),
  key: HandKey | null = 'drive',
): boolean {
  const state = look.state();
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    watch.update(state, state.robots[0]!, key, DT);
  }
  return watch.needsHelp;
}

test('a robot whose hand meets the bumper first gets the hint after two seconds with the key down', () => {
  const watch = new HandWatch();
  expect(after(watch, 1.9)).toBe(false);
  expect(after(watch, 0.2)).toBe(true);
  expect(after(new HandWatch(), 4, atFoot(), null)).toBe(false);
});

test('it gets the hint too when the hand bounces', () => {
  const watch = new HandWatch();
  for (let i = 0; i < 5; i++) {
    after(watch, 0.1);
    after(watch, 0.4, atFoot(false, 2));
  }
  expect(watch.needsHelp).toBe(true);
});

test('it gets the hint when the hand stops it from turning, and not while it turns', () => {
  const over = (heading: number) =>
    scene().robot('blue', 40, 84, { heading }).touch('robot:blue:mechanism', 'bumper');
  const watch = new HandWatch();
  expect(after(watch, 1.9, over(164), 'turn')).toBe(false);
  expect(after(watch, 0.2, over(164), 'turn')).toBe(true);
  // It turns again, so nothing is wrong any more.
  expect(after(watch, DT, over(140), 'turn')).toBe(false);
  // A hand that drags makes it slow: 12 degrees in half a second.
  for (let i = 0; i < 12; i++) expect(after(watch, 0.5, over(140 - 12 * i), 'turn')).toBe(false);
});

test('it hears nothing with the hand up, or while it gets on', () => {
  expect(after(new HandWatch(), 5, atFoot(false))).toBe(false);
  const watch = new HandWatch();
  // Two inches in each half second: slower than any crossing.
  for (let i = 0; i < 12; i++) expect(after(watch, 0.5, atFoot(true, -2 * i))).toBe(false);
});

test('it loses the hint once the hand is up, the robot has gone, or the team lifts it', () => {
  const lifted = () => atFoot().robot('blue', 40, 72, { heading: 90, rescueIn: 4 });
  for (const [look, seconds] of [
    [atFoot(false), 1.1],
    [atFoot(true, 7), DT],
    [lifted(), 1.1],
  ] as const) {
    const watch = new HandWatch();
    expect(after(watch, 2.1)).toBe(true);
    expect(after(watch, seconds, look)).toBe(false);
  }
});

test('goes on from a saved moment as if nothing had happened', () => {
  const watch = new HandWatch();
  after(watch, 1.5);
  const saved = watch.save();
  after(watch, 1);
  watch.restore(saved);
  expect(after(watch, 0.4)).toBe(false);
  expect(after(watch, 0.2)).toBe(true);
});
