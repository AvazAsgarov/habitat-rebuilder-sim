/** The result of a match without an opponent: the total, what to try next, and the bill. */
import type { MatchResult } from '../../../modes/types';
import { formatPoints } from '../../logic/format';
import { withHelp } from '../../logic/names';
import { compareWithBest } from '../../logic/verdict';
import { el } from '../../parts/dom';
import { tapeMeasure } from '../../parts/tape-measure';
import type { AboutResult, UiData } from '../../types';
import { billTable } from './bill-table';
import { SCORE_ID, TITLE_ID, type ResultPage } from './page';
import { billOf, contestOf, matchSeconds, nextStep, savedNote } from './parts';

export function soloResult(
  data: UiData,
  result: MatchResult,
  { best, saved }: AboutResult,
): ResultPage {
  const contest = contestOf(data, result);
  const { score } = result;
  const bill = billOf(score, result.log);
  const old = best?.total ?? null;
  const isBest = old !== null && score.total > old;

  return {
    story: [
      el('h1', { id: TITLE_ID }, contest.mode),
      el(
        'p',
        { class: 'played-with' },
        el('strong', {}, contest.robot),
        ` ${withHelp(result.level)}. A finished tree counts ${result.treeValue}.`,
      ),
      el(
        'p',
        { id: SCORE_ID, class: score.total < 0 ? 'total is-negative' : 'total' },
        el('strong', {}, formatPoints(score.total)),
        ' ',
        el('span', {}, 'points'),
      ),
      el(
        'p',
        { class: isBest ? 'compare is-best' : 'compare' },
        compareWithBest(score.total, best, contest),
      ),
      savedNote(saved),
      tapeMeasure(score.total, old, isBest ? 'Old best' : 'Best'),
      nextStep(data, result, bill),
    ].filter((item) => item !== null),
    bill: billTable([bill], matchSeconds(data, result)),
  };
}
