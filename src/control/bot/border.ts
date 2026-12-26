/** The line to the other side. Whoever was pushed over it has a short time to drive back. */
import { overlaps } from '../../rules/zones';
import { otherTeam, sideOf } from '../../spec/field';
import type { Player } from '../autopilot/player';
import { moved } from './outline';

/** Its drive base is over the line, or would be after it has moved so many metres ahead. */
export function isAcross({ own, team, stand }: Player, ahead = 0): boolean {
  const way = [ahead * Math.cos(stand.heading), -ahead * Math.sin(stand.heading)] as const;
  const outline = moved(own.footprint, way);
  return Object.values(sideOf(otherTeam(team))).some((zone) => overlaps(outline, zone));
}
