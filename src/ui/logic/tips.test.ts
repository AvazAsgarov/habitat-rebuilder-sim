import { expect, test } from 'vitest';
import { treePlaces } from '../../control/autopilot/places';
import { BUMPER, CONTAINER, CONTAINER_SPOTS } from '../../spec/field';
import { BLOCK } from '../../spec/pieces';
import { RULES, wordsFor } from '../../spec/rules';
import { event } from './testing';
import { tipFor } from './tips';

const rescueAt = (z: number) => event('P-TOUCH', { at: [-1, 0, z] });
const onBumper = rescueAt(BUMPER.centerZ + 0.15);
const beside = rescueAt(BUMPER.centerZ + 0.6);

test('only who was rescued on the bumper reads how to cross it', () => {
  expect(tipFor('P-TOUCH', [onBumper])).toMatch(/^Cross the bumper/);
  expect(tipFor('P-TOUCH', [onBumper, onBumper, beside])).toMatch(/^Cross the bumper/);
  for (const events of [[beside], [beside, beside, onBumper], [beside, onBumper]]) {
    expect(tipFor('P-TOUCH', events)).toBe(RULES['P-TOUCH'].tip);
  }
  expect(RULES['P-TOUCH'].tip).not.toMatch(/bumper/i);
});

test('the bumper changes nothing about other penalties', () => {
  const hit = event('P-HIT', { at: onBumper.at });
  expect(tipFor('P-HIT', [hit])).toBe(RULES['P-HIT'].tip);
});

test('who crossed at the bumper reads about the bumper, not about tape', () => {
  const crossing = (onBumper?: true) => event('P-CROSS', { onBumper });
  const { tip } = wordsFor(crossing(true));
  expect(tip).not.toMatch(/tape/);
  expect(tipFor('P-CROSS', [crossing(true)])).toBe(tip);
  expect(tipFor('P-CROSS', [crossing(true), crossing()])).toBe(RULES['P-CROSS'].tip);
});

test('who crossed beside the nursery reads about the green tape', () => {
  const beside = event('P-CROSS', { inLane: true });
  const { tip } = wordsFor(beside);
  expect(tip).toMatch(/green tape/);
  expect(tipFor('P-CROSS', [beside])).toBe(tip);
  expect(tipFor('P-CROSS', [beside, event('P-CROSS')])).toBe(RULES['P-CROSS'].tip);
});

test('the tips for two trees in a container give the room that is really there', () => {
  const [first, second] = treePlaces('blue');
  const middle = CONTAINER_SPOTS[first!.container]!.position[0];
  const toWall = CONTAINER.bottomLength / 2 - Math.abs(first!.x - middle) - BLOCK.radius;
  const between = Math.abs(first!.x - second!.x) - 2 * BLOCK.radius;
  for (const rule of ['P-WALL', 'P-TREE'] as const) {
    const told = Number(/(\d) cm/.exec(RULES[rule].tip)![1]) / 100;
    expect(Math.abs(toWall - told), rule).toBeLessThan(0.005);
    expect(Math.abs(between - told), rule).toBeLessThan(0.005);
  }
});
