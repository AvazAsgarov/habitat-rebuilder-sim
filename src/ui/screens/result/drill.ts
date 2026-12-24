/** The result of a drill: the one number it is about, the stars, and what to do better. */
import type { Measure } from '../../../modes';
import type { DrillResult, MatchResult, ModeDefinition } from '../../../modes/types';
import { formatMeasure } from '../../logic/format';
import { withHelp } from '../../logic/names';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import type { AboutResult, UiData } from '../../types';
import { SCORE_ID, TITLE_ID, type ResultPage } from './page';
import { adviceSection, hitsNote, robotName, savedNote } from './parts';

export function drillResult(
  data: UiData,
  result: MatchResult,
  { value, stars, because }: DrillResult,
  { title, drill }: ModeDefinition,
  { saved }: AboutResult,
): ResultPage {
  const { robotId, level } = result;
  const { measure, targets } = drill!;
  const next = [...targets(robotId)][stars];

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
        { id: SCORE_ID },
        value === null
          ? null
          : el(
              'p',
              { class: 'total' },
              el('strong', {}, formatMeasure(value, measure.unit)),
              ' ',
              el('span', {}, measure.unit === 's' ? 'seconds' : 'mm'),
            ),
        starRow(stars),
      ),
      el('p', { class: 'compare' }, because),
      hitsNote(result),
      savedNote(saved),
      next === undefined
        ? adviceSection({ title: 'All three stars', text: 'Now beat yourself.' })
        : adviceSection({ title: 'Next star', text: `${measure.label}: ${target(next, measure)}` }),
    ].filter((item) => item !== null),
    bill: null,
  };
}

const target = (value: number, { unit, better }: Measure): string =>
  `${value} ${unit} or ${better === 'lower' ? 'less' : 'more'}`;

const starRow = (stars: number): HTMLElement =>
  el(
    'span',
    { class: 'stars', role: 'img', 'aria-label': `${stars} of 3 stars` },
    ...[1, 2, 3].map((star) =>
      el('span', { class: star <= stars ? 'is-earned' : '' }, icon('star')),
    ),
  );
