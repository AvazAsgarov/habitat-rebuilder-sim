/**
 * The page of the tournament: before its first match, between two matches and after the last one. It
 * has no clock. The five matches stand in a row, the table lies below them, and the robot that comes
 * next waits in the hall.
 */
import {
  lessonOf,
  nextMatch,
  tableOf,
  type NextMatch,
  type Tournament,
} from '../../../modes/tournament';
import { paceOf } from '../../../progress';
import type { Settings } from '../../../progress/types';
import { modeOf, robotName } from '../../logic/catalogue';
import { LEVEL_NAMES, SKILL_NAMES, speedName } from '../../logic/names';
import {
  dayAdvice,
  isBegun,
  isLast,
  matchName,
  placeLine,
  stakes,
  trainingFor,
  winsLine,
} from '../../logic/tournament-words';
import { askOnce } from '../../parts/ask-once';
import { button } from '../../parts/button';
import { choice } from '../../parts/choice';
import { el } from '../../parts/dom';
import { emblem } from '../../parts/emblem';
import { roundList } from '../../parts/rounds';
import { mainButton } from '../../parts/sheet';
import { createStepper } from '../../parts/stepper';
import type { ShownRobot, UiData } from '../../types';
import { createDayTable } from './day-table';
import type { HomeState } from './state';

export interface TournamentPageActions {
  change(part: Partial<Settings>): void;
  play(isCrew: boolean): void;
  renew(): void;
  /** To another mode, to practise. */
  train(modeId: string, isCrew: boolean): void;
}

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

  const table = createDayTable();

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
    el('div', { class: 'day-main scroll' }, rounds, before, table.element, renew.element),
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

  function showEnd(day: Tournament): void {
    const lesson = lessonOf(day)!;
    const all = tableOf(day);
    const modeId = trainingFor(lesson, day.treeValue, day.crew);
    const mode = modeOf(data, modeId);
    const { title, text } = dayAdvice(lesson, day.treeValue, true);
    const isFirst = all.some(({ rival, place }) => !rival && place === 1);
    words.replaceChildren(
      el(
        'div',
        { class: 'day-standing' },
        el('h2', { class: isFirst ? 'day-place is-first' : 'day-place' }, placeLine(all)),
        el('p', {}, winsLine(day, all)),
      ),
      line(title, text),
    );
    mainWords.replaceChildren(el('small', {}, 'Practise'), el('span', {}, mode.title));
    again.textContent = 'New tournament';
    again.hidden = false;
    renew.show(false);
    goOn = () => actions.train(modeId, day.crew);
  }

  function show(next: HomeState): void {
    state = next;
    const { day, settings } = next;
    const coming = nextMatch(day);
    const begun = isBegun(day);
    element.dataset.side = settings.side;
    element.dataset.state = coming ? (begun ? 'between' : 'before') : 'over';
    count.textContent = coming ? matchName(coming) : 'All played';
    rounds.replaceChildren(roundList(day, coming?.index ?? null, nameOf));
    before.hidden = begun;
    robot.set(settings.robotId);
    players.set(isCrew ? 'two' : 'one');
    table.element.hidden = !begun;
    table.show(next);
    if (coming) showNext(day, coming, settings);
    else showEnd(day);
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
      if (state) table.moveRows(state.day);
    },
  };
}
