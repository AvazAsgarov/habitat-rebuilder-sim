/** The results page: the best of every robot in every mode, and everything that was played last. */
import type { SavedOpponent, SavedResult } from '../../../progress/types';
import type { Team } from '../../../spec/field';
import type { TreeValue } from '../../../spec/rules';
import { modeOf, modeTitle, robotName } from '../../logic/catalogue';
import { formatDate, formatMeasure, formatPoints } from '../../logic/format';
import { conditionsOf, opponentName } from '../../logic/names';
import { duelLine, friendsLine } from '../../logic/record';
import { SIDE_NAMES } from '../../logic/team-words';
import { askOnce } from '../../parts/ask-once';
import { button } from '../../parts/button';
import { el } from '../../parts/dom';
import { starRow } from '../../parts/stars';
import type { UiData } from '../../types';
import { createBests, headRow } from './bests';
import type { HomeState } from './state';

/** What fits next to the best scores without scrolling. */
const SHOWN_AT_FIRST = 7;

/** Every browser with the engine of Safari does it. Their maker stands in `navigator.vendor`. */
const FORGETS = 'Safari deletes your results when you do not open this page for 7 days.';
const isForgetful = (): boolean => navigator.vendor.startsWith('Apple');

export function createResultList(data: UiData, clear: () => void) {
  const bests = createBests(data);
  const rows = el('tbody', {});
  let all = false;
  let last: readonly SavedResult[] = [];
  let countsFor: TreeValue = 140;
  const more = button('link-button', () => {
    all = !all;
    listMatches();
  });
  const filled = el(
    'div',
    {},
    el('h2', {}, 'Your best'),
    bests.element,
    el('h2', {}, 'Played last'),
    el('table', { class: 'matches' }, headRow('When', 'What', 'Trees', 'Penalties', 'Score'), rows),
    more,
    isForgetful() ? el('p', { class: 'choice-note' }, FORGETS) : null,
  );
  const empty = el(
    'p',
    { class: 'empty', tabindex: -1 },
    'No results yet. Finish a match or a drill to see it here.',
  );
  const remove = askOnce(
    {
      ...{ button: 'Delete all results', question: 'Delete every result and every star?' },
      ...{ yes: 'Yes, delete', no: 'No, keep them' },
    },
    () => {
      clear();
      // The button that had the focus is gone; what is there instead gets it.
      empty.focus();
    },
  );

  /** How a match against a bot ended, with the bot's robot when it was another one. */
  function duel({ opponent, drill, ...own }: SavedResult): HTMLElement | null {
    if (!opponent?.skill || drill) return null;
    const other = opponent.robotId === own.robotId ? '' : ` (${robotName(data, opponent.robotId)})`;
    const name = `${opponentName(opponent)}${other}`;
    return el('span', {}, duelLine({ ...own, opponent }, name));
  }

  const points = ({ trees, penalties, total }: SavedResult): HTMLElement[] => [
    el('td', {}, String(trees)),
    el('td', { class: penalties < 0 ? 'loss' : false }, formatPoints(penalties)),
    el('td', { class: 'total-cell' }, formatPoints(total)),
  ];

  function drillCell({ modeId, drill }: SavedResult): HTMLElement {
    const { value, stars } = drill!;
    const unit = modeOf(data, modeId).drill?.measure.unit;
    if (value === null || !unit) return el('td', { colspan: 3 }, 'Did not count');
    return el(
      'td',
      { colspan: 3 },
      starRow(stars, `${stars} of 3 stars`),
      el('strong', { class: 'total-cell' }, `${formatMeasure(value, unit)} ${unit}`),
    );
  }

  /** Says when a tree gave other points than now: such a score is missing in the table above. */
  function conditions(result: SavedResult): string {
    const { drill } = modeOf(data, result.modeId);
    const title = modeTitle(data, result.modeId);
    const { situation } = result.drill ?? {};
    // One of today's situations, or a new one.
    const name = situation && drill?.situations?.prepared.find(({ id }) => id === situation)?.title;
    const words = [
      ...(result.crew ? ['Two players'] : []),
      name ? `${title}: ${name}` : title,
      conditionsOf(result),
      ...(result.breakdowns ? ['breakdowns'] : []),
    ].join(', ');
    if (result.drill || result.treeValue === countsFor) return words;
    return `${words}, ${result.treeValue}\u00a0per\u00a0tree`;
  }

  /** Two friends, each in their colour. Of the other one only the score is saved. */
  function friendsRow(result: SavedResult, opponent: SavedOpponent): HTMLElement {
    const score = (team: Team, points: number): HTMLElement =>
      el(
        'b',
        { class: 'team-score', 'data-owner': team },
        el('small', {}, `${SIDE_NAMES[team]} `),
        el('span', {}, formatPoints(points)),
      );
    const [blue, red] = [result, opponent].map(({ robotId }) => robotName(data, robotId));
    return el(
      'tr',
      {},
      el('td', {}, formatDate(result.date)),
      el(
        'td',
        {},
        el('strong', {}, friendsLine({ ...result, opponent })),
        el('span', {}, `Two players, ${blue} against ${red}`),
      ),
      el('td', { colspan: 2 }),
      el('td', {}, score('blue', result.total), score('red', opponent.total)),
    );
  }

  const row = (result: SavedResult): HTMLElement =>
    result.opponent && !result.opponent.skill
      ? friendsRow(result, result.opponent)
      : ownRow(result);
  const ownRow = (result: SavedResult): HTMLElement =>
    el(
      'tr',
      {},
      el('td', {}, formatDate(result.date)),
      el(
        'td',
        {},
        el('strong', {}, robotName(data, result.robotId)),
        el('span', {}, conditions(result)),
        duel(result),
      ),
      ...(result.drill ? [drillCell(result)] : points(result)),
    );

  function listMatches(): void {
    rows.replaceChildren(...last.slice(0, all ? undefined : SHOWN_AT_FIRST).map(row));
    more.hidden = last.length <= SHOWN_AT_FIRST;
    more.textContent = all ? `Show only the last ${SHOWN_AT_FIRST}` : `Show all ${last.length}`;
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
    show(state: HomeState) {
      const none = state.results.length === 0 && state.runs.length === 0;
      filled.hidden = none;
      empty.hidden = !none;
      remove.show(!none);
      bests.show(state);
      last = state.results;
      countsFor = state.settings.treeValue;
      listMatches();
    },
  };
}
