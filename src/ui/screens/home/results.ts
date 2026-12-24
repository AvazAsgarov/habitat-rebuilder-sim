/** The results page: the best score of every robot in every mode, and the last matches. */
import { bestResult } from '../../../progress';
import type { SavedResult, Settings } from '../../../progress/types';
import { formatDate, formatPoints } from '../../logic/format';
import { duelLine } from '../../logic/record';
import { el } from '../../parts/dom';
import { SKILL_NAMES } from '../../parts/opponent-choice';
import { LEVEL_NAMES } from '../../parts/settings';
import type { UiData } from '../../types';

const SHOWN_RESULTS = 7;

export function createResultList({ modes, robots }: UiData, clear: () => void) {
  const bests = el('tbody', {});
  const bestTable = el(
    'table',
    { class: 'bests' },
    headRow('Mode', ...robots.map((robot) => robot.name)),
    bests,
  );
  const noBest = el('p', { class: 'no-best' });
  const rows = el('tbody', {});
  const more = el('p', { class: 'more' });
  const filled = el(
    'div',
    { class: 'filled' },
    el('h2', {}, 'Best scores'),
    bestTable,
    noBest,
    el('h2', {}, 'Last matches'),
    el(
      'table',
      { class: 'matches' },
      headRow('When', 'Match', 'Trees', 'Penalties', 'Score'),
      rows,
    ),
    more,
  );
  const empty = el(
    'p',
    { class: 'empty' },
    'No results yet. Play a match, then end it or let the clock run out: your score appears here.',
  );
  const remove = createRemove(clear);

  const modeName = (id: string): string => modes.find((mode) => mode.id === id)?.title ?? id;
  const robotName = (id: string): string =>
    robots.find((robot) => robot.id === id)?.name ?? 'Retired robot';

  /** How a match against a bot ended, with the bot's robot when it was another one. */
  function duel({ robotId, total, opponent }: SavedResult): HTMLElement | null {
    if (!opponent) return null;
    const other = opponent.robotId === robotId ? '' : ` (${robotName(opponent.robotId)})`;
    return el(
      'span',
      {},
      duelLine(total, opponent.total, `${SKILL_NAMES[opponent.skill]}${other}`),
    );
  }

  const matchRow = (result: SavedResult): HTMLElement =>
    el(
      'tr',
      {},
      el('td', {}, formatDate(result.date)),
      el(
        'td',
        {},
        el('strong', {}, robotName(result.robotId)),
        el('span', {}, `${modeName(result.modeId)}, ${LEVEL_NAMES[result.level]}`),
        duel(result),
      ),
      el('td', {}, String(result.trees)),
      el('td', { class: result.penalties < 0 ? 'loss' : false }, formatPoints(result.penalties)),
      el('td', { class: 'total-cell' }, formatPoints(result.total)),
    );

  return {
    element: el(
      'div',
      { class: 'results' },
      el('div', { class: 'scroll' }, filled, empty),
      remove.element,
    ),
    show(results: readonly SavedResult[], { treeValue }: Settings) {
      const none = results.length === 0;
      filled.hidden = none;
      empty.hidden = !none;
      remove.reset(none);
      const played = modes.flatMap((mode) => {
        const scores = robots.map(
          (robot) => bestResult(results, { modeId: mode.id, robotId: robot.id, treeValue })?.total,
        );
        return scores.some((score) => score !== undefined) ? { mode, scores } : [];
      });
      bests.replaceChildren(
        ...played.map(({ mode, scores }) =>
          el('tr', {}, el('th', { scope: 'row' }, mode.title), ...scores.map(scoreCell)),
        ),
      );
      bestTable.hidden = played.length === 0;
      noBest.hidden = played.length > 0;
      noBest.textContent = `No match yet with ${treeValue} points for a finished tree.`;
      rows.replaceChildren(...results.slice(0, SHOWN_RESULTS).map(matchRow));
      more.textContent =
        results.length > SHOWN_RESULTS
          ? `The last ${SHOWN_RESULTS} of ${results.length} matches.`
          : '';
    },
  };
}

const headRow = (...titles: string[]): HTMLElement =>
  el('thead', {}, el('tr', {}, ...titles.map((title) => el('th', { scope: 'col' }, title))));

const scoreCell = (score: number | undefined): HTMLElement =>
  score === undefined
    ? el('td', { class: 'not-yet' }, 'Not yet')
    : el('td', { class: 'total-cell' }, formatPoints(score));

/** Deleting asks once, in place. */
function createRemove(clear: () => void) {
  const ask = el('button', { type: 'button', class: 'button' }, 'Delete all results');
  const yes = el('button', { type: 'button', class: 'button button-danger' }, 'Yes, delete');
  const no = el('button', { type: 'button', class: 'button' }, 'No, keep them');
  const question = el('p', {}, el('span', {}, 'Delete every result on this computer?'), yes, no);
  const asking = (on: boolean): void => {
    ask.hidden = on;
    question.hidden = !on;
  };
  const element = el('div', { class: 'remove' }, ask, question);
  ask.addEventListener('click', () => {
    asking(true);
    no.focus();
  });
  no.addEventListener('click', () => {
    asking(false);
    ask.focus();
  });
  yes.addEventListener('click', clear);
  return {
    element,
    reset(hidden: boolean) {
      element.hidden = hidden;
      asking(false);
    },
  };
}
