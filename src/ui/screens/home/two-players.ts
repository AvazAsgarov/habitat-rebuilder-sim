/**
 * The page for two people at one keyboard. It is a plan of the table: the keyboard, and in front of
 * it the one on the left and the one on the right. Each chooses with the keys of the own robot, and
 * whoever is ready presses the key that grips.
 */
import { keySet, SIDES, TEAM_AT, type KeySet, type Side } from '../../../control';
import type { Action, AssistLevel, Pace } from '../../../control/types';
import { allowsCrew } from '../../../modes';
import type { ModeDefinition } from '../../../modes/types';
import type { Settings } from '../../../progress/types';
import { FACINGS, type Facing } from '../../../spec/field';
import { answersOf, BOT_ANSWERS, HELP_ANSWERS, SPEED_ANSWERS } from '../../logic/answers';
import { modeOf } from '../../logic/catalogue';
import { fitsTwo, TOO_NARROW } from '../../logic/halves';
import { nameOf } from '../../logic/key-names';
import { keyZones, type Owner } from '../../logic/key-zones';
import { FACING_NAMES } from '../../logic/names';
import {
  choiceOf,
  choose,
  OWNER_NAMES,
  peopleOf,
  swapJobs,
  swapSides,
  unlike,
} from '../../logic/people';
import { button, pageLink } from '../../parts/button';
import { choice } from '../../parts/choice';
import { callList } from '../../parts/crew-calls';
import { el, liveText, onChange } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { keycaps } from '../../parts/keycaps';
import { createKeyboard } from '../../parts/keyboard';
import { createBothReady } from '../../parts/ready';
import { robotDrawings } from '../../parts/robot-drawing';
import { choiceRow, createRows, robotRow, type Rows } from '../../parts/rows';
import { mainButton } from '../../parts/sheet';
import type { UiData } from '../../types';

export interface TwoPlayersActions {
  change(part: Partial<Settings>): void;
  start(modeId: string, crew: boolean): void;
  checkKeys(): void;
}

const JOBS: Record<Owner, string> = {
  blue: 'has the left half of the picture',
  red: 'has the right half of the picture',
  driver: 'has the wheels',
  operator: 'has the arm and the claw',
};

const START_ANSWERS = answersOf(FACINGS, FACING_NAMES);

