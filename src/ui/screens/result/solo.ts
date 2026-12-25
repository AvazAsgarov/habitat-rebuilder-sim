/** The result of a match without an opponent: the total, what to try next, and the bill. */
import type { MatchResult } from '../../../modes/types';
import { formatPoints } from '../../logic/format';
import { withHelp } from '../../logic/names';
import { stepsDone } from '../../logic/path-words';
import { compareWithBest, isNewBest } from '../../logic/verdict';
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
  { best, saved, before, now, step }: AboutResult,
): ResultPage {
  const { score } = result;
  const bill = billOf(score, result.log);
  const isEmpty = [bill.earned, bill.end, bill.play].every((lines) => lines.length === 0);
  const isBest = isNewBest(score.total, best);
  // Whoever plays for a step gets no advice about the points, but may wonder about them. A match
  // without a penalty names them anyway.
  const isForStep = step ? step.skill.target.kind !== 'clean' : stepsDone(before, now) !== null;
  const cost = score.total < 0 && isForStep ? bill.costliest : null;

  return {
    title: [
      el('h1', { id: TITLE_ID }, modeTitle(data, result)),
      el(
        'p',
        { class: 'played-with' },
        el('strong', {}, robotName(data, result.robotId)),
        ` ${withHelp(result.level)}`,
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
      // A first result has nothing to stand next to.
      ...(best
        ? [
            el(
              'p',
              { class: isBest ? 'compare is-best' : 'compare' },
              compareWithBest(score.total, best),
            ),
            tapeMeasure(score.total, best.total, score.total > best.total ? 'Old best' : 'Best'),
          ]
        : []),
      hitsNote(result),
    ].filter((item) => item !== null),
    advice: nextStep(data, result, bill),
    bill: isEmpty ? null : billTable([bill], matchSeconds(data, result)),
  };
}
