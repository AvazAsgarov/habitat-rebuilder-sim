/** Drawn icons: one 16-unit grid, one line weight, the colour of the text around them. */
import { svg } from './dom';

const PATHS = {
  left: 'M10 3 5 8l5 5',
  right: 'm6 3 5 5-5 5',
  arrowLeft: 'M13 8H3m4-4L3 8l4 4',
  arrowRight: 'M3 8h10M9 4l4 4-4 4',
  arrowUp: 'M8 13V3M4 7l4-4 4 4',
  arrowDown: 'M8 3v10m-4-4 4 4 4-4',
  plus: 'M8 3v10M3 8h10',
  minus: 'M3 8h10',
  block: 'M2 6h12v5H2z',
  cone: 'M8 2.5 12.5 13h-9z',
  container: 'M2 4h12l-1.5 9h-9z',
  ring: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z',
} as const;
export type IconName = keyof typeof PATHS;

export const icon = (name: IconName): SVGSVGElement =>
  svg(
    `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="${PATHS[name]}"/></svg>`,
  );
