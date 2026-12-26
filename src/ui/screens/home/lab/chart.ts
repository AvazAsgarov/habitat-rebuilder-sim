/** The points of the three plans over the time of a match, and a slider for one moment of it. */
import { BUILDING_PLANS, type BuildingPlan } from '../../../../control/bot';
import type { CurvePoint } from '../../../../modes/lab';
import { MATCH_SECONDS } from '../../../../spec/rules';
import { formatPlayed, formatPoints } from '../../../logic/format';
import { chartScale } from '../../../logic/plan-curves';
import { el, svg } from '../../../parts/dom';
import { planShape } from '../../../parts/plan-mark';

export interface ChartData {
  readonly curves: ReadonlyMap<BuildingPlan, readonly CurvePoint[]>;
  /** The second that the slider shows. */
  readonly at: number;
  /** The matches are over: how far the results of one plan lie apart. */
  readonly showsEnds: boolean;
  /** The student's own best result, if there is one like this. */
  readonly own: number | null;
}

export interface ChartActions {
  /** The slider was moved, or somebody clicked beside the curves. */
  choose(at: number): void;
  /** A click on a curve. */
  watch(plan: BuildingPlan, at: number): void;
}

/** Seconds between two marks on the time line, and between two shapes on a curve. */
const TICK = 30;
/** Seconds from the shape of one plan to that of the next. */
const SHAPE_STEP = 7;
/** All in rem, because the page grows with the window. */
const LEFT = 3;
const TOP = 0.9;
const BOTTOM = 0.6;
/** Room for the results, one lane for each plan. */
const LANE = 1.05;
const THUMB = 1.25;

