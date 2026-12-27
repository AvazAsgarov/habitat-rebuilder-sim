/** The sign of a team in a tournament. */
import { EMBLEMS } from '../logic/emblems';
import { svg } from './dom';

export const emblem = (teamId: string): SVGSVGElement =>
  svg(
    `<svg class="emblem" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="${EMBLEMS[teamId]}"/></svg>`,
  );