export function createTwoPlayersPage(
  { modes, robots }: UiData,
  { change, start, checkKeys }: TwoPlayersActions,
) {
  let settings: Settings;
  const friendMode = modes.find(({ opponent }) => opponent === 'friend');
  const crewModes = modes.filter((mode) => allowsCrew(mode) && !mode.isTournament);
  const crewMode = (): ModeDefinition => modeOf({ modes: crewModes }, settings.modeId);

  const kind = choice<'apart' | 'together'>({
    name: 'two-kind',
    title: 'What do you play?',
    options: [
      { value: 'apart', label: 'Against each other' },
      { value: 'together', label: 'One robot together' },
    ],
    onChoose: (answer) => change({ crew: answer === 'together' }),
  });
  const keyboard = createKeyboard('Whose keys lie where on the keyboard');

  /**
   * The robot, the help and the speed of one person, or of a crew. The start direction is a row of its
   * own: a crew has it in the settings, as one player does, and its page is full.
   */
  function robotPart(name: string, side: Side) {
    const drawings = robotDrawings(robots);
    const drawing = el('div', { class: 'two-drawing', 'aria-hidden': 'true' });
    const set = (part: Parameters<typeof choose>[2]): void => change(choose(settings, side, part));
    const robot = robotRow(robots, (robotId) => set({ robotId }));
    const level = choiceRow<AssistLevel>(`${name}-level`, 'Help', HELP_ANSWERS, (one) =>
      set({ level: one }),
    );
    const pace = choiceRow<Pace>(`${name}-pace`, 'Speed', SPEED_ANSWERS, (one) =>
      set({ pace: one }),
    );
    const facing = choiceRow<Facing>(`${name}-facing`, 'Looks at', START_ANSWERS, (one) =>
      set({ facing: one }),
    );
    return {
      drawing,
      rows: [robot, level, pace],
      facing,
      show(): void {
        const own = choiceOf(settings, side);
        robot.set(own.robotId);
        level.set(own.level);
        pace.set(own.pace);
        facing.set(own.facing);
        drawing.replaceChildren(drawings[robots.findIndex(({ id }) => id === own.robotId)] ?? '');
      },
    };
  }

  // Against each other: a robot for each
  const own = {
    left: robotPart('two-left', 'left'),
    right: robotPart('two-right', 'right'),
  };
  const ownRows: Record<Side, Rows> = {
    left: createRows([...own.left.rows, own.left.facing]),
    right: createRows([...own.right.rows, own.right.facing]),
  };

  // Together: one robot, and what to do with it
  const shared = robotPart('two-crew', 'left');
  const mode = choiceRow<string>(
    'two-mode',
    'Match',
    crewModes.map(({ id, title }) => ({ value: id, label: title })),
    (modeId) => change({ modeId }),
  );
  const bot = choiceRow('two-bot', 'Bot', BOT_ANSWERS, (botSkill) => change({ botSkill }));
  const sharedRows = createRows([...shared.rows, mode, bot]);

  const ownKeys = { left: createRowKeys(), right: createRowKeys() };
  const sharedKeys = createRowKeys();

  const heads = { left: createHead(), right: createHead() };
  const swapPeople = (): void => {
    ready.calm();
    change(settings.crew ? swapJobs(settings) : swapSides(settings));
  };
  const swap = button('button two-swap', swapPeople, icon('swap'), el('span', {}, 'Swap'));

  const apart = el(
    'div',
    { class: 'two-apart' },
    ...SIDES.map((side) =>
      el(
        'section',
        { class: 'two-person', 'data-owner': TEAM_AT[side] },
        own[side].drawing,
        ownRows[side].element,
        ownKeys[side].element,
      ),
    ),
  );
  const together = el(
    'div',
    { class: 'two-together' },
    el('section', { class: 'two-person' }, shared.drawing, sharedRows.element, sharedKeys.element),
    el('section', { class: 'two-calls' }, el('h2', {}, 'Say it out loud'), callList()),
  );

  const ready = createBothReady(() => startNow());
  const go = mainButton('Start');
  const tooNarrow = el('p', { class: 'too-narrow', role: 'status' }, TOO_NARROW);
  const fits = (): boolean => settings.crew || fitsTwo(window.innerWidth);
  const startNow = (): void => {
    ready.calm();
    if (fits()) start(settings.crew ? crewMode().id : friendMode!.id, settings.crew);
  };
  go.addEventListener('click', startNow);

  const element = el(
    'div',
    { class: 'two' },
    el(
      'div',
      { class: 'scroll two-table' },
      el('div', { class: 'two-kind' }, kind.element, pageLink('Check the keyboard', checkKeys)),
      el('div', { class: 'two-keyboard' }, keyboard.element),
      el('div', { class: 'two-heads' }, heads.left.element, swap, heads.right.element),
      apart,
      together,
    ),
    tooNarrow,
    el('div', { class: 'two-go' }, ready.left, go, ready.right),
  );

  const isOpen = (): boolean => element.offsetParent !== null;
  /** What the keys of a robot do on this page. */
  const press = (side: Side, action: Action): void => {
    const rows = settings.crew ? sharedRows : ownRows[side];
    if (action === 'grip') return ready.toggle(side);
    if (action === 'forward') return rows.move(-1);
    if (action === 'back') return rows.move(1);
    ready.takeBack(side);
    rows.step(action === 'right' ? 1 : -1);
  };
  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (!isOpen()) return;
    const { target } = event;
    const isOnButton = target instanceof HTMLButtonElement;
    // Between radio buttons the arrows choose, as on every page. No robot has them then.
    if (target instanceof HTMLInputElement && event.code.startsWith('Arrow')) return;
    const { keys } = keySet(settings.keySet);
    for (const side of SIDES) {
      const action = keys[side][event.code];
      if (!action || !['forward', 'back', 'left', 'right', 'grip'].includes(action)) continue;
      // A button that was reached with the Tab key answers itself.
      if (action === 'grip' && isOnButton) return;
      event.preventDefault();
      if (action !== 'grip' || !event.repeat) press(side, action);
    }
  });
  // A click leaves the focus where it was, and then the keys of the robots would work there. It goes
  // before the button acts, or the page that it opens would give the focus back to it.
  element.addEventListener(
    'click',
    ({ detail, target }) => {
      if (detail > 0 && target instanceof Element)
        target.closest<HTMLElement>('button, input')?.blur();
    },
    { capture: true },
  );

  const checkWidth = onChange((isWide: boolean) => {
    tooNarrow.hidden = isWide;
    (go as HTMLButtonElement).disabled = !isWide;
  });
  window.addEventListener('resize', () => settings && checkWidth(fits()));

  return {
    element,
    calm: ready.calm,
    show(next: Settings) {
      settings = next;
      const { crew } = settings;
      element.dataset.kind = crew ? 'together' : 'apart';
      kind.set(crew ? 'together' : 'apart');
      apart.hidden = crew;
      together.hidden = !crew;
      for (const part of [own.left, own.right, shared]) part.show();
      mode.set(crewMode().id);
      bot.element.hidden = !crewMode().opponent;
      bot.set(settings.botSkill);
      const set = keySet(settings.keySet);
      const people = peopleOf(settings, robots);
      keyboard.show(keyZones(set, people));
      for (const side of SIDES) {
        const { owner } = people[side];
        heads[side].show(owner, unlike(settings, side));
        ready.show(side, owner, codeOf(set, side, 'grip'));
        ownKeys[side].show(set, [side]);
      }
      sharedKeys.show(set, SIDES);
      swap.setAttribute('aria-label', crew ? 'Swap jobs' : 'Swap sides');
      checkWidth(fits());
    },
  };
}

const codeOf = ({ keys }: KeySet, side: Side, wanted: Action): string =>
  Object.entries(keys[side]).find(([, action]) => action === wanted)![0];

/** Which keys work in the rows. The Tab key does not come there. */
function createRowKeys() {
  const element = el('p', { class: 'row-keys' });
  return {
    element,
    show(set: KeySet, sides: readonly Side[]): void {
      const part = (words: string, ...actions: readonly Action[]): HTMLElement => {
        const codes = sides.flatMap((side) => actions.map((action) => codeOf(set, side, action)));
        return el('span', {}, keycaps(codes.map(nameOf)), words);
      };
      element.replaceChildren(part('choose', 'forward', 'back'), part('change', 'left', 'right'));
    },
  };
}

/**
 * The name of a person, on tape in front of their half of the keyboard, and beside it what that half
 * is for. When a match is not the same for both, that is more important.
 */
function createHead() {
  const name = el('h2', {});
  const setName = liveText(name);
  const words = el('span', {});
  const setWords = liveText(words);
  // A screen reader says all of it, or nobody knows whose speed it is. It speaks only when a word
  // changes, and not after every key.
  const element = el('div', { class: 'two-head', role: 'status' }, name, words);
  return {
    element,
    show(owner: Owner, difference: string | null): void {
      element.dataset.owner = owner;
      element.classList.toggle('is-unlike', difference !== null);
      setName(OWNER_NAMES[owner]);
      setWords(difference ?? JOBS[owner]);
    },
  };
}
