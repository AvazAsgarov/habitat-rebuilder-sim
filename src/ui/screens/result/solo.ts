/** The result of a match without an opponent: the total, what to try next, and the bill. */
import type { MatchResult } from '../../../modes/types';
import { lostToRewinds } from '../../../progress';
import type { PenaltyId } from '../../../spec/rules';
import { ORDERS } from '../../logic/advice';
import { modeTitle } from '../../logic/catalogue';
import { formatPoints } from '../../logic/format';
import { stepsDone } from '../../logic/path-words';
import { lossOf } from '../../logic/bill';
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
  comparison,
  hitsNote,
  matchSeconds,
  nextStep,
  playedWith,
  savedNote,
} from './parts';

export function soloResult(data: UiData, result: MatchResult, about: AboutResult): ResultPage {
  const { best, saved, before, now, step, settings } = about;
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
  const look = rewinds > 0 ? 'is-practice' : isBest && 'is-best';
  // The step is what comes next, and the sentence above names it.
  const advice = lost.length > 0 || result.crew ? null : nextStep(data, result, bill, about);
  const { costliest } = bill;
  const loss = lossOf(bill);
  const isTold =
    step !== null
      ? step.skill.target.kind === 'clean'
      : advice?.title === (costliest && ORDERS[costliest.rule.id as PenaltyId]);
  // Whoever plays for a step may wonder about the points. A match without a penalty names them anyway.
  const isForStep = step !== null || stepsDone(before, now) !== null;
  const cost = score.total < 0 && isForStep && !isTold ? costliest : null;

  return {
    title: [el('h1', { id: TITLE_ID }, modeTitle(data, result.modeId)), playedWith(data, result)],
    isStepFirst: true,
    story: [
      el(
        'p',
        { id: SCORE_ID, class: score.total < 0 ? 'total is-negative' : 'total' },
        countUp(score.total),
        ' ',
        el('span', {}, 'points'),
        // The score alone would hide how much was built, and how much of it was given away.
        ' ',
        loss < 0 ? el('small', {}, `${score.earned} earned, ${-loss} lost`) : null,
      ),
      cost && el('p', { class: 'cost' }, `${cost.rule.title}: ${formatPoints(cost.sum)}`),
      savedNote(saved),
      verdict ? comparison(verdict, look) : null,
      best && tapeMeasure(score.total, best.total, isBest ? 'Old best' : 'Best'),
      result.crew ? crewSection(bill) : null,
      hitsNote(result),
    ],
    advice,
    bill: isEmpty
      ? null
      : billTable([{ bill, side: 'you', team: result.team }], matchSeconds(data, result)),
    other: result.crew ? swapOffer(settings) : advice ? buttonFor(advice) : undefined,
  };
}
