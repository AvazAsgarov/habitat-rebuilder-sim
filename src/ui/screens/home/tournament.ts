/**
 * The page of the tournament: before its first match, between two matches and after the last one. It
 * has no clock. The five matches stand in a row, the table lies below them, and the robot that comes
 * next waits in the hall.
 */
import {
  lessonOf,
  nextMatch,
  rivalOf,
  tableOf,
  type NextMatch,
  type OtherMatch,
  type TableRow,
  type Tournament,
} from '../../../modes/tournament';
import { paceOf } from '../../../progress';
import type { Settings } from '../../../progress/types';
import { modeOf, robotName } from '../../logic/catalogue';
import { formatPoints } from '../../logic/format';
import { LEVEL_NAMES, SKILL_NAMES, speedName } from '../../logic/names';
import {
  dayAdvice,
  isBegun,
  isLast,
  leftLine,
  matchName,
  placeLine,
  stakes,
  steadyLines,
  trainingFor,
  winsLine,
} from '../../logic/tournament-words';
import { askOnce } from '../../parts/ask-once';
import { button } from '../../parts/button';
import { choice } from '../../parts/choice';
import { el, reducedMotion } from '../../parts/dom';
import { emblem } from '../../parts/emblem';
import { roundList } from '../../parts/rounds';
import { icon } from '../../parts/icons';
import { mainButton } from '../../parts/sheet';
import { createStepper } from '../../parts/stepper';
import type { ShownRobot, UiData } from '../../types';
import type { HomeState } from './state';

export interface TournamentPageActions {
  change(part: Partial<Settings>): void;
  play(isCrew: boolean): void;
  renew(): void;
  /** To another mode, to practise. */
  train(modeId: string, isCrew: boolean): void;
}

const UNPUBLISHED = 'The sum decides here. We do not know yet how GENIUS will count.';
const MOVE_MS = 700;

