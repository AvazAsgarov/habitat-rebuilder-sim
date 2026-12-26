/** Drawn icons: one 16-unit grid, one line weight, the colour of the text around them. */
import { svg } from './dom';

const PATHS = {
  left: 'M10 3 5 8l5 5',
  right: 'm6 3 5 5-5 5',
  arrowLeft: 'M13 8H3m4-4L3 8l4 4',
  arrowRight: 'M3 8h10M9 4l4 4-4 4',
  arrowUp: 'M8 13V3M4 7l4-4 4 4',
  arrowDown: 'M8 3v10m-4-4 4 4 4-4',
  minus: 'M3 8h10',
  block: 'M2 6h12v5H2z',
  cone: 'M8 2.5 12.5 13h-9z',
  container: 'M2 4h12l-1.5 9h-9z',
  turn: 'M13 8.5a5 5 0 1 1-1.6-3.7L13.5 6.5M13.5 2.5v4h-4',
  grow: 'M6 2.5H2.5V6M10 2.5h3.5V6M6 13.5H2.5V10M10 13.5h3.5V10',
  shrink: 'M2.5 6H6V2.5M13.5 6H10V2.5M2.5 10H6v3.5M13.5 10H10v3.5',
  star: 'm8 2 1.8 3.9 4.2.5-3.1 2.9.8 4.2L8 11.4l-3.7 2.1.8-4.2L2 6.4l4.2-.5z',
  enter: 'M13 3.5V9H4m3.5-3.5L4 9l3.5 3.5',
  ring: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z',
  tick: 'M3 8.5 6.5 12 13 4.5',
  cross: 'm4 4 8 8M12 4l-8 8',
  eye: 'M1.5 8 5 4.5h6L14.5 8 11 11.5H5zM8 7v2',
  open: 'M5.5 6a2.5 2.5 0 1 1 3.4 2.3L8 9v1M8 12.6v.4',
  away: 'M5.5 3H13v7.5M13 3 3.5 12.5',
  swap: 'M3 5.5h10M10 2.5l3 3-3 3M13 10.5H3m3-3-3 3 3 3',
} as const;
export type IconName = keyof typeof PATHS;

export const icon = (name: IconName): SVGSVGElement =>
  svg(
    `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="${PATHS[name]}"/></svg>`,
  );
