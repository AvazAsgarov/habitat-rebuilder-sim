/** The result of a drill about deciding: what was won, and what every choice would have brought. */
import { situationStars, type Situations } from '../../../modes';
import type { DrillResult, MatchResult, ModeDefinition } from '../../../modes/types';
import { robotName } from '../../logic/catalogue';
import { choiceLines, headlineOf } from '../../logic/decision';
import { formatChange } from '../../logic/format';
import { pageKey } from '../../logic/key-names';
import { withHelp } from '../../logic/names';
import { COUNT_MS, countUp } from '../../parts/count-up';
import { el, reducedMotion } from '../../parts/dom';
import { keycaps } from '../../parts/keycaps';
import { starRow } from '../../parts/stars';
import type { AboutResult, UiActions, UiData } from '../../types';
import { SCORE_ID, STAR_MS, TITLE_ID, type ResultPage } from './page';
import { hitsNote, savedNote } from './parts';

export function decisionResult(
  data: UiData,
  result: MatchResult,
  { value, stars, because }: DrillResult,
  { id, title, drill }: ModeDefinition,
  { saved, now }: AboutResult,
  actions: Pick<UiActions, 'playSituation'>,
): ResultPage {
  const situations = drill!.situations!;
  const { robotId, seed, level } = result;
  const own = value ?? 0;
  const lines = choiceLines(situations.explain(result), own);

  return {
    title: [
      el('h1', { id: TITLE_ID }, situations.of(seed).title),
      el(
        'p',
        { class: 'played-with' },
        `${title}. `,
        el('strong', {}, robotName(data, robotId)),
        ` ${withHelp(level)}`,
      ),
    ],
    story: [
      el(
        'div',
        { id: SCORE_ID, class: 'drill-score is-decision' },
        el(
          'p',
          { class: own < 0 ? 'total is-negative' : 'total' },
          countUp(own, inTens),
          ' ',
          el('span', {}, 'points'),
        ),
        starRow(stars, `${stars} of 3 stars`),
      ),
      el('p', { class: 'decision-head' }, headlineOf(stars, own)),
      el('p', { class: 'decision-why' }, because),
      el(
        'ol',
        { class: 'choices-made', 'aria-label': 'What each choice brings with this robot' },
        ...lines.map(({ title: name, points, isBest, isOwn }) =>
          el(
            'li',
            { class: isOwn ? 'is-own' : isBest ? 'is-best' : false },
            el('span', {}, name),
            el('strong', {}, formatChange(points)),
          ),
        ),
      ),
      hitsNote(result),
      savedNote(saved),
    ].filter((item) => item !== null),
    advice: null,
    bill: situationList(situations, seed, starsOf(situations, id, robotId, now), (chosen) =>
      actions.playSituation(chosen),
    ),
    billTitle: 'All situations',
    takesMs: reducedMotion() ? 0 : COUNT_MS + (stars + 1) * STAR_MS,
    again: el('span', { class: 'again' }, 'Again', keycaps([pageKey('back')])),
    next: { label: 'Next situation', start: () => actions.playSituation() },
  };
}

/** Points come in tens, also on the way up. */
const inTens = (points: number): string => formatChange(Math.round(points / 10) * 10);

const starsOf = (
  situations: Situations,
  modeId: string,
  robotId: string,
  { runs }: AboutResult['now'],
) => situationStars(situations, runs, { modeId, robotId });

function situationList(
  { prepared }: Situations,
  played: number,
  stars: ReturnType<typeof starsOf>,
  choose: (seed: number) => void,
): HTMLElement {
  return el(
    'ol',
    { class: 'situations' },
    ...prepared.map(({ title, seed }, i) => {
      const button = el(
        'button',
        { type: 'button', 'aria-current': seed === played ? 'true' : false },
        el('span', {}, title),
        starRow(stars[i]!, `${stars[i]} of 3 stars`),
      );
      button.addEventListener('click', () => choose(seed));
      return el('li', {}, button);
    }),
  );
}
