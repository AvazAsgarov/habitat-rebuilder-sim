/** The whole drill in the real physics, played by the automatic driver. */
import { describe, expect, test } from 'vitest';
import { EXPERT, LEARNER } from '../../control/autopilot';
import { ROBOTS } from '../../robots';
import { looseOn } from '../../rules/places';
import { StateView } from '../../rules/state-view';
import { containerAt } from '../../rules/zones';
import { createWorld } from '../../sim';
import type { WorldState } from '../../sim/types';
import { MAX_LOOSE } from '../../spec/rules';
import { Obedient } from '../testing/obedient';
import { drillOptions, playDrill } from '../testing/play-drill';
import { layoutOf, precisionSetup } from './layout';
import { precisionPilot } from './pilot';

const optionsFor = (robotId: string, seed = 1) =>
  drillOptions({ modeId: 'precision', robotId, seed });

describe.each(ROBOTS.map(({ id }) => id))('%s', (robotId) => {
  test('a learner finishes the drill and earns a star', async () => {
    const options = optionsFor(robotId);
    const { drill, score } = await playDrill(options, precisionPilot(options, LEARNER));
    expect(drill!.value).toBeGreaterThan(0);
    expect(drill!.stars).toBeGreaterThanOrEqual(1);
    expect(score.trees).toBe(2);
    expect(score.total).toBe(280);
  });

  /** `reaction`: seconds until it presses what the display says. */
  const obey = async (reaction: number, seed: number) => {
    const options = optionsFor(robotId, seed);
    const pilot = new Obedient(options, layoutOf(options).best, reaction);
    const { drill } = await playDrill(options, pilot, ({ status }) => {
      pilot.said = status.drill!;
    });
    return drill!;
  };

  test('whoever does what the display says, in the moment it says it, gets two stars', async () => {
    const { stars, because } = await obey(0, 1);
    expect(stars, because).toBeGreaterThanOrEqual(2);
  });

  // The room differs by 1 to 3 mm from try to try, because foam falls a little to one side.
  test.each([
    [0, 2],
    [0.1, 1],
    [0.2, 2],
    [0.3, 1],
    [0.5, 2],
  ])('whoever needs %f s to read it never spoils the tree, on side %i', async (reaction, seed) => {
    const { stars, because } = await obey(reaction, seed);
    expect(stars, because).toBeGreaterThanOrEqual(1);
  });

  // Roller Tube comes off better than it aims: its tube meets the wall first and pushes the tree back.
  test('three centimetres beside the best spot are not worth a star', async () => {
    const options = optionsFor(robotId, 2);
    const pilot = precisionPilot(options, EXPERT, [0.031, 0]);
    const { drill } = await playDrill(options, pilot);
    expect(drill!.stars).toBe(0);
    expect(drill!.value ?? 0).toBeLessThan(18);
    // A whole tree set down at once can fall there: against the wall behind it, or so that nothing is
    // measured.
    if (drill!.value !== null) expect(drill!.because).toMatch(/(right|back) wall/);
  });

  test('a tree set down on the wall ends the drill long before the clock does', async () => {
    const options = optionsFor(robotId, 2);
    const pilot = precisionPilot(options, EXPERT, [0.08, 0]);
    const { drill, seconds } = await playDrill(options, pilot);
    expect(drill!.value ?? 0).toBe(0);
    expect(drill!.stars).toBe(0);
    expect(seconds).toBeLessThan(60);
  });
});

describe.each(['blue', 'red'] as const)('the start for %s', (team) => {
  test.each([1, 2])('nothing moves or costs points, seed %i', async (seed) => {
    const options = { team, seed, robotId: ROBOTS[0]!.id };
    const world = await createWorld(precisionSetup(options));
    let state: WorldState = world.observe();
    const before = state.pieces;
    for (let i = 0; i < 120; i++) world.step({});
    state = world.observe();
    world.dispose();
    state.pieces.forEach(({ position }, id) => {
      const [x, y, z] = before[id]!.position;
      expect(Math.hypot(position[0] - x, position[1] - y, position[2] - z)).toBeLessThan(0.0005);
    });
    const { container, best, freeEnd } = layoutOf(options);
    expect(containerAt(...best)).toBe(container);
    expect(containerAt(before[0]!.position[0], before[0]!.position[2])).toBe(container);
    expect(Math.sign(best[0] - before[0]!.position[0])).toBe(freeEnd);
    expect(looseOn(new StateView(state), team, []).length).toBeLessThanOrEqual(MAX_LOOSE);
  });
});
