/** The replay: the picture of any moment so far, and the rule that counted there. */
import { totalAt } from '../../../modes/clips';
import { otherTeam } from '../../../spec/field';
import { formatPoints } from '../../logic/format';
import { SPEED_LABELS } from '../../logic/key-names';
import { SIDE_NAMES, withName } from '../../logic/team-words';
import { clockAt } from '../../logic/time-line';
import { el, keepTabIn, liveText } from '../../parts/dom';
import { wipe } from '../../parts/wipe';
import type { ReplayData, ReplayState, UiActions } from '../../types';
import { createDeck } from './deck';
import { createRuling } from './ruling';
import { createClipList } from './clip-list';
import { createSpotKeys } from './spot-keys';
import { createTimeLine } from './time-line';

interface ReplayScreen {
  readonly element: HTMLElement;
  /** `rival`: the name of the other team, in a tournament. */
  open(data: ReplayData, rival: string | null): void;
  draw(state: ReplayState): void;
  focus(): void;
}

export function createReplay(actions: UiActions): ReplayScreen {
  let data: ReplayData | null = null;
  const replay = () => actions.replay;
  const timeLine = createTimeLine(replay);
  const clipList = createClipList(replay);
  const ruling = createRuling();
  const spotKeys = createSpotKeys();
  const deck = createDeck(actions);

  const speedNote = el('span', {});
  const setSpeedNote = liveText(speedNote);
  const clock = el('strong', {});
  const setClock = liveText(clock);
  const score = (name: string) => {
    const label = document.createTextNode(name);
    const number = el('strong', {});
    return { label, set: liveText(number), element: el('p', {}, el('span', {}, label), number) };
  };
  const own = score('You');
  const bot = score('Bot');

  const board = el('div', { class: 'replay-board' });
  const clockPlate = el('p', {}, clock);
  const heading = el('header', { class: 'replay-top' }, el('h1', {}, 'Replay', speedNote), board);
  const deckPlate = el('footer', { class: 'deck' }, timeLine.element, deck.element);
  const element = el(
    'section',
    { class: 'screen replay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Replay' },
    heading,
    ruling.element,
    spotKeys.element,
    clipList.element,
    deckPlate,
  );

  function showScores({ moments, team }: ReplayData, time: number): void {
    own.set(formatPoints(totalAt(moments, team, time)));
    bot.set(formatPoints(totalAt(moments, otherTeam(team), time)));
  }

  // What happened belongs in the middle of what the plates leave free.
  const plates = new ResizeObserver(() => {
    const { width, height } = element.getBoundingClientRect();
    if (width === 0) return;
    const list = clipList.element.getBoundingClientRect();
    const [right, deckTop] = [list.left, deckPlate.getBoundingClientRect().top];
    /** From the corner of what is free to the far edges of a plate. The gap behind it hides, too. */
    const corner = (plate: HTMLElement, isRight: boolean, isLow: boolean) => {
      const { offsetLeft: x, offsetTop: y, offsetWidth, offsetHeight } = plate;
      return {
        width: (isRight ? right - x : x + offsetWidth) / width,
        height: (isLow ? deckTop - y : y + offsetHeight) / height,
      };
    };
    actions.coverReplay({
      top: 0,
      bottom: 1 - deckTop / height,
      left: 0,
      right: 1 - right / width,
      corners: {
        topLeft: corner(heading, false, false),
        bottomLeft: corner(ruling.element, false, true),
        ...(!spotKeys.element.hidden && { bottomRight: corner(spotKeys.element, true, true) }),
      },
    });
  });
  for (const plate of [element, heading, ruling.element, spotKeys.element]) plates.observe(plate);

  keepTabIn(element);

  return {
    element,
    open(next, rival) {
      data = next;
      const { team, isDuel, isFriends, isDrill } = next;
      own.label.data = isFriends ? SIDE_NAMES[team] : isDuel ? 'You' : 'Score';
      bot.label.data = isFriends ? SIDE_NAMES[otherTeam(team)] : withName(SIDE_NAMES.bot, rival);
      // In a drill nobody counts points.
      own.element.hidden = isDrill;
      own.element.className = isDuel ? `score-${team}` : '';
      bot.element.hidden = !isDuel;
      bot.element.className = `score-${otherTeam(team)}`;
      // As on the scoreboard of the match: blue on the left.
      const isRed = isDuel && team === 'red';
      const [left, right] = isRed ? [bot, own] : [own, bot];
      board.replaceChildren(left.element, clockPlate, right.element);
      timeLine.open(next);
      clipList.open(next, rival);
      ruling.open(next, rival);
      wipe(element);
    },
    draw(state) {
      if (!data) return;
      const { time, clip, speed, camera } = state;
      timeLine.draw(time, clip);
      clipList.draw(clip, state.only);
      ruling.draw(clip);
      spotKeys.draw(camera);
      deck.draw(state);
      setSpeedNote(speed === 1 ? '' : SPEED_LABELS[speed]);
      setClock(clockAt(time, data.seconds));
      showScores(data, time);
    },
    focus: deck.focus,
  };
}
