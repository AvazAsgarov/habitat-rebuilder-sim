/** The field from above, as the blue team sees it: whose side is whose. True to scale. */
import { CONTAINER, CONTAINER_SPOTS, FIELD_SIZE_IN, PLAN, type PlanRect } from '../../spec/field';
import { INCH } from '../../spec/units';
import { svg } from './dom';

const half = FIELD_SIZE_IN / 2;

const area = (name: string, { x0, x1, y0, y1 }: PlanRect): string =>
  `<rect class="${name}" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/>`;

const container = ({ team, position }: (typeof CONTAINER_SPOTS)[number]): string => {
  const [x, y] = [position[0] / INCH + half, position[2] / INCH + half];
  const [width, height] = [CONTAINER.topLength / INCH, CONTAINER.topWidth / INCH];
  return `<rect class="${team} bin" x="${x - width / 2}" y="${y - height / 2}" width="${width}" height="${height}"/>`;
};

const words = (x: number, y: number, ...lines: string[]): string =>
  lines.map((line, i) => `<text x="${x}" y="${y + 9 * i}">${line}</text>`).join('');

const side = (x0: number, x1: number, y0: number, y1: number): PlanRect => ({ x0, x1, y0, y1 });

export function fieldMap(): SVGSVGElement {
  const { blueTape, redTape, bumper, nursery, bluePlot, redPlot } = PLAN;
  return svg(`
    <svg class="field-map" viewBox="-1 -1 ${FIELD_SIZE_IN + 2} ${FIELD_SIZE_IN + 2}" role="img"
      aria-label="The field from above: your side on the left, the opponent on the right, and the nursery for both in front">
      ${area('blue side', side(0, half, 0, FIELD_SIZE_IN))}
      ${area('red side', side(half, FIELD_SIZE_IN, 0, FIELD_SIZE_IN))}
      ${CONTAINER_SPOTS.map(container).join('')}
      ${area('blue tape', blueTape)}${area('red tape', redTape)}
      ${area('nursery', nursery)}
      ${area('blue plot', bluePlot)}${area('red plot', redPlot)}
      ${area('bumper', bumper)}
      <rect class="wall" x="0" y="0" width="${FIELD_SIZE_IN}" height="${FIELD_SIZE_IN}"/>
      ${words(33, 40, 'Your side')}
      ${words(107, 40, 'Opponent')}
      ${words(half, 78.7, 'Bumper')}
      ${words(half, 108, 'Nursery', 'for both')}
      ${words(12, 131.5, 'Start')}${words(129, 131.5, 'Start')}
    </svg>`);
}
