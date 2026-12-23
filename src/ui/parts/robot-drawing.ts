/** A robot as a drawing to scale, standing on an inch rule next to a finished tree. */
import type { RobotDefinition } from '../../robots/types';
import { BLOCK, CONE } from '../../spec/pieces';
import { sideView, type Point } from '../logic/side-view';
import { svg } from './dom';

const INCH = 25.4;
const MARGIN = 8;
/** Free space between the robot and the tree. */
const GAP = 34;

const path = (points: readonly Point[]): string =>
  `M${points.map((point) => point.map((value) => value.toFixed(1)).join(' ')).join('L')}Z`;

const box = (x0: number, x1: number, top: number, bottom: number): string =>
  path([
    [x0, -top],
    [x1, -top],
    [x1, -bottom],
    [x0, -bottom],
  ]);

export function robotDrawing(robot: RobotDefinition): SVGSVGElement {
  const { outlines, wheels } = sideView(robot, 'carry');
  const points = outlines.flatMap((outline) => outline.points);
  const xs = [...points.map((point) => point[0]), ...wheels.flatMap((w) => [w.x - w.radius])];
  const left = Math.min(...xs);
  const front = Math.max(...xs);

  const [blockRadius, blockHeight] = [BLOCK.radius * 1000, BLOCK.height * 1000];
  const [coneRadius, coneHeight] = [CONE.radius * 1000, CONE.height * 1000];
  const middle = front + GAP + blockRadius;
  const treeTop = 2 * blockHeight + coneHeight;
  const tree = [
    box(middle - blockRadius, middle + blockRadius, blockHeight, 0),
    box(middle - blockRadius, middle + blockRadius, 2 * blockHeight, blockHeight),
    path([
      [middle - coneRadius, -2 * blockHeight],
      [middle - 4, 6 - treeTop],
      [middle, -treeTop],
      [middle + 4, 6 - treeTop],
      [middle + coneRadius, -2 * blockHeight],
    ]),
  ];

  const right = middle + blockRadius;
  const top = Math.max(treeTop, ...points.map((point) => -point[1])) + MARGIN;
  const width = right - left + 2 * MARGIN;
  const inches = Math.floor((right - left) / INCH);
  const ticks = Array.from({ length: inches + 1 }, (_, inch) => {
    const x = (left + inch * INCH).toFixed(1);
    return `M${x} 6v${inch % 12 === 0 ? 20 : inch % 6 === 0 ? 14 : 8}`;
  });

  return svg(`
    <svg class="robot-drawing" viewBox="${left - MARGIN} ${-top} ${width} ${top + 30}" role="img"
      aria-label="${robot.name} from the side, next to a finished tree">
      ${wheels.map((w) => `<circle class="wheel" cx="${w.x}" cy="${w.y}" r="${w.radius}"/>`).join('')}
      ${outlines.map(({ role, points: outline }) => `<path class="${role}" d="${path(outline)}"/>`).join('')}
      ${wheels.map((w) => `<circle class="hub" cx="${w.x}" cy="${w.y}" r="${w.radius * 0.4}"/>`).join('')}
      <path class="tree" d="${tree.join('')}"/>
      <path class="floor" d="M${left - MARGIN} 2h${width}${ticks.join('')}"/>
    </svg>`);
}
