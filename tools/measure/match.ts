/** Plays one complete solo match on the easy level, as the app does, but without a picture. */
import { Autopilot, type Skill } from '../../src/control/autopilot';
import { Session } from '../../src/modes';
import { getRobot } from '../../src/robots';
import { createWorld } from '../../src/sim';
import type { World, WorldSetup, WorldState } from '../../src/sim/types';
import type { RuleEvent } from '../../src/rules/types';
import type { Team } from '../../src/spec/field';
import { MATCH_SECONDS } from '../../src/spec/rules';
import type { MatchNumbers } from './jobs';

export interface MatchOptions {
  readonly robotId: string;
  readonly seed: number;
  readonly skill: Skill;
  readonly team?: Team;
  /** Ends the match early, for a quick test. */
  readonly seconds?: number;
}

export async function playMatch({
  robotId,
  seed,
  skill,
  team = 'blue',
  seconds = MATCH_SECONDS,
}: MatchOptions): Promise<MatchNumbers> {
  let seen!: WorldState;
  /** The session looks at the world once in every step; the autopilot sees the same. */
  const makeWorld = async (setup: WorldSetup): Promise<World> => {
    const world = await createWorld(setup);
    const observe = world.observe.bind(world);
    world.observe = () => (seen = observe());
    return world;
  };
  const session = await Session.create(
    { modeId: 'solo-match', robotId, team, level: 'easy', seed, treeValue: 140 },
    makeWorld,
  );
  const autopilot = new Autopilot(getRobot(robotId), team, { ...skill, seed, seconds });
  const events: RuleEvent[] = [];
  let update = session.update();
  // A whole match goes on until the last piece has come to rest.
  const isCut = seconds < MATCH_SECONDS;
  while (!update.result && !(isCut && update.status.elapsed >= seconds)) {
    if (update.status.phase === 'running') {
      session.setInput(autopilot.next(seen));
      if (autopilot.wantsRescue) session.rescue();
    }
    session.step();
    update = session.update();
    events.push(...update.events);
  }
  session.dispose();
  const score = update.result?.score ?? update.status.scores[team]!;
  const { journal } = autopilot;
  return {
    points: score.total,
    trees: score.trees,
    penalties: score.endPenalties + score.playPenalties,
    built: journal.trees.map(({ seconds, trips, keys }) => ({ seconds, trips, keys })),
    mishaps: count([
      ...journal.mishaps.map(({ kind, step }) => `${kind}: ${step}`),
      ...events.map(({ rule }) => rule),
      ...score.items.filter(({ points }) => points < 0).map(({ rule }) => rule),
    ]),
  };
}

function count(names: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const name of names) counts[name] = (counts[name] ?? 0) + 1;
  return counts;
}