export function createPlanChart(actions: ChartActions) {
  const grid = part('g', 'chart-grid');
  const own = part('g', 'chart-own');
  const areas = perPlan('path', 'chart-area');
  const lines = perPlan('path', 'chart-line');
  const marks = perPlan('path', 'chart-marks');
  const ends = perPlan('g', 'chart-ends');
  const points = perPlan('path', 'chart-point');
  const targets = perPlan('path', 'chart-target');
  const moment = part('path', 'chart-moment');
  const picture = svg('<svg class="chart-picture" aria-hidden="true" focusable="false"></svg>');
  const all = (parts: ReadonlyMap<BuildingPlan, SVGElement>): SVGElement[] => [...parts.values()];
  picture.append(grid, ...all(areas), moment, own, ...all(lines), ...all(marks), ...all(ends));
  picture.append(...all(points), ...all(targets));

  const slider = el('input', {
    ...{ type: 'range', min: 0, max: MATCH_SECONDS, step: 1 },
    'aria-label': 'When the match ends',
  });
  const times = el('div', { class: 'chart-times', 'aria-hidden': 'true' });
  for (let second = 0; second <= MATCH_SECONDS; second += TICK) {
    const label = el('span', {}, formatPlayed(second));
    label.style.left = `${(100 * second) / MATCH_SECONDS}%`;
    times.append(label);
  }
  const axis = el('div', { class: 'chart-axis' }, slider, times);
  const paper = el('div', { class: 'chart-paper' }, picture);
  const legend = el(
    'p',
    { class: 'chart-legend' },
    el('strong', {}, 'Points'),
    el('span', {}, 'Line: the middle match. Shade: from the worst to the best.'),
  );
  const element = el('div', { class: 'plan-chart' }, legend, paper, axis);

  let data: ChartData | null = null;
  let size = { width: 0, height: 0, rem: 16 };
  let scale = chartScale([]);

  const plotWidth = (): number =>
    size.width - (LEFT + (BUILDING_PLANS.length + 1) * LANE) * size.rem;
  const xOf = (second: number): number => LEFT * size.rem + (second / MATCH_SECONDS) * plotWidth();
  const yOf = (value: number): number => {
    const { height, rem } = size;
    const share = (value - scale.from) / (scale.to - scale.from);
    return height - BOTTOM * rem - share * (height - (TOP + BOTTOM) * rem);
  };
  const secondAt = ({ clientX }: MouseEvent): number => {
    const x = clientX - picture.getBoundingClientRect().left - LEFT * size.rem;
    return Math.round(Math.min(1, Math.max(0, x / plotWidth())) * MATCH_SECONDS);
  };

  function drawGrid(): void {
    const { rem } = size;
    const right = xOf(MATCH_SECONDS);
    const lowest = Math.ceil(scale.from / scale.step);
    const rows = Array.from(
      { length: Math.round(scale.to / scale.step) - lowest + 1 },
      (_, index) => (lowest + index) * scale.step + 0,
    );
    const horizontal = rows.map((value) => {
      const y = yOf(value).toFixed(1);
      const kind = value === 0 ? 'zero' : '';
      return (
        `<path class="${kind}" d="M${LEFT * rem} ${y}H${right}"/>` +
        `<text x="${(LEFT - 0.5) * rem}" y="${y}" dy="0.32em">${formatPoints(value)}</text>`
      );
    });
    const vertical = Array.from({ length: MATCH_SECONDS / TICK }, (_, index) => {
      const x = xOf((index + 1) * TICK).toFixed(1);
      return `<path d="M${x} ${yOf(scale.to)}V${yOf(scale.from)}"/>`;
    });
    grid.innerHTML = [...horizontal, ...vertical].join('');
  }

  function draw(): void {
    if (!data || size.width === 0) return;
    const { curves, at, showsEnds } = data;
    const { rem } = size;
    const known = [...curves.values()].flat();
    const values = known.flatMap(({ low, high }) => [low, high]);
    scale = chartScale([...values, data.own ?? 0]);
    drawGrid();
    const x = xOf(at).toFixed(1);
    moment.setAttribute('d', known.length ? `M${x} ${yOf(scale.to)}V${yOf(scale.from)}` : '');
    BUILDING_PLANS.forEach((plan, lane) => {
      const curve = curves.get(plan) ?? [];
      const way = (key: 'low' | 'middle' | 'high', seconds: readonly number[]): string =>
        seconds.map((s) => `${xOf(s).toFixed(1)} ${yOf(curve[s]![key]).toFixed(1)}`).join('L');
      const seconds = curve.map((_, second) => second);
      const line = curve.length ? `M${way('middle', seconds)}` : '';
      const area = curve.length
        ? `M${way('high', seconds)}L${way('low', [...seconds].reverse())}Z`
        : '';
      areas.get(plan)!.setAttribute('d', area);
      lines.get(plan)!.setAttribute('d', line);
      targets.get(plan)!.setAttribute('d', showsEnds ? line : '');
      // Each plan has its own seconds for them, so that they show even where two curves are one.
      const shapes = seconds.filter((second) => second % TICK === (lane + 1) * SHAPE_STEP);
      const shapeAt = (second: number, radius: number): string =>
        planShape(plan, xOf(second), yOf(curve[second]!.middle), radius * rem);
      marks.get(plan)!.setAttribute('d', shapes.map((s) => shapeAt(s, 0.25)).join(''));
      points.get(plan)!.setAttribute('d', curve[at] ? shapeAt(at, 0.4) : '');
      const end = showsEnds && curve.at(-1);
      const laneX = xOf(MATCH_SECONDS) + (lane + 1) * LANE * rem;
      const cap = 0.22 * rem;
      ends.get(plan)!.innerHTML = end
        ? `<path class="reach" d="M${laneX - cap} ${yOf(end.high)}h${2 * cap}M${laneX} ${yOf(end.high)}V${yOf(end.low)}M${laneX - cap} ${yOf(end.low)}h${2 * cap}"/>` +
          `<path d="${planShape(plan, laneX, yOf(end.middle), 0.36 * rem)}"/>`
        : '';
    });
    drawOwn(data.own);
    slider.value = String(at);
    slider.disabled = known.length === 0;
    slider.setAttribute('aria-valuetext', `after ${formatPlayed(at)}`);
  }

  function drawOwn(best: number | null): void {
    if (best === null) return own.replaceChildren();
    const y = yOf(best).toFixed(1);
    own.innerHTML =
      `<path d="M${xOf(0)} ${y}H${xOf(MATCH_SECONDS)}"/>` +
      `<text x="${xOf(0) + 0.4 * size.rem}" y="${y}" dy="-0.4em">Your best: ${formatPoints(best)}</text>`;
  }

  new ResizeObserver(() => {
    const { width, height } = paper.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    size = { width, height, rem };
    if (width === 0) return;
    picture.setAttribute('viewBox', `0 0 ${width} ${height}`);
    // The middle of the thumb stands exactly below its moment.
    axis.style.marginLeft = `${xOf(0) - (THUMB / 2) * rem}px`;
    axis.style.width = `${plotWidth() + THUMB * rem}px`;
    draw();
  }).observe(paper);

  slider.addEventListener('input', () => actions.choose(Number(slider.value)));
  picture.addEventListener('click', (event) => {
    if (slider.disabled) return;
    const plan = [...targets].find(([, target]) => target === event.target)?.[0];
    if (plan) actions.watch(plan, secondAt(event));
    else actions.choose(secondAt(event));
  });

  return {
    element,
    show(next: ChartData): void {
      data = next;
      draw();
    },
    /** One plan stands out while the mouse or the focus is on its row. */
    point(plan: BuildingPlan | null): void {
      for (const parts of [areas, lines, marks, ends, points]) {
        for (const [one, shape] of parts) {
          shape.classList.toggle('is-back', plan !== null && one !== plan);
        }
      }
    },
  };
}

const part = (tag: 'g' | 'path', name: string): SVGElement => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  element.setAttribute('class', name);
  return element;
};

const perPlan = (tag: 'g' | 'path', name: string): ReadonlyMap<BuildingPlan, SVGElement> =>
  new Map(
    BUILDING_PLANS.map((plan) => {
      const element = part(tag, name);
      element.dataset.plan = plan;
      return [plan, element];
    }),
  );
