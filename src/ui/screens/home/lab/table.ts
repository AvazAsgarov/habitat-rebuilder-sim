/** The three plans, and what each would have if the match ended at the chosen second. */
import { BUILDING_PLANS, type BuildingPlan } from '../../../../control/bot';
import type { CurvePoint } from '../../../../modes/lab';
import type { RobotDefinition } from '../../../../robots/types';
import { MATCH_SECONDS } from '../../../../spec/rules';
import { formatPlayed, formatPoints } from '../../../logic/format';
import { PLAN_NAMES, planNote } from '../../../logic/plan-words';
import { el, liveText } from '../../../parts/dom';
import { planMark } from '../../../parts/plan-mark';

export interface TableData {
  readonly curves: ReadonlyMap<BuildingPlan, readonly CurvePoint[]>;
  readonly at: number;
  readonly robot: RobotDefinition;
  readonly watchable: readonly BuildingPlan[];
}

export interface TableActions {
  watch(plan: BuildingPlan, at: number): void;
  /** The mouse or the focus is on this row, or on none. */
  point(plan: BuildingPlan | null): void;
}

const COLUMNS: readonly [name: string, value: (point: CurvePoint) => string][] = [
  ['Points', ({ middle }) => formatPoints(Math.round(middle))],
  ['Trees', ({ trees }) => String(trees)],
  ['No cone', ({ unfinished }) => String(unfinished)],
  ['Penalties', ({ penalties }) => formatPoints(Math.round(penalties))],
];

export function createPlanTable(actions: TableActions) {
  const title = el('caption', {});
  const setTitle = liveText(title);
  let at = MATCH_SECONDS;
  const rows = BUILDING_PLANS.map((plan) => {
    const cells = COLUMNS.map(() => el('td', {}));
    const texts = cells.map(liveText);
    const note = el('p', {});
    const setNote = liveText(note);
    const from = el('span', {});
    const setFrom = liveText(from);
    const watch = el('button', { type: 'button', class: 'button' }, 'Watch', from);
    watch.addEventListener('click', () => actions.watch(plan, at));
    const element = el(
      'tr',
      { 'data-plan': plan },
      el(
        'th',
        { scope: 'row' },
        el(
          'div',
          { class: 'plan-name' },
          planMark(plan),
          el('div', {}, el('strong', {}, PLAN_NAMES[plan]), note),
        ),
      ),
      ...cells,
      el('td', { class: 'plan-watch' }, watch),
    );
    element.addEventListener('pointerenter', () => actions.point(plan));
    element.addEventListener('pointerleave', () => actions.point(null));
    element.addEventListener('focusin', () => actions.point(plan));
    element.addEventListener('focusout', () => actions.point(null));
    return { plan, element, texts, setNote, watch, setFrom };
  });

  return {
    element: el(
      'table',
      { class: 'plan-table' },
      title,
      el(
        'thead',
        {},
        el(
          'tr',
          {},
          el('th', { scope: 'col' }, el('span', { class: 'only-spoken' }, 'Plan')),
          ...COLUMNS.map(([name]) => el('th', { scope: 'col' }, name)),
          el('td', {}),
        ),
      ),
      el('tbody', {}, ...rows.map(({ element }) => element)),
    ),
    show(data: TableData): void {
      ({ at } = data);
      const isEnd = at === MATCH_SECONDS;
      setTitle(isEnd ? 'At the end of the match' : `If the match ended after ${formatPlayed(at)}`);
      for (const { plan, texts, setNote, watch, setFrom } of rows) {
        setNote(planNote(plan, data.robot));
        const point = data.curves.get(plan)?.[at];
        COLUMNS.forEach(([, value], i) => texts[i]!(point ? value(point) : '\u2013'));
        // The place stays free, so that nothing moves when the matches are over.
        watch.classList.toggle('is-away', !data.watchable.includes(plan));
        // The replay counts the time that is left, so a number here would not be the one there.
        const start = isEnd ? '' : ' from here';
        setFrom(start);
        watch.setAttribute('aria-label', `Watch ${PLAN_NAMES[plan].toLowerCase()}${start}`);
      }
    },
  };
}
