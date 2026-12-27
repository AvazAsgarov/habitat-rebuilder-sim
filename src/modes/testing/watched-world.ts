/** Lets a driver see what the match sees: a session looks at the world once in every step. */
import { createWorld } from '../../sim';
import type { WorldState } from '../../sim/types';
import type { WorldFactory } from '../session';

interface Watched {
  /** Give this to `Session.create`. */
  readonly makeWorld: WorldFactory;
  /** The world as the match saw it last. */
  look(): WorldState;
}

export function watchedWorld(create: WorldFactory = createWorld): Watched {
  let seen: WorldState;
  return {
    look: () => seen,
    async makeWorld(setup) {
      const world = await create(setup);
      const observe = world.observe.bind(world);
      world.observe = () => (seen = observe());
      return world;
    },
  };
}
