/** The result of a drill: the one number it is about, the stars, the best run, and what to do better. */
import type { DrillResult, MatchResult, ModeDefinition } from '../../../modes/types';
import { compareRuns, targetText } from '../../logic/drill';
import { formatMeasure } from '../../logic/format';
import { pageKey } from '../../logic/key-names';
import { withHelp } from '../../logic/names';
import { countUp } from '../../parts/count-up';
import { el, reducedMotion } from '../../parts/dom';
import { keycaps } from '../../parts/keycaps';
import { starRow } from '../../parts/stars';
import type { AboutResult, UiData } from '../../types';
import { SCORE_ID, TITLE_ID, type ResultPage } from './page';
import { adviceSection, hitsNote, robotName, savedNote } from './parts';

/** Counting the number, and from one star to the next. The animations are in drill-result.css. */
const COUNT_MS = 900;
const STAR_MS = 250;

export function drillResult(
  data: UiData,
  result: MatchResult,
  { value, stars, because }: DrillResult,
  { title, drill }: ModeDefinition,
  { saved, bestRun }: AboutResult,
): ResultPage {
  const { robotId, level } = result;
  const { measure, targets } = drill!;
  const { unit } = measure;
  const next = [...targets(robotId)][stars];
  const verdict = bestRun && compareRuns(value, bestRun, measure);

  return {
    story: [
      el('h1', { id: TITLE_ID }, title),
      el(
        'p',
        { class: 'played-with' },
        el('strong', {}, robotName(data, robotId)),
        ` ${withHelp(level)}`,
      ),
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
      verdict && el('p', { class: verdict.isBest ? 'compare is-best' : 'compare' }, verdict.text),
      value === null ? null : el('p', { class: 'drill-tip' }, because),
      hitsNote(result),
      savedNote(saved),
      next === undefined
        ? adviceSection({
            title: 'All three stars',
            text: `Now beat ${formatMeasure(verdict?.toBeat ?? value!, unit)} ${unit}.`,
          })
        : adviceSection({ title: 'Next star', text: targetText(next, measure) }),
    ].filter((item) => item !== null),
    bill: null,
    takesMs: value === null || reducedMotion() ? 0 : COUNT_MS + (stars + 1) * STAR_MS,
    again: el('span', { class: 'again' }, 'Again', keycaps([pageKey('again')])),
  };
}
