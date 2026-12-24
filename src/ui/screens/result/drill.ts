/** The result of a drill: the one number it is about, the stars, and what to do better. */
import type { Measure, Stars } from '../../../modes';
import type { DrillResult, MatchResult, ModeDefinition } from '../../../modes/types';
import { formatMeasure } from '../../logic/format';
import { withHelp } from '../../logic/names';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import type { AboutResult, UiData } from '../../types';
import { SCORE_ID, TITLE_ID, type ResultPage } from './page';
import { robotName, savedNote } from './parts';

export function drillResult(
  data: UiData,
  { robotId, level }: MatchResult,
  { value, stars, because }: DrillResult,
  { title, drill }: ModeDefinition,
  { saved }: AboutResult,
): ResultPage {
  const { measure, targets } = drill!;
  const steps: readonly number[] = targets(robotId);
  const next = steps[stars];

  return {
    story: [
      el('h1', { id: TITLE_ID }, title),
      el(
        'p',
        { class: 'played-with' },
        el('strong', {}, robotName(data, robotId)),
        ` ${withHelp(level)}.`,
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
      savedNote(saved),
      next === undefined
        ? null
        : el(
            'section',
            { class: 'next-step' },
            el('h2', {}, 'Next star'),
            el('p', {}, `${measure.label}: ${target(next, measure)}`),
          ),
    ].filter((item) => item !== null),
    bill: starTable(measure, steps, stars),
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

/** What each star asks for, the hardest first. */
const starTable = (measure: Measure, steps: readonly number[], stars: Stars): HTMLElement =>
  el(
    'table',
    { class: 'bill star-table' },
    el(
      'tbody',
      {},
      el(
        'tr',
        { class: 'bill-head' },
        el('th', { scope: 'row' }, 'Stars'),
        el('td', {}, measure.label),
      ),
      ...steps
        .map((value, i) =>
          el(
            'tr',
            { class: i < stars ? 'is-reached' : '' },
            el('th', { scope: 'row' }, starRow(i + 1)),
            el('td', {}, target(value, measure)),
          ),
        )
        .reverse(),
    ),
  );
