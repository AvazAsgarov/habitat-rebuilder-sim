/** Plays a drill from the start to its result with an automatic driver, as the app does. */
import type { PlayerInput } from '../../control/types';
import type { WorldState } from '../../sim/types';
import { Session } from '../session';
import type { MatchResult, SessionOptions, SessionUpdate } from '../types';
import { watchedWorld } from './watched-world';

export interface DrillPilot {
  /** The keys for the next step. */
  next(state: WorldState): PlayerInput;
  /** The team lifts the robot out in this step. */
  readonly wantsRescue: boolean;
}

/** As a beginner plays it: Easy, calm, blue, and against a Rookie with the same robot if there is a rival. */
export const drillOptions = (
  options: Pick<SessionOptions, 'modeId' | 'robotId' | 'seed'> & Partial<SessionOptions>,
): SessionOptions => ({
  team: 'blue',
  level: 'easy',
  pace: 'calm',
  treeValue: 140,
  opponent: { robotId: options.robotId, skill: 'rookie' },
  ...options,
});

export async function playDrill(
  options: SessionOptions,
  pilot: DrillPilot,
  watch: (update: SessionUpdate, state: WorldState) => void = () => {},
): Promise<MatchResult> {
  const { makeWorld, look } = watchedWorld();
  const session = await Session.create(options, makeWorld);
  try {
    for (;;) {
      const update = session.update();
      watch(update, look());
      if (update.result) return update.result;
      if (update.status.phase === 'running') {
        session.setInput(pilot.next(look()));
        if (pilot.wantsRescue) session.rescue();
      }
      session.step();
    }
  } finally {
    session.dispose();
  }
}
