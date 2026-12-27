/** The best of every robot in every mode: points in a match, the number and the stars in a drill. */
import type { Measure } from '../../../modes';
import type { ModeDefinition } from '../../../modes/types';
import { bestResult, isForTwo, isOutdated, type BestRun } from '../../../progress';
import type { SavedResult } from '../../../progress/types';
import { drillRecord, starSum } from '../../logic/drill-record';
import { formatMeasure, formatPoints } from '../../logic/format';
import { conditionsOf } from '../../logic/names';
import { el } from '../../parts/dom';
import { starRow } from '../../parts/stars';
import type { UiData } from '../../types';
import type { HomeState } from './state';

export function createBests({ modes, robots }: UiData) {
  const body = el('tbody', {});
  const table = el(
    'table',
    { class: 'bests' },
    headRow('Mode', ...robots.map((robot) => robot.name)),
    body,
  );
  const none = el('p', { class: 'no-best' });
  const onlyFor = el('p', { class: 'only-for' });

  function cellsOf(mode: ModeDefinition, { results, runs, settings }: HomeState) {
    const { drill, id: modeId } = mode;
    return robots.map(({ id: robotId }) => {
      if (drill) {
        const run = drillRecord(runs, modeId, robotId);
        if (run && drill.situations) {
          return starsCell(starSum(drill.situations, runs, { modeId, robotId }));
        }
        return run && runCell(run, drill.measure.unit);
      }
      const best = bestResult(results, { modeId, robotId, treeValue: settings.treeValue });
      return best && scoreCell(best);
    });
  }

  return {
    element: el('div', {}, onlyFor, table, none),
    show(state: HomeState) {
      const rows = modes.flatMap((mode) => {
        const cells = cellsOf(mode, state);
        if (cells.every((cell) => cell === null)) return [];
        const shown = cells.map((cell) => cell ?? el('td', { class: 'not-yet' }, 'Not yet'));
        return el('tr', {}, el('th', { scope: 'row' }, mode.title), ...shown);
      });
      body.replaceChildren(...rows);
      table.hidden = rows.length === 0;
      none.hidden = rows.length > 0;
      const { results } = state;
      const { treeValue } = state.settings;
      none.textContent =
        results.length > 0 && results.every(isForTwo)
          ? 'Only matches that you play alone count here.'
          : `No match yet with ${treeValue} points for a finished tree.`;
      onlyFor.textContent = `Only matches with ${treeValue} points for a finished tree.`;
      onlyFor.hidden =
        rows.length === 0 ||
        results.every((result) => result.drill || result.treeValue === treeValue);
    },
  };
}

export const headRow = (...titles: string[]): HTMLElement =>
  el('thead', {}, el('tr', {}, ...titles.map((title) => el('th', { scope: 'col' }, title))));

const scoreCell = (best: SavedResult): HTMLElement =>
  el(
    'td',
    {},
    el('strong', { class: 'total-cell' }, formatPoints(best.total)),
    el('small', {}, conditionsOf(best)),
  );

const starsCell = (stars: string): HTMLElement =>
  el('td', {}, el('strong', { class: 'total-cell' }, stars));

/** Numbers of an older version cannot be compared with those of today, so its name is there. */
const runCell = (run: BestRun, unit: Measure['unit']): HTMLElement =>
  el(
    'td',
    {},
    starRow(run.stars, `${run.stars} of 3 stars`),
    el('strong', { class: 'total-cell' }, `${formatMeasure(run.value, unit)} ${unit}`),
    el('small', {}, conditionsOf(run)),
    isOutdated(run) ? el('small', {}, `version ${run.version}`) : null,
  );
