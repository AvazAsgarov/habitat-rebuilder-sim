/** The five matches of a tournament from left to right: who comes, and what came out. */
import { rivalOf, type Round, type Tournament } from '../../modes/tournament';
import { formatPoints } from '../logic/format';
import { SKILL_NAMES } from '../logic/names';
import { endingOf } from '../logic/tournament-words';
import { el } from './dom';
import { emblem } from './emblem';

/** `robotName`: a name for the id of a robot. `next` is null when all are played. */
export function roundList(
  { rounds }: Tournament,
  next: number | null,
  robotName: (robotId: string) => string,
): HTMLElement {
  const isOver = next === null;
  return el(
    'ol',
    { class: isOver ? 'rounds is-over' : 'rounds', 'aria-label': 'Matches' },
    ...rounds.map((round, index) => {
      const { name, robotId, skill } = rivalOf(round.rival)!;
      const { result } = round;
      const state = result ? 'is-played' : index === next ? 'is-next' : '';
      return el(
        'li',
        {
          class: `round ${state}`,
          'data-ending': result ? endingOf(result) : undefined,
          'aria-current': index === next && 'step',
        },
        el('span', { class: 'round-number', 'aria-hidden': 'true' }, String(index + 1)),
        emblem(round.rival),
        el('strong', {}, name),
        el('small', {}, robotName(robotId)),
        result ? score(result) : el('p', { class: 'round-skill' }, SKILL_NAMES[skill]),
      );
    }),
    isOver ? chart(rounds.flatMap(({ result }) => result ?? [])) : null,
  );
}

function score(result: NonNullable<Round['result']>): HTMLElement {
  return el(
    'p',
    { class: 'round-score' },
    el('b', {}, formatPoints(result.points)),
    el('span', {}, ` to ${formatPoints(result.rivalPoints)}`),
    el('em', {}, endingOf(result)),
  );
}

/** The own points of every match as columns on one scale, with their average across them. */
function chart(results: readonly { readonly points: number }[]): HTMLElement {
  const points = results.map((result) => result.points);
  const [low, high] = [Math.min(0, ...points), Math.max(0, ...points)];
  const share = (value: number): number => (100 * value) / (high - low || 1);
  const place = (value: number): string => `${share(value - low).toFixed(1)}%`;
  const average = points.reduce((sum, one) => sum + one, 0) / points.length;
  // Above a line near the top there is no room for its words.
  const isHigh = share(average - low) > 70;
  return el(
    'li',
    { class: 'round-chart', 'aria-hidden': 'true' },
    ...points.map((one) =>
      el('i', {
        class: one < 0 ? 'is-loss' : '',
        style: `bottom: ${place(Math.min(0, one))}; height: ${Math.abs(share(one)).toFixed(1)}%`,
      }),
    ),
    el(
      'b',
      { class: isHigh && 'is-high', style: `bottom: ${place(average)}` },
      el('span', {}, `Average ${formatPoints(Math.round(average))}`),
    ),
  );
}
