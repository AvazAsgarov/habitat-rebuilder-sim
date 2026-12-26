/** Cameras for somebody who watches a match and drives in none: they see a whole part of the field. */
import type { Vec3 } from '../../shared/math';
import { CONTAINER, CONTAINER_SPOTS, FIELD_SIZE, sideOf } from '../../spec/field';
import { degrees } from '../../spec/units';
import type { Overview } from '../types';
import type { Angle } from './angle';
import type { Extent } from './fit';

const HALF = FIELD_SIZE / 2;
/** A finished tree reaches so high, in metres. */
const TREE_TOP = 0.2;
/** Air round the outermost things, in metres. */
const AIR = 0.05;

interface View {
  readonly extent: Extent;
  readonly angle: Angle;
}

/** Everything between two corners on the mat, up to a height. */
function between(from: readonly number[], to: readonly number[], height: number): Extent {
  const [[x0, z0], [x1, z1]] = [from as [number, number], to as [number, number]];
  const whole = [x0, x1].flatMap((x) =>
    [z0, z1].flatMap((z) => [0, height].map((y): Vec3 => [x, y, z])),
  );
  const middle: Vec3 = [(x0 + x1) / 2, height / 2, (z0 + z1) / 2];
  return { middle, radius: Math.hypot(x1 - x0, z1 - z0) / 2, whole, around: AIR };
}

/** From in front, where the drivers stand, and high enough to see behind the bumper. */
export function overviewOf(place: Overview): View {
  if (place === 'field') {
    const angle = { azimuth: 0, elevation: degrees(47) };
    return { extent: between([-HALF, -HALF], [HALF, HALF], TREE_TOP), angle };
  }
  const { team, part } = place;
  if (part === 'side') {
    const { planting, lane } = sideOf(team);
    const extent = between([planting.minX, planting.minZ], [planting.maxX, lane.maxZ], TREE_TOP);
    return { extent, angle: { azimuth: 0, elevation: degrees(58) } };
  }
  const xs = CONTAINER_SPOTS.filter((spot) => spot.team === team).map((spot) => spot.position[0]);
  const z = CONTAINER_SPOTS[0]!.position[2];
  const [wide, deep] = [CONTAINER.topLength / 2, CONTAINER.topWidth / 2];
  const extent = between(
    [Math.min(...xs) - wide, z - deep],
    [Math.max(...xs) + wide, z + deep],
    TREE_TOP,
  );
  return { extent, angle: { azimuth: 0, elevation: degrees(60) } };
}
