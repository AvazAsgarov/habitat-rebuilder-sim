/** Robots as drawings on one scale, each standing on an inch rule next to a finished tree. */
import type { RobotDefinition } from '../../robots/types';
import { BLOCK, CONE } from '../../spec/pieces';
import { sideView, type Point, type SideView } from '../logic/side-view';
import { svg } from './dom';

const INCH = 25.4;
const MARGIN = 8;
/** Free space between the robot and the tree. */
const GAP = 34;
/** Room for the inch rule. */
const BELOW = 30;

const [BLOCK_RADIUS, BLOCK_HEIGHT] = [BLOCK.radius * 1000, BLOCK.height * 1000];
const [CONE_RADIUS, CONE_HEIGHT] = [CONE.radius * 1000, CONE.height * 1000];
const TREE_TOP = 2 * BLOCK_HEIGHT + CONE_HEIGHT;

interface Scene extends SideView {
  readonly name: string;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  /** Middle of the tree. */
  readonly tree: number;
}

function sceneOf(robot: RobotDefinition): Scene {
  const view = sideView(robot, 'carry');
  const points = view.outlines.flatMap((outline) => outline.points);
  const xs = points.map((point) => point[0]);
  const tree = Math.max(...xs) + GAP + BLOCK_RADIUS;
  return {
    ...view,
    name: robot.name,
    tree,
    left: Math.min(...xs, ...view.wheels.map((wheel) => wheel.x - wheel.radius)),
    right: tree + BLOCK_RADIUS,
    top: Math.max(TREE_TOP, ...points.map((point) => -point[1])),
  };
}

/** One drawing per robot. The same size on the page is the same size on the field. */
export function robotDrawings(robots: readonly RobotDefinition[]): SVGSVGElement[] {
  const scenes = robots.map(sceneOf);
  const width = Math.max(...scenes.map(({ left, right }) => right - left)) + 2 * MARGIN;
  const top = Math.max(...scenes.map((scene) => scene.top)) + MARGIN;
  return scenes.map((scene) => draw(scene, width, top));
}

const path = (points: readonly Point[]): string =>
  `M${points.map((point) => point.map((value) => value.toFixed(1)).join(' ')).join('L')}Z`;

const box = (x0: number, x1: number, top: number, bottom: number): string =>
  path([
    [x0, -top],
    [x1, -top],
    [x1, -bottom],
    [x0, -bottom],
  ]);

const treeAt = (middle: number): string =>
  box(middle - BLOCK_RADIUS, middle + BLOCK_RADIUS, BLOCK_HEIGHT, 0) +
  box(middle - BLOCK_RADIUS, middle + BLOCK_RADIUS, 2 * BLOCK_HEIGHT, BLOCK_HEIGHT) +
  path([
    [middle - CONE_RADIUS, -2 * BLOCK_HEIGHT],
    [middle - 4, 6 - TREE_TOP],
    [middle, -TREE_TOP],
    [middle + 4, 6 - TREE_TOP],
    [middle + CONE_RADIUS, -2 * BLOCK_HEIGHT],
  ]);

function draw(scene: Scene, width: number, top: number): SVGSVGElement {
  const { name, outlines, wheels, left, right, tree } = scene;
  const from = (left + right - width) / 2;
  const inches = Math.floor((right - left) / INCH);
  const ticks = Array.from({ length: inches + 1 }, (_, inch) => {
    const x = (left + inch * INCH).toFixed(1);
    return `M${x} 6v${inch % 12 === 0 ? 20 : inch % 6 === 0 ? 14 : 8}`;
  });
  return svg(`
    <svg class="robot-drawing" viewBox="${from} ${-top} ${width} ${top + BELOW}" role="img"
      aria-label="${name} from the side, next to a finished tree">
      ${wheels.map((w) => `<circle class="wheel" cx="${w.x}" cy="${w.y}" r="${w.radius}"/>`).join('')}
      ${outlines.map(({ role, points }) => `<path class="${role}" d="${path(points)}"/>`).join('')}
      ${wheels.map((w) => `<circle class="hub" cx="${w.x}" cy="${w.y}" r="${w.radius * 0.4}"/>`).join('')}
      <path class="tree" d="${treeAt(tree)}"/>
      <path class="floor" d="M${left - MARGIN} 2h${right - left + 2 * MARGIN}${ticks.join('')}"/>
    </svg>`);
}
