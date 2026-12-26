/** The result of a match without an opponent: the total, what to try next, and the bill. */
import type { MatchResult } from '../../../modes/types';
import { lostToRewinds } from '../../../progress';
import type { PenaltyId } from '../../../spec/rules';
import { ORDERS } from '../../logic/advice';
import { formatCount, formatPoints } from '../../logic/format';
import { withHelp } from '../../logic/names';
import { stepsDone } from '../../logic/path-words';
import { compareWithBest, isNewBest, practiceNote } from '../../logic/verdict';
import { countUp } from '../../parts/count-up';
import { el } from '../../parts/dom';
import { tapeMeasure } from '../../parts/tape-measure';
import type { AboutResult, UiData } from '../../types';
import { billTable } from './bill-table';
import { crewSection, swapOffer } from './crew';
import { SCORE_ID, TITLE_ID, type ResultPage } from './page';
import {
  billOf,
  buttonFor,
  hitsNote,
  matchSeconds,
  modeTitle,
  nextStep,
  robotName,
  savedNote,
} from './parts';

export function soloResult(
  data: UiData,
  result: MatchResult,
  { best, saved, before, now, step, settings }: AboutResult,
): ResultPage {
  const { score } = result;
  const bill = billOf(score, result.log);
  const isEmpty = [bill.earned, bill.end, bill.play].every((lines) => lines.length === 0);
  const { rewinds } = result;
  const isBest = rewinds === 0 && isNewBest(score.total, best);
  const lost = lostToRewinds(now);
  // The step of this match is told below, see missing.ts.
  const others = lost.filter((skill) => skill !== step?.skill).map(({ title }) => title);
  // A first result has nothing to stand next to, but going back always has its price.
  const verdict =
    rewinds > 0 ? practiceNote(best, others) : best && compareWithBest(score.total, best);
  const look = rewinds > 0 ? 'compare is-practice' : isBest ? 'compare is-best' : 'compare';
  // The step is what comes next, and the sentence above names it.
  const advice = lost.length > 0 || result.crew ? null : nextStep(data, result, bill);
  const { costliest } = bill;
  const isTold =
    step !== null
      ? step.skill.target.kind === 'clean'
      : advice?.title === (costliest && ORDERS[costliest.rule.id as PenaltyId]);
  // Whoever plays for a step may wonder about the points. A match without a penalty names them anyway.
  const isForStep = step !== null || stepsDone(before, now) !== null;
  const cost = score.total < 0 && isForStep && !isTold ? costliest : null;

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
      result.crew ? crewSection(bill) : null,
      hitsNote(result),
    ].filter((item) => item !== null),
    advice,
    bill: isEmpty
      ? null
      : billTable([{ bill, side: 'you', team: result.team }], matchSeconds(data, result)),
    other: result.crew ? swapOffer(settings) : advice ? buttonFor(advice) : undefined,
  };
}
