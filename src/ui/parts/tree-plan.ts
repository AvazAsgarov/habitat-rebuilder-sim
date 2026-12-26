/** A finished tree in its container, drawn like a plan: what each part of it is worth. */
import { CONTAINER } from '../../spec/field';
import { BLOCK, CONE } from '../../spec/pieces';
import { RULES, type TreeValue } from '../../spec/rules';
import { formatChange } from '../logic/format';
import { svg } from './dom';

const mm = (metres: number): number => Math.round(metres * 1000);
const [BLOCK_R, BLOCK_H] = [mm(BLOCK.radius), mm(BLOCK.height)];
const [CONE_R, CONE_H] = [mm(CONE.radius), mm(CONE.height)];
const [RIM, FLOOR, DEEP] = [
  mm(CONTAINER.topLength),
  mm(CONTAINER.bottomLength),
  mm(CONTAINER.height),
] as const;
const TOP = 2 * BLOCK_H + CONE_H;
/** The tree stands near one end, so that a second one has room. */
const AT = -FLOOR / 2 + 30 + BLOCK_R;
/** Here the numbers stand. */
const NUMBERS = RIM / 2 + 46;

/** From the bottom up: the rule, where its line begins and how high its number stands. */
const PARTS = [
  { id: 'S-BLOCK1', from: [AT + BLOCK_R, BLOCK_H / 2], at: 4 },
  { id: 'S-BLOCK2', from: [AT + BLOCK_R, 1.5 * BLOCK_H], at: 62 },
  { id: 'S-CONE', from: [AT + 14, 2 * BLOCK_H + CONE_H * 0.55], at: 120 },
] as const;

const tree = (x: number, name: string): string => {
  const block = (foot: number): string =>
    `<rect x="${x - BLOCK_R}" y="${-foot - BLOCK_H}" width="${2 * BLOCK_R}" height="${BLOCK_H}"/>`;
  const cone = `M${x - CONE_R} ${-2 * BLOCK_H}h${2 * CONE_R}L${x + 5} ${5 - TOP}q-5 -8 -10 0z`;
  return `<g class="${name}">${block(0)}${block(BLOCK_H)}<path d="${cone}"/></g>`;
};

const number = (points: number, name: string, y: number): string =>
  `<text class="points" x="${NUMBERS}" y="${-y}">${formatChange(points)}</text>` +
  `<text x="${NUMBERS + 62}" y="${-y}">${name}</text>`;

export function treePlan(value: TreeValue): SVGSVGElement {
  const parts = PARTS.map(({ id, from: [x, y], at }) => {
    const bend = NUMBERS - 34;
    return (
      `<path class="leader" d="M${x} ${-y}L${bend} ${-at - 8}H${NUMBERS - 8}"/>` +
      `<circle class="dot" cx="${x}" cy="${-y}" r="3"/>` +
      number(RULES[id].points, RULES[id].title, at)
    );
  });
  const bonus = value - PARTS.reduce((sum, { id }) => sum + RULES[id].points, 0);
  const wall = `M${-RIM / 2 - 12} ${-DEEP}h12L${-FLOOR / 2} 0h${FLOOR}L${RIM / 2} ${-DEEP}h12`;
  return svg(`
    <svg class="tree-plan" viewBox="${-RIM / 2 - 14} ${-TOP - 14} 545 ${TOP + 26}" role="img"
      aria-label="A finished tree in its container: ${value} points">
      ${tree(-AT, 'second')}${tree(AT, 'first')}
      <path class="container" d="${wall}"/>
      ${parts.join('')}
      ${bonus > 0 ? number(bonus, 'It still stands', 178) : ''}
    </svg>`);
}
