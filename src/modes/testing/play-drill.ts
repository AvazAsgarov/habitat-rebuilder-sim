/** Plays a drill from the start to its result with an automatic driver, as the app does. */
import type { PlayerInput } from '../../control/types';
import { createWorld } from '../../sim';
import type { WorldState } from '../../sim/types';
import { Session } from '../session';
import { STAR_PACE } from '../star-targets';
import type { MatchResult, SessionOptions, SessionUpdate } from '../types';

export interface DrillPilot {
  /** The keys for the next step. */
  next(state: WorldState): PlayerInput;
  /** The team lifts the robot out in this step. */
  readonly wantsRescue: boolean;
}

/** As a beginner plays it: Easy, blue, and against a Rookie with the same robot if there is a rival. */
export const drillOptions = (
  options: Pick<SessionOptions, 'modeId' | 'robotId' | 'seed'> & Partial<SessionOptions>,
): SessionOptions => ({
  team: 'blue',
  level: 'easy',
  pace: STAR_PACE,
  treeValue: 140,
  opponent: { robotId: options.robotId, skill: 'rookie' },
  ...options,
});

export async function playDrill(
  options: SessionOptions,
  pilot: DrillPilot,
  watch: (update: SessionUpdate, state: WorldState) => void = () => {},
): Promise<MatchResult> {
  let seen!: WorldState;
  const session = await Session.create(options, async (setup) => {
    const world = await createWorld(setup);
    const observe = world.observe.bind(world);
    // The session looks at the world once in every step; the driver sees the same.
    world.observe = () => (seen = observe());
    return world;
  });
  try {
    for (;;) {
      const update = session.update();
      watch(update, seen);
      if (update.result) return update.result;
      if (update.status.phase === 'running') {
        session.setInput(pilot.next(seen));
        if (pilot.wantsRescue) session.rescue();
      }
      session.step();
    }
  } finally {
    session.dispose();
  }
}
