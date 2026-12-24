/** The result of a match without an opponent: the total, then the bill with a tip for every penalty. */
import type { MatchResult } from '../../../modes/types';
import { sumOf, type BillLine } from '../../logic/bill';
import { formatMoment, formatPoints } from '../../logic/format';
import { withHelp } from '../../logic/names';
import { compareWithBest, nextStep } from '../../logic/verdict';
import { el } from '../../parts/dom';
import { tapeMeasure } from '../../parts/tape-measure';
import type { AboutResult, UiData } from '../../types';
import { advice, billOf, contestOf, countOf, pointsCell, savedNote } from './parts';
import type { ResultPage } from './index';

/** True for an empty container as well as for a lonely cone or a tree still in the claw. */
const NOTHING =
  'Nothing counted. A tree starts with a block on the container floor, let go by the robot.';

export function soloResult(
  data: UiData,
  result: MatchResult,
  { best, saved }: AboutResult,
): ResultPage {
  const seconds = data.modes.find(({ id }) => id === result.modeId)?.seconds ?? null;
  const contest = contestOf(data, result);
  const { score } = result;
  const lines = billOf(score, result.log);
  const old = best?.total ?? null;
  const isBest = old !== null && score.total > old;
  const during = (line: BillLine): string =>
    line.times.map((time) => formatMoment(time, seconds)).join(', ');

  return {
    story: [
      el('h1', {}, contest.mode),
      el(
        'p',
        { class: 'played-with' },
        el('strong', {}, contest.robot),
        ` ${withHelp(result.level)}. A finished tree counts ${result.treeValue}.`,
      ),
      el(
        'p',
        { class: score.total < 0 ? 'total is-negative' : 'total' },
        el('strong', {}, formatPoints(score.total)),
        el('span', {}, 'points'),
      ),
      el(
        'p',
        { class: isBest ? 'compare is-best' : 'compare' },
        compareWithBest(score.total, best, contest),
      ),
      savedNote(saved),
      tapeMeasure(score.total, old, isBest ? 'Old best' : 'Best'),
      advice(nextStep(lines)),
    ].filter((item) => item !== null),
    bill: [
      part('Points', lines.earned, NOTHING),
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
