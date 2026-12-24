/** Plays one complete solo match on the easy level, as the app does, but without a picture. */
import { Autopilot, type Skill } from '../../src/control/autopilot';
import { Session } from '../../src/modes';
import { getRobot } from '../../src/robots';
import { createWorld } from '../../src/sim';
import type { World, WorldSetup, WorldState } from '../../src/sim/types';
import type { MatchNumbers } from './jobs';

export async function playMatch(
  robotId: string,
  seed: number,
  skill: Skill,
): Promise<MatchNumbers> {
  let seen!: WorldState;
  /** The session looks at the world once in every step; the autopilot sees the same. */
  const makeWorld = async (setup: WorldSetup): Promise<World> => {
    const world = await createWorld(setup);
    const observe = world.observe.bind(world);
    world.observe = () => (seen = observe());
    return world;
  };
  const session = await Session.create(
    { modeId: 'solo-match', robotId, team: 'blue', level: 'easy', seed, treeValue: 140 },
    makeWorld,
  );
  const autopilot = new Autopilot(getRobot(robotId), 'blue', { ...skill, seed });
  for (;;) {
    const { status, result } = session.update();
    if (result) {
      session.dispose();
      const { total, trees, endPenalties, playPenalties } = result.score;
      const { journal } = autopilot;
      return {
        points: total,
        trees,
        penalties: endPenalties + playPenalties,
        built: journal.trees.map(({ seconds, trips, keys }) => ({ seconds, trips, keys })),
        mishaps: count([
          ...journal.mishaps.map(({ kind, step }) => `${kind}: ${step}`),
          ...result.log.map(({ rule }) => rule),
          ...result.score.items.filter(({ points }) => points < 0).map(({ rule }) => rule),
        ]),
      };
    }
    if (status.phase === 'running') session.setInput(autopilot.next(seen));
    session.step();
  }
}

function count(names: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const name of names) counts[name] = (counts[name] ?? 0) + 1;
  return counts;
}
