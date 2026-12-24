/** A skill as a tree in the habitat. The pieces that stand show how much of the skill is there. */
import { BLOCK, CONE } from '../../spec/pieces';
import { svg } from './dom';

const PIECES = 3;
const mm = (metres: number): number => Math.round(metres * 1000);
const [BLOCK_R, BLOCK_H, CONE_R, CONE_H] = [
  BLOCK.radius,
  BLOCK.height,
  CONE.radius,
  CONE.height,
].map(mm) as [number, number, number, number];
/** The pieces are seen from a little above, so their edges are flat ellipses. */
const FLAT = 0.24;
const MARGIN = 4;

/** A standing cylinder: its side with the round lower edge, and its lid. */
function block(foot: number): string {
  const [r, ry] = [BLOCK_R, BLOCK_R * FLAT];
  const top = foot - BLOCK_H;
  return (
    `<path class="side" d="M${-r} ${top}V${foot}A${r} ${ry} 0 0 0 ${r} ${foot}V${top}Z"/>` +
    `<ellipse class="upper" cy="${top}" rx="${r}" ry="${ry}"/>`
  );
}

function cone(foot: number): string {
  const [r, ry] = [CONE_R, CONE_R * FLAT];
  const top = foot - CONE_H;
  return (
    `<path class="side" d="M${-r} ${foot}A${r} ${ry} 0 0 0 ${r} ${foot}L4 ${top + 5}Q0 ${top - 3} -4 ${top + 5}Z"/>` +
    `<path class="shade" d="M${r * 0.35} ${foot + ry * 0.9}A${r} ${ry} 0 0 0 ${r} ${foot}L4 ${top + 5}Q3 ${top + 1} 1 ${top}Z"/>`
  );
}

/** `share` from 0 to 1. Only a whole skill is a whole tree. */
export function skillTree(share: number): SVGSVGElement {
  const there = Math.floor(share * PIECES + 1e-9);
  const height = 2 * BLOCK_H + CONE_H;
  const below = BLOCK_R * FLAT;
  const box = [
    -BLOCK_R - MARGIN,
    -height - MARGIN,
    2 * (BLOCK_R + MARGIN),
    height + below + 2 * MARGIN,
  ];
  const pieces = [block(0), block(-BLOCK_H), cone(-2 * BLOCK_H)];
  return svg(
    `<svg class="skill-tree" viewBox="${box.join(' ')}" aria-hidden="true" focusable="false">${pieces
      .map((shape, index) => `<g class="${index < there ? 'is-there' : ''}">${shape}</g>`)
      .join('')}</svg>`,
  );
}
