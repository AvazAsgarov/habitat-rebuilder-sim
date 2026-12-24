import type { BufferGeometry } from 'three';
import type { RobotDefinition } from '../../robots/types';
import type { Team } from '../../spec/field';

/** Draws one shape. A whole robot at once would hold up the picture. */
export type Draw = () => BufferGeometry;

/** One shape per part, in the part's own frame, and one per wheel around its centre. */
export interface RobotLook<Shape = Draw> {
  readonly parts: Readonly<Record<string, Shape>>;
  readonly wheels: Readonly<Record<string, Shape>>;
}

/** Says how to draw a robot. Detail may be added, but it stays close to the colliders. */
export type RobotBuilder = (robot: RobotDefinition, team: Team) => RobotLook;