export function createTournamentPage(data: UiData, actions: TournamentPageActions) {
  let state: HomeState | null = null;
  let isCrew = false;
  let goOn = (): void => {};

  const nameOf = (robotId: string): string => robotName(data, robotId);

  const count = el('p', { class: 'day-count' });
  const rounds = el('div', {});

  // Before the first match: who plays
  const robot = createStepper({
    ...{ title: 'Robot', thing: 'robot', label: 'Your robot' },
    ...{ names: data.robots, inTabOrder: true },
    onChoose: (robotId) => actions.change({ robotId }),
  });
  const players = choice<'one' | 'two'>({
    name: 'day-players',
    title: 'Players',
    options: [
      { value: 'one', label: 'Just me' },
      { value: 'two', label: 'Two, one robot' },
    ],
    onChoose: (answer) => (isCrew = answer === 'two'),
  });
  const before = el(
    'div',
    { class: 'day-before in-rows' },
    el('p', {}, 'Five matches, one table. A bad match counts as much as a good one.'),
    robot.element,
    players.element,
    el('p', { class: 'day-note' }, 'A real team has one robot: it stays the same to the end.'),
  );

  // After it: the table
  const rows = el('tbody', {});
  const others = el('p', { class: 'day-others' });
  const steady = el('p', { class: 'day-note' });
  const left = el('p', { class: 'day-note' });
  const worth = el('p', { class: 'day-note' });
  const table = el(
    'div',
    { class: 'day-table' },
    el(
      'table',
      {},
      el('caption', { class: 'only-spoken' }, 'Table'),
      el(
        'thead',
        {},
        el(
          'tr',
          {},
          ...['Place', 'Team', 'Sum', 'Average', 'Best'].map((name) =>
            el('th', { scope: 'col' }, name),
          ),
        ),
      ),
      rows,
    ),
    others,
    steady,
    left,
    worth,
    el('p', { class: 'day-note' }, UNPUBLISHED),
  );

  const beginAnew = (): void => {
    actions.renew();
    focus();
  };
  const renew = askOnce(
    {
      ...{ button: 'New tournament', question: 'This table ends here.' },
      ...{ yes: 'Yes, new teams', no: 'No, go on' },
    },
    beginAnew,
  );
  const again = button('button', beginAnew);

  // What comes next, below the robot
  const words = el('div', { class: 'day-words', role: 'status' });
  const main = mainButton('');
  const mainWords = main.querySelector('.lid')!;
  main.addEventListener('click', () => goOn());
  const plate = el('div', { class: 'day-plate' }, words, main, again);
  const room = el('section', { class: 'day-room', 'aria-label': 'Next' }, plate);

  const element = el(
    'div',
    { class: 'day' },
    count,
    el('div', { class: 'day-main scroll' }, rounds, before, table, renew.element),
    room,
  );

  const line = (title: string, text: string): HTMLElement =>
    el('div', {}, el('h3', {}, title), el('p', {}, text));

  function showNext(day: Tournament, next: NextMatch, settings: Settings): void {
    const { index, rival } = next;
    const lesson = lessonOf(day);
    const isOther = isBegun(day) && settings.robotId !== day.robotId;
    const advice = lesson && !isOther ? dayAdvice(lesson, day.treeValue) : null;
    const [own, other] = [day.robotId, settings.robotId].map(nameOf) as [string, string];
    words.replaceChildren(
      ...[
        el(
          'div',
          { class: 'day-rival' },
          emblem(rival.id),
          el('h2', {}, rival.name),
          el('p', {}, `${nameOf(rival.robotId)}, ${SKILL_NAMES[rival.skill]}`),
        ),
        el('p', {}, rival.character),
        advice && line(advice.title, (isLast(next) && stakes(tableOf(day))) || advice.text),
        isOther &&
          line(
            `You began with ${own}`,
            `A real team has one robot. With ${other} a new tournament begins.`,
          ),
      ].filter((item) => item instanceof HTMLElement),
    );
    mainWords.replaceChildren(
      el('span', {}, isOther ? `Go on with ${own}` : `Start match ${index + 1}`),
      el('small', {}, `${LEVEL_NAMES[settings.level]} help, ${speedName(paceOf(settings))}`),
    );
    again.textContent = `New tournament with ${other}`;
    again.hidden = !isOther;
    renew.show(isBegun(day) && !isOther);
    goOn = () => actions.play(isBegun(day) ? day.crew : isCrew);
  }

  function showEnd(day: Tournament, table: readonly TableRow[]): void {
    const lesson = lessonOf(day)!;
    const modeId = trainingFor(lesson, day.treeValue, day.crew);
    const mode = modeOf(data, modeId);
    const { title, text } = dayAdvice(lesson, day.treeValue, true);
    const isFirst = table.some(({ rival, place }) => !rival && place === 1);
    words.replaceChildren(
      el(
        'div',
        { class: 'day-standing' },
        el('h2', { class: isFirst ? 'day-place is-first' : 'day-place' }, placeLine(table)),
        el('p', {}, winsLine(day, table)),
      ),
      line(title, text),
    );
    const [range, without] = steadyLines(lesson);
    steady.replaceChildren(el('span', { class: 'day-range' }, `${range} `), without ?? '');
    mainWords.replaceChildren(el('small', {}, 'Practise'), el('span', {}, mode.title));
    again.textContent = 'New tournament';
    again.hidden = false;
    renew.show(false);
    goOn = () => actions.train(modeId, day.crew);
  }

  const row = ({ rival, place, sum, average, best }: TableRow): HTMLTableRowElement =>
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
  function showOthers({ rounds }: Tournament): void {
    const last = rounds.filter(({ result }) => result !== null).at(-1);
    const teams = ([one, other]: OtherMatch): HTMLElement =>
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
    others.replaceChildren(...(last ? ['Also played: ', ...last.others.map(teams)] : []));
  }

  function show(next: HomeState): void {
    state = next;
    const { day, settings } = next;
    const coming = nextMatch(day);
    const begun = isBegun(day);
    const all = tableOf(day);
    element.dataset.side = settings.side;
    element.dataset.state = coming ? (begun ? 'between' : 'before') : 'over';
    count.textContent = coming ? matchName(coming) : 'All played';
    rounds.replaceChildren(roundList(day, coming?.index ?? null, nameOf));
    before.hidden = begun;
    robot.set(settings.robotId);
    players.set(isCrew ? 'two' : 'one');
    table.hidden = !begun;
    rows.replaceChildren(...all.map(row));
    showOthers(day);
    steady.replaceChildren();
    left.textContent = leftLine(day);
    worth.textContent =
      day.treeValue === settings.treeValue ? '' : `A finished tree counts ${day.treeValue} here.`;
    if (coming) showNext(day, coming, settings);
    else showEnd(day, all);
  }

  /** The teams go from their old places to the new ones, as on a board in the hall. */
  function moveRows(day: Tournament): void {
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
        ...{ duration: MOVE_MS, delay: MOVE_MS / 2, fill: 'backwards' },
        easing: 'cubic-bezier(0.3, 0, 0.2, 1)',
      });
    });
  }

  const focus = (): void => main.focus({ preventScroll: true });

  return {
    element,
    /** Where the picture is free. */
    room,
    plate,
    /** The robot that waits there: the next rival, or in the end the own one. */
    guest(): ShownRobot {
      const next = nextMatch(state!.day);
      return next
        ? { robotId: next.rival.robotId, isRival: true }
        : { robotId: state!.day.robotId, isRival: false };
    },
    show,
    open() {
      renew.stopAsking();
      if (state) moveRows(state.day);
    },
  };
}
