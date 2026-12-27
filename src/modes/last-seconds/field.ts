/** Places on the field as one team sees them. Red has the same situations as blue, in the mirror. */
import type { Vec2 } from '../../shared/math';
import { CONTAINER_SPOTS, type StartPose, type Team } from '../../spec/field';
import { outwards } from '../ramp-run/course';

/**
 * A place on the floor: metres from the border between the teams towards the own outer wall, and
 * metres from the middle of the field towards the drivers.
 */
export type Place = readonly [outwards: number, z: number];

/** Where a stack stands in one of the own containers. */
export interface Spot {
  /** Counted from the outer wall: 0 to 3. */
  readonly container: number;
  /** Metres from the middle of the container towards the outer wall. */
  readonly outwards: number;
  /** Metres from the middle towards the back wall. */
  readonly back?: number;
}

export const onFloor = (team: Team, [x, z]: Place): Vec2 => [outwards(team) * x, z];

/** The place of a container in CONTAINER_SPOTS. */
export const containerOf = (team: Team, { container }: Spot): number =>
  CONTAINER_SPOTS.findIndex(
    (spot) => spot.team === team && spot.index === (team === 'blue' ? container : 3 - container),
  );

export function inContainer(team: Team, spot: Spot): Vec2 {
  const [x, , z] = CONTAINER_SPOTS[containerOf(team, spot)]!.position;
  return [x + outwards(team) * spot.outwards, z - (spot.back ?? 0)];
}

/** `turned`: radians from looking at the containers towards the outer wall. */
export function standing(team: Team, at: Place, turned: number): StartPose {
  const [x, z] = onFloor(team, at);
  return { x, z, heading: Math.PI / 2 - outwards(team) * turned };
}
