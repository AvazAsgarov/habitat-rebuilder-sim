/** The result of a drill: the one number it is about, the stars, the best run, and what to do better. */
import type { DrillResult, MatchResult, ModeDefinition } from '../../../modes/types';
import { compareRuns, nextStar } from '../../logic/drill';
import { formatMeasure } from '../../logic/format';
import { countUp } from '../../parts/count-up';
import { el } from '../../parts/dom';
import { starRow } from '../../parts/stars';
import type { AboutResult, UiData } from '../../types';
import { SCORE_ID, stampsMs, TITLE_ID, type ResultPage } from './page';
import { comparison, hitsNote, playedWith, savedNote } from './parts';

export function drillResult(
  data: UiData,
  result: MatchResult,
  { value, stars, because }: DrillResult,
  { title, drill }: ModeDefinition,
  { saved, bestRun }: AboutResult,
): ResultPage {
  const { measure } = drill!;
  const { unit } = measure;
  const verdict = bestRun && compareRuns(value, bestRun, measure);

  return {
    title: [el('h1', { id: TITLE_ID }, title), playedWith(data, result)],
    story: [
      el(
        'div',
        { id: SCORE_ID, class: 'drill-score' },
        // Without a number the reason is the news.
        value === null
          ? el('p', { class: 'drill-failed' }, because)
          : el(
              'p',
              { class: formatMeasure(value, unit).length > 5 ? 'total is-long' : 'total' },
              countUp(value, (number) => formatMeasure(number, unit)),
              ' ',
              el('span', {}, unit === 's' ? 'seconds' : 'mm'),
            ),
        starRow(stars, `${stars} of 3 stars`),
      ),
      verdict && comparison(verdict.text, verdict.isBest && 'is-best'),
      value === null ? null : el('p', { class: 'drill-tip' }, because),
      hitsNote(result),
      savedNote(saved),
    ],
    advice: nextStar(drill!, result, {
      stars,
      mostStars: bestRun?.mostStars ?? 0,
      toBeat: verdict?.toBeat ?? value ?? 0,
    }),
    bill: null,
    takesMs: value === null ? 0 : stampsMs(stars),
  };
}
