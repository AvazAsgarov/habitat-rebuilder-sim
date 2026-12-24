/**
 * The match display. It keeps to the top and bottom edges, because the student drives in the
 * middle. Nothing here can take the keyboard: Space and the arrow keys belong to the robot.
 */
import type { ModeDefinition, Moment, SessionStatus } from '../../modes/types';
import type { Settings } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import type { RuleEvent } from '../../rules/types';
import { otherTeam, type Team } from '../../spec/field';
import { MAX_CARRIED, MAX_LOOSE } from '../../spec/rules';
import { pageKey } from '../logic/key-names';
import type { News } from '../logic/news';
import { spokenWords } from '../logic/spoken';
import { carriedLook, isFinalStretch, looseLook } from '../logic/warnings';
import { createCountdown } from '../parts/countdown';
import { el, liveText, onChange } from '../parts/dom';
import { createDuelBoard } from '../parts/duel-board';
import { keycaps, matchKeys } from '../parts/keycaps';
import { createNewsDesk } from '../parts/news-desk';
import { createCounter } from '../parts/numbers';
import { SKILL_NAMES } from '../parts/opponent-choice';
import { penaltyCard } from '../parts/penalty-card';
import { createPenaltyList } from '../parts/penalty-list';
import { CAMERA_NAMES } from '../parts/settings';
import { createSoloBoard } from '../parts/solo-board';

export interface MatchScreen {
  readonly element: HTMLElement;
  start(mode: ModeDefinition, robot: RobotDefinition, settings: Settings): void;
  /** `isLookingAround`: the player holds the camera instead of using the chosen one. */
  update(status: SessionStatus, isLookingAround: boolean): void;
  addEvents(events: readonly RuleEvent[]): void;
  addMoments(moments: readonly Moment[]): void;
  setSettings(settings: Settings): void;
  pause(): void;
  resume(): void;
  /** Removes everything that still runs. */
  stop(): void;
  toggleKeys(): void;
  toggleLog(): void;
}

/** What the player gets to read during a match, one at a time. */
type Headline =
  | { readonly type: 'penalty'; readonly event: RuleEvent }
  | { readonly type: 'banner'; readonly text: string; readonly place: Team | 'clock' };

