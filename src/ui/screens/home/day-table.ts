/** The table of a tournament: all teams with their points, and what the others played. */
import {
  lessonOf,
  nextMatch,
  rivalOf,
  tableOf,
  type OtherMatch,
  type TableRow,
  type Tournament,
} from '../../../modes/tournament';
import { formatPoints } from '../../logic/format';
import { leftLine, steadyLines } from '../../logic/tournament-words';
import { el, reducedMotion } from '../../parts/dom';
import { emblem } from '../../parts/emblem';
import { icon } from '../../parts/icons';
import type { HomeState } from './state';

const UNPUBLISHED = 'The sum decides here. We do not know yet how GENIUS will count.';
const MOVE_MS = 700;

export function createDayTable() {
  const rows = el('tbody', {});
  const others = el('p', { class: 'day-others' });
  const steady = el('p', { class: 'day-note' });
  const left = el('p', { class: 'day-note' });
  const worth = el('p', { class: 'day-note' });
  const names = ['Place', 'Team', 'Sum', 'Average', 'Best'];
  const head = el('tr', {}, ...names.map((name) => el('th', { scope: 'col' }, name)));
  const element = el(
    'div',
    { class: 'day-table' },
    el('table', {}, el('caption', { class: 'only-spoken' }, 'Table'), el('thead', {}, head), rows),
    others,
    steady,
    left,
    worth,
    el('p', { class: 'day-note' }, UNPUBLISHED),
  );

  return {
    element,
    show({ day, settings }: Pick<HomeState, 'day' | 'settings'>): void {
      rows.replaceChildren(...tableOf(day).map(rowOf));
      const last = day.rounds.filter(({ result }) => result !== null).at(-1);
      others.replaceChildren(...(last ? ['Also played: ', ...last.others.map(playedBy)] : []));
      // How steady somebody was is only known at the end.
      const [range, without = ''] = nextMatch(day) ? [] : steadyLines(lessonOf(day)!);
      steady.replaceChildren(
        ...(range ? [el('span', { class: 'day-range' }, `${range} `), without] : []),
      );
      left.textContent = leftLine(day);
      worth.textContent =
        day.treeValue === settings.treeValue ? '' : `A finished tree counts ${day.treeValue} here.`;
    },
    /** The teams go from their old places to the new ones, as on a board in the hall. */
    moveRows(day: Tournament): void {
      const played = day.rounds.filter(({ result }) => result !== null).length - 1;
      if (played < 0 || reducedMotion()) return;
      const rounds = day.rounds.map((one, i) => (i === played ? { ...one, result: null } : one));
      const old = tableOf({ ...day, rounds }).map(({ rival }) => rival?.id ?? 'you');
      const all = [...rows.children] as HTMLElement[];
      const tops = all.map((one) => one.offsetTop);
      all.forEach((one, at) => {
        const by = tops[old.indexOf(one.dataset.team!)]! - tops[at]!;
        if (by === 0) return;
        one.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], {
          duration: MOVE_MS,
          delay: MOVE_MS / 2,
          fill: 'backwards',
          easing: 'cubic-bezier(0.3, 0, 0.2, 1)',
        });
      });
    },
  };
}

const rowOf = ({ rival, place, sum, average, best }: TableRow): HTMLTableRowElement =>
  el(
    'tr',
    { class: rival ? '' : 'is-own', 'data-team': rival?.id ?? 'you' },
    el('td', {}, String(place)),
    el('th', { scope: 'row' }, rival ? emblem(rival.id) : icon('cone'), rival?.name ?? 'You'),
    ...[sum, Math.round(average), best].map((points) =>
      el('td', { class: points < 0 && 'loss' }, formatPoints(points)),
    ),
  );

/** The table moves for all teams, so it says where their points came from. */
const playedBy = ([one, other]: OtherMatch): HTMLElement =>
  el(
    'span',
    {},
    emblem(one.team),
    `${rivalOf(one.team)!.name} `,
    el('b', {}, formatPoints(one.points)),
    ` to ${formatPoints(other.points)} ${rivalOf(other.team)!.name}`,
    // A pause for the ear, where the eye sees a gap
    el('span', { class: 'only-spoken' }, '.'),
  );
