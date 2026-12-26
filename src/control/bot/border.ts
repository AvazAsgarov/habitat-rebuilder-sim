/** The line to the other side. Whoever was pushed over it has a short time to drive back. */
import { placeAcross } from '../../rules/play/cross';
import type { Player } from '../autopilot/player';
import { moved } from './outline';

/** The robot is on the other side, or would be after it has moved so many metres ahead. */
export function isAcross({ own, team, stand }: Player, ahead = 0): boolean {
  const way = [ahead * Math.cos(stand.heading), -ahead * Math.sin(stand.heading)] as const;
  const [footprint, wheels] = [moved(own.footprint, way), moved(own.wheels, way)];
  return placeAcross({ team, footprint, wheels }) !== null;
}
