/** The result of a match without an opponent: the total, then the bill with a tip for every penalty. */
import type { MatchResult } from '../../../modes/types';
import type { SavedResult } from '../../../progress/types';
import { makeBill, sumOf, type BillLine } from '../../logic/bill';
import { formatMoment, formatPoints } from '../../logic/format';
import { compareWithBest, nextStep } from '../../logic/verdict';
import { el } from '../../parts/dom';
import { LEVEL_NAMES } from '../../parts/settings';
import { tapeMeasure } from '../../parts/tape-measure';
import type { UiData } from '../../types';
import { advice, countOf, pointsCell } from './parts';
import type { ResultPage } from './index';

export function soloResult(
  { modes, robots }: UiData,
  result: MatchResult,
  best: SavedResult | null,
): ResultPage {
  const mode = modes.find((candidate) => candidate.id === result.modeId);
  const robot = robots.find((candidate) => candidate.id === result.robotId);
  const { score } = result;
  const lines = makeBill(score, result.log);
  const old = best?.total ?? null;
  const isBest = old !== null && score.total > old;
  const during = (line: BillLine): string =>
    line.times.map((time) => formatMoment(time, mode?.seconds ?? null)).join(', ');

  return {
    story: [
      el('h1', {}, mode?.title ?? result.modeId),
      el(
        'p',
        { class: 'played-with' },
        el('strong', {}, robot?.name ?? result.robotId),
        ` with ${LEVEL_NAMES[result.level]} help. A finished tree counts ${result.treeValue}.`,
      ),
      el(
        'p',
        { class: score.total < 0 ? 'total is-negative' : 'total' },
        el('strong', {}, formatPoints(score.total)),
        el('span', {}, 'points'),
      ),
      el('p', { class: isBest ? 'compare is-best' : 'compare' }, compareWithBest(score.total, old)),
      tapeMeasure(score.total, old, isBest ? 'Old best' : 'Best'),
      advice(nextStep(lines)),
    ],
    bill: [
      part('Points', lines.earned, 'No piece stood in a container.'),
      part('Penalties at the end', lines.end),
      part('Penalties during the match', lines.play, null, during),
      lines.costliest ? null : part('Penalties', [], 'None.'),
      el(
        'p',
        { class: 'sum' },
        el('span', {}, 'Total'),
        el('strong', {}, formatPoints(score.total)),
      ),
    ].filter((item) => item !== null),
  };
}

/** One part of the bill. Without lines it says so, or disappears when there is nothing to say. */
function part(
  title: string,
  lines: readonly BillLine[],
  none: string | null = null,
  when: ((line: BillLine) => string) | null = null,
): HTMLElement | null {
  if (lines.length === 0 && none === null) return null;
  return el(
    'section',
    { class: 'bill-part' },
    el('h2', {}, el('span', {}, title), pointsCell(sumOf(lines))),
    lines.length === 0 ? el('p', { class: 'none' }, none) : null,
    ...lines.map((line) =>
      el(
        'div',
        { class: 'bill-line' },
        el('strong', {}, line.rule.title),
        el('span', { class: 'bill-count' }, countOf(line)),
        pointsCell(line.sum),
        line.rule.tip
          ? el('p', {}, when ? el('b', {}, `${when(line)}. `) : null, line.rule.tip)
          : null,
      ),
    ),
  );
}
