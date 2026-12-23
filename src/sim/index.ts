/** The physical world without graphics. Everything else talks to it through these functions. */
import type { World, WorldSetup } from './types';
import { PhysicsWorld, type WorldOptions } from './world';

export type { WorldOptions } from './world';
export { fillNursery } from './nursery';
export type * from './types';
export { IDLE } from './types';

export const createWorld = (setup: WorldSetup, options?: WorldOptions): Promise<World> =>
  PhysicsWorld.create(setup, options);
