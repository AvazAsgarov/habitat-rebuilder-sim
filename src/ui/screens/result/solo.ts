/** The result of a match without an opponent: the total, what to try next, and the bill. */
import type { MatchResult } from '../../../modes/types';
import { formatCount } from '../../logic/format';
import { withHelp } from '../../logic/names';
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
  { best, saved }: AboutResult,
): ResultPage {
  const { score } = result;
  const bill = billOf(score, result.log);
  const isEmpty = [bill.earned, bill.end, bill.play].every((lines) => lines.length === 0);
  const { rewinds } = result;
  const isBest = rewinds === 0 && isNewBest(score.total, best);

  return {
    story: [
      el('h1', { id: TITLE_ID }, modeTitle(data, result)),
      el(
        'p',
        { class: 'played-with' },
        el('strong', {}, robotName(data, result.robotId)),
        ` ${withHelp(result.level)}${rewinds > 0 ? ` and ${formatCount(rewinds, 'rewind')}` : ''}`,
      ),
      el(
        'p',
        { id: SCORE_ID, class: score.total < 0 ? 'total is-negative' : 'total' },
        countUp(score.total),
        ' ',
        el('span', {}, 'points'),
      ),
      savedNote(saved),
      // A first result has nothing to stand next to.
      ...(best
        ? [
            el(
              'p',
              { class: isBest ? 'compare is-best' : 'compare' },
              rewinds > 0 ? practiceNote(best) : compareWithBest(score.total, best),
            ),
            tapeMeasure(score.total, best.total, isBest ? 'Old best' : 'Best'),
          ]
        : []),
      hitsNote(result),
    ].filter((item) => item !== null),
    advice: nextStep(data, result, bill),
    bill: isEmpty ? null : billTable([bill], matchSeconds(data, result)),
  };
}
