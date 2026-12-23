import type { BufferGeometry } from 'three';
import type { RobotDefinition } from '../../robots/types';
import type { Team } from '../../spec/field';

/** One geometry per part, in the part's own frame, and one per wheel around its centre. */
export interface RobotLook {
  readonly parts: Readonly<Record<string, BufferGeometry>>;
  readonly wheels: Readonly<Record<string, BufferGeometry>>;
}

/** Draws a robot. Detail may be added, but it stays close to the colliders of the definition. */
export type RobotBuilder = (robot: RobotDefinition, team: Team) => RobotLook;
