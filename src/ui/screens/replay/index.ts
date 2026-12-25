/** The replay: the picture of any moment so far, and the rule that counted there. */
import type { Clip } from '../../../modes/clips';
import type { SessionStatus } from '../../../modes/types';
import { otherTeam, type Team } from '../../../spec/field';
import { totalAt } from '../../logic/clip-words';
import { formatPoints } from '../../logic/format';
import { SPEED_LABELS } from '../../logic/key-names';
import { clockAt } from '../../logic/time-line';
import { el, liveText } from '../../parts/dom';
import { wipe } from '../../parts/wipe';
import type { ReplayData, ReplayState, UiActions } from '../../types';
import { createDeck } from './deck';
import { createRuling } from './ruling';
import { createScenes } from './scenes';
import { createSpotKeys } from './spot-keys';
import { createTimeLine } from './time-line';

export interface ReplayScreen {
  readonly element: HTMLElement;
  open(data: ReplayData): void;
  draw(state: ReplayState): void;
  focus(): void;
}

export function createReplay(actions: UiActions): ReplayScreen {
  let data: ReplayData | null = null;
  const replay = () => actions.replay;
  const timeLine = createTimeLine(replay);
  const scenes = createScenes(replay);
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

  const deckPlate = el('footer', { class: 'deck' }, timeLine.element, deck.element);
  const element = el(
    'section',
    { class: 'screen replay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Replay' },
    el(
      'header',
      { class: 'replay-top' },
      el('h1', {}, 'Replay', speedNote),
      el('div', { class: 'replay-board' }, own.element, el('p', {}, clock), bot.element),
    ),
    ruling.element,
    spotKeys.element,
    scenes.element,
    deckPlate,
  );

  /** What the scoreboard showed at that moment. */
  function showScores(status: SessionStatus, team: Team, clip: Clip | null): void {
    own.set(formatPoints(totalAt(status, team, clip)));
    bot.set(formatPoints(totalAt(status, otherTeam(team), clip)));
  }

  // What happened belongs in the middle of what the plates leave free.
  const plates = new ResizeObserver(() => {
    const { width, height } = element.getBoundingClientRect();
    if (width === 0) return;
    const list = scenes.element.getBoundingClientRect();
    const bottom = 1 - deckPlate.getBoundingClientRect().top / height;
    const { offsetWidth, offsetHeight } = ruling.element;
    const card = { width: offsetWidth / width, height: offsetHeight / height };
    actions.coverReplay({ top: 0, bottom, left: 0, right: 1 - list.left / width, card });
  });
  for (const plate of [element, ruling.element]) plates.observe(plate);

  return {
    element,
    open(next) {
      data = next;
      const { team, isDuel, isDrill } = next;
      own.label.data = isDuel ? 'You' : 'Score';
      // In a drill nobody counts points.
      own.element.hidden = isDrill;
      own.element.className = isDuel ? `score-${team}` : '';
      bot.element.hidden = !isDuel;
      bot.element.className = `score-${otherTeam(team)}`;
      timeLine.open(next);
      scenes.open(next);
      ruling.open(next);
      wipe(element);
    },
    draw(state) {
      if (!data) return;
      const { time, clip, speed, camera, status } = state;
      timeLine.draw(time, clip);
      scenes.draw(clip);
      ruling.draw(clip);
      spotKeys.draw(camera);
      deck.draw(state);
      setSpeedNote(speed === 1 ? '' : SPEED_LABELS[speed]);
      setClock(clockAt(time, data.seconds));
      if (status) showScores(status, data.team, clip);
    },
    focus: deck.focus,
  };
}