export function createMatch(onPause: () => void): MatchScreen {
  let mode: ModeDefinition | null = null;
  let team: Team = 'blue';
  let botName = '';
  let last: SessionStatus | null = null;
  let keysShown = true;

  const soloBoard = createSoloBoard();
  const duelBoard = createDuelBoard();
  const isDuel = (): boolean => mode?.opponent !== undefined;

  // Counters
  const carried = createCounter('Carrying', MAX_CARRIED, carriedLook);
  const loose = createCounter('Loose on your side', MAX_LOOSE, looseLook);
  const counters = el('div', { class: 'plate counters' }, carried.element, loose.element);

  // Camera and pause
  const camera = el('strong', {});
  const setCamera = liveText(camera);
  let chosenCamera = '';
  // Reachable with the mouse only: the keyboard has Escape, and focus must stay off the page.
  const pauseButton = el(
    'button',
    { type: 'button', tabindex: -1, class: 'pause-button' },
    el('span', {}, 'Pause'),
    keycaps([pageKey('pause')]),
  );
  pauseButton.addEventListener('pointerdown', (event) => event.preventDefault());
  pauseButton.addEventListener('mousedown', (event) => event.preventDefault());
  pauseButton.addEventListener('click', onPause);
  const tools = el(
    'div',
    { class: 'plate tools' },
    el('p', {}, el('span', {}, 'Camera: ', camera), keycaps([pageKey('camera')])),
    pauseButton,
  );

  // Keys
  const keyList = el('dl', {});
  const keyHelp = el('div', { class: 'plate key-help' }, keyList);
  const keyHint = el(
    'p',
    { class: 'plate key-hint' },
    el('span', {}, 'Show keys'),
    keycaps([pageKey('help')]),
  );
  const showKeys = (shown: boolean): void => {
    keysShown = shown;
    keyHelp.hidden = !shown;
    keyHint.hidden = shown;
  };

  // News: a card at the side for a penalty, a banner under the scoreboard for everything else
  const cards = el('div', { class: 'cards', role: 'log', 'aria-label': 'Penalties' });
  const banner = el('p', { class: 'banner', hidden: true });
  const nameOf = (one: Team): string => (one === team ? 'You' : 'Bot');
  const news = createNewsDesk<Headline>({
    show({ content }) {
      if (content.type === 'penalty') {
        const { event } = content;
        const side = event.team === team ? 'you' : 'bot';
        cards.replaceChildren(penaltyCard(event, side, isDuel() ? nameOf(event.team) : null));
        return;
      }
      banner.textContent = content.text;
      banner.dataset.place = content.place;
      banner.hidden = false;
    },
    leave() {
      cards.firstElementChild?.classList.add('is-leaving');
      banner.classList.add('is-leaving');
    },
    empty() {
      cards.replaceChildren();
      banner.hidden = true;
      banner.classList.remove('is-leaving');
    },
  });
  const penalties = createPenaltyList();

  const spoken = el('p', { class: 'only-spoken', role: 'status' });
  const message = el('p', { class: 'plate message', hidden: true });
  const setMessage = onChange((text: string) => {
    message.textContent = text;
    message.hidden = text === '';
  });
  const countdown = createCountdown();

  const element = el(
    'section',
    { class: 'screen match', 'aria-label': 'Match display' },
    el('div', { class: 'match-left' }, counters),
    el(
      'div',
      { class: 'match-middle' },
      el('div', { class: 'board' }, soloBoard.element, duelBoard.element, banner),
      message,
    ),
    el('div', { class: 'match-right' }, tools, cards, penalties.element),
    el('div', { class: 'match-bottom' }, keyHelp, keyHint),
    countdown.element,
    spoken,
  );

  function setNames(): void {
    const names = { [team]: 'You', [otherTeam(team)]: botName };
    duelBoard.setNames(names as Record<Team, string>);
  }

  /** What a moment says on the screen. Points are shown where they were earned, not here. */
  function newsOf({ kind, team: whose }: Moment): News<Headline> | null {
    if (kind === 'last-seconds') {
      return { kind, content: { type: 'banner', text: 'Last 30 seconds', place: 'clock' } };
    }
    if (kind !== 'lead') return null;
    const text = whose === team ? 'You take the lead' : 'The bot takes the lead';
    return { kind, content: { type: 'banner', text, place: whose } };
  }

  return {
    element,
    start(nextMode, robot, settings) {
      mode = nextMode;
      last = null;
      team = 'blue';
      botName = `${SKILL_NAMES[settings.botSkill]} bot`;
      setNames();
      element.classList.toggle('is-duel', isDuel());
      soloBoard.element.hidden = isDuel();
      duelBoard.element.hidden = !isDuel();
      soloBoard.start(mode);
      duelBoard.start(mode);
      news.clear();
      penalties.start(mode.seconds, isDuel() ? nameOf : null);
      cards.hidden = false;
      spoken.textContent = '';
      carried.set(0);
      loose.set(0);
      setMessage('');
      countdown.start(isDuel() ? 'You are blue' : null);
      showKeys(keysShown);
      chosenCamera = CAMERA_NAMES[settings.camera];
      setCamera(chosenCamera);
      keyList.replaceChildren(...matchKeys(robot, settings.level));
    },
    update(status, isLookingAround) {
      const { phase, remaining, robot } = status;
      last = status;
      setCamera(isLookingAround ? 'Free' : chosenCamera);
      if (robot.team !== team) {
        team = robot.team;
        setNames();
      }
      (isDuel() ? duelBoard : soloBoard).update(status);
      carried.set(robot.carrying);
      loose.set(robot.loose, phase === 'running' && isFinalStretch(remaining));
      countdown.update(status);
      setMessage(
        phase === 'settling' || phase === 'finished'
          ? 'Robots off. Waiting until the pieces lie still.'
          : robot.rescueIn !== null
            ? `Rescue: your robot drives again in ${Math.ceil(robot.rescueIn)}`
            : '',
      );
    },
    addEvents(events) {
      for (const event of events) {
        const kind = event.team === team ? 'own-penalty' : 'bot-penalty';
        news.add({ kind, content: { type: 'penalty', event } });
      }
      penalties.add(events);
    },
    addMoments(moments) {
      if (!isDuel() || !last) return;
      for (const moment of moments) {
        const item = newsOf(moment);
        if (item) news.add(item);
        const words = spokenWords(moment, last.scores, team);
        if (words) spoken.textContent = words;
      }
    },
    setSettings(settings) {
      chosenCamera = CAMERA_NAMES[settings.camera];
    },
    pause: news.pause,
    resume: news.resume,
    stop() {
      news.clear();
      countdown.stop();
    },
    toggleKeys: () => showKeys(!keysShown),
    toggleLog() {
      cards.hidden = penalties.toggle();
    },
  };
}
