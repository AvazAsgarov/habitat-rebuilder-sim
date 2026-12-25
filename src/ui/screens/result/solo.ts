/** The result of a match without an opponent: the total, what to try next, and the bill. */
import type { MatchResult } from '../../../modes/types';
import { lostToRewinds } from '../../../progress';
import { formatCount, formatPoints } from '../../logic/format';
import { withHelp } from '../../logic/names';
import { stepsDone } from '../../logic/path-words';
import { compareWithBest, isNewBest, practiceNote } from '../../logic/verdict';
import { countUp } from '../../parts/count-up';
import { el } from '../../parts/dom';
import { tapeMeasure } from '../../parts/tape-measure';
import type { AboutResult, UiData } from '../../types';
import { billTable } from './bill-table';
import { SCORE_ID, TITLE_ID, type ResultPage } from './page';
import { billOf, hitsNote, matchSeconds, modeTitle, nextStep, robotName, savedNote } from './parts';

export function soloResult(
  data: UiData,
  result: MatchResult,
  { best, saved, before, now }: AboutResult,
): ResultPage {
  const { score } = result;
  const bill = billOf(score, result.log);
  const isEmpty = [bill.earned, bill.end, bill.play].every((lines) => lines.length === 0);
  const { rewinds } = result;
  const isBest = rewinds === 0 && isNewBest(score.total, best);
  const lost = lostToRewinds(now).map(({ title }) => title);
  // A first result has nothing to stand next to, but going back always has its price.
  const verdict =
    rewinds > 0 ? practiceNote(best, lost) : best && compareWithBest(score.total, best);
  const look = rewinds > 0 ? 'compare is-practice' : isBest ? 'compare is-best' : 'compare';
  // Whoever has just done what the path asks for gets no advice, but may wonder about the points.
  const cost = score.total < 0 && stepsDone(before, now) ? bill.costliest : null;

  return {
    title: [
      el('h1', { id: TITLE_ID }, modeTitle(data, result)),
      el(
        'p',
        { class: 'played-with' },
        el('strong', {}, robotName(data, result.robotId)),
        ` ${withHelp(result.level)}${rewinds > 0 ? ` and ${formatCount(rewinds, 'rewind')}` : ''}`,
      ),
    ],
    isStepFirst: true,
    story: [
      el(
        'p',
        { id: SCORE_ID, class: score.total < 0 ? 'total is-negative' : 'total' },
        countUp(score.total),
        ' ',
        el('span', {}, 'points'),
      ),
      cost && el('p', { class: 'cost' }, `${cost.rule.title}: ${formatPoints(cost.sum)}`),
      savedNote(saved),
      verdict === null ? null : el('p', { class: look }, verdict),
      best && tapeMeasure(score.total, best.total, isBest ? 'Old best' : 'Best'),
      hitsNote(result),
    ].filter((item) => item !== null),
    // The step is what comes next, and the sentence above names it.
    advice: lost.length > 0 ? null : nextStep(data, result, bill),
    bill: isEmpty ? null : billTable([bill], matchSeconds(data, result)),
  };
}
