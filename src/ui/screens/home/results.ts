/** The results page: the best score of every robot in every mode, and the last matches. */
import { bestResult } from '../../../progress';
import type { SavedResult, Settings } from '../../../progress/types';
import type { TreeValue } from '../../../spec/rules';
import { formatDate, formatPoints } from '../../logic/format';
import { LEVEL_NAMES, speedName } from '../../logic/names';
import { duelLine } from '../../logic/record';
import { el } from '../../parts/dom';
import { SKILL_NAMES } from '../../parts/opponent-choice';
import type { UiData } from '../../types';

/** What fits next to the best scores without scrolling. */
const SHOWN_AT_FIRST = 7;

export function createResultList({ modes, robots }: UiData, clear: () => void) {
  const bests = el('tbody', {});
  const bestTable = el(
    'table',
    { class: 'bests' },
    headRow('Mode', ...robots.map((robot) => robot.name)),
    bests,
  );
  const noBest = el('p', { class: 'no-best' });
  const onlyFor = el('p', { class: 'only-for' });
  const rows = el('tbody', {});
  let all = false;
  let last: readonly SavedResult[] = [];
  let countsFor: TreeValue = 140;
  const more = el('button', { type: 'button', class: 'link-button' });
  more.addEventListener('click', () => {
    all = !all;
    listMatches();
  });
  const filled = el(
    'div',
    { class: 'filled' },
    el('h2', {}, 'Best scores'),
    onlyFor,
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
    { class: 'empty', tabindex: -1 },
    'No results yet. Finish a match to see your score here.',
  );
  const remove = createRemove(() => {
    clear();
    // The button that had the focus is gone; what is there instead gets it.
    empty.focus();
  });

  const modeName = (id: string): string => modes.find((mode) => mode.id === id)?.title ?? id;
  const robotName = (id: string): string =>
    robots.find((robot) => robot.id === id)?.name ?? 'Retired robot';

  /** How a match against a bot ended, with the bot's robot when it was another one. */
  function duel({ opponent, ...own }: SavedResult): HTMLElement | null {
    if (!opponent) return null;
    const other = opponent.robotId === own.robotId ? '' : ` (${robotName(opponent.robotId)})`;
    const name = `${SKILL_NAMES[opponent.skill]}${other}`;
    return el('span', {}, duelLine({ ...own, opponent }, name));
  }

  /** Says when a tree gave other points than now: such a score is missing in the table above. */
  const conditions = ({ modeId, level, pace, treeValue }: SavedResult): string => {
    const words = `${modeName(modeId)}, ${LEVEL_NAMES[level]}, ${speedName(pace)}`;
    return treeValue === countsFor ? words : `${words}, ${treeValue}\u00a0per\u00a0tree`;
  };

  const matchRow = (result: SavedResult): HTMLElement =>
    el(
      'tr',
      {},
      el('td', {}, formatDate(result.date)),
      el(
        'td',
        {},
        el('strong', {}, robotName(result.robotId)),
        el('span', {}, conditions(result)),
        duel(result),
      ),
      el('td', {}, String(result.trees)),
      el('td', { class: result.penalties < 0 ? 'loss' : false }, formatPoints(result.penalties)),
      el('td', { class: 'total-cell' }, formatPoints(result.total)),
    );

  function listMatches(): void {
    rows.replaceChildren(...last.slice(0, all ? undefined : SHOWN_AT_FIRST).map(matchRow));
    more.hidden = last.length <= SHOWN_AT_FIRST;
    more.textContent = all
      ? `Show only the last ${SHOWN_AT_FIRST}`
      : `Show all ${last.length} matches`;
  }

  return {
    /** Whoever leaves the page has not said yes. */
    stopAsking: remove.stopAsking,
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
      remove.show(!none);
      const played = modes.flatMap((mode) => {
        const scores = robots.map((robot) =>
          bestResult(results, { modeId: mode.id, robotId: robot.id, treeValue }),
        );
        return scores.some((score) => score) ? { mode, scores } : [];
      });
      bests.replaceChildren(
        ...played.map(({ mode, scores }) =>
          el('tr', {}, el('th', { scope: 'row' }, mode.title), ...scores.map(scoreCell)),
        ),
      );
      bestTable.hidden = played.length === 0;
      noBest.hidden = played.length > 0;
      noBest.textContent = `No match yet with ${treeValue} points for a finished tree.`;
      onlyFor.textContent = `Only matches with ${treeValue} points for a finished tree.`;
      onlyFor.hidden =
        played.length === 0 || results.every((result) => result.treeValue === treeValue);
      last = results;
      countsFor = treeValue;
      listMatches();
    },
  };
}

const headRow = (...titles: string[]): HTMLElement =>
  el('thead', {}, el('tr', {}, ...titles.map((title) => el('th', { scope: 'col' }, title))));

const scoreCell = (best: SavedResult | null): HTMLElement =>
  best
    ? el(
        'td',
        {},
        el('strong', { class: 'total-cell' }, formatPoints(best.total)),
        el('small', {}, `${LEVEL_NAMES[best.level]}, ${speedName(best.pace)}`),
      )
    : el('td', { class: 'not-yet' }, 'Not yet');

/** Deleting asks once, in place. The question stays when a new result arrives from another tab. */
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
  asking(false);
  return {
    element,
    stopAsking: () => asking(false),
    show(anything: boolean) {
      element.hidden = !anything;
      if (!anything) asking(false);
    },
  };
}
