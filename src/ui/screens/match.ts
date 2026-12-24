/**
 * The match display. It keeps to the top and bottom edges, because the student drives in the
 * middle. Nothing here can take the keyboard: Space and the arrow keys belong to the robot.
 */
import { BUMPER_HINT } from '../../control/bumper-hint';
import type { ModeDefinition, Moment, SessionStatus } from '../../modes/types';
import type { CameraMode, Settings } from '../../progress/types';
import type { Edges } from '../../render/types';
import type { RobotDefinition } from '../../robots/types';
import type { RuleEvent } from '../../rules/types';
import { otherTeam, type Team } from '../../spec/field';
import { MAX_CARRIED, MAX_LOOSE } from '../../spec/rules';
import { pageKey } from '../logic/key-names';
import { spokenWords } from '../logic/spoken';
import { carriedLook, coneHint, isFinalStretch, looseLook } from '../logic/warnings';
import { createCountdown } from '../parts/countdown';
import { el, liveText, onChange } from '../parts/dom';
import { createDuelBoard } from '../parts/duel-board';
import { keycaps, matchKeys } from '../parts/keycaps';
import { createMatchNews } from '../parts/match-news';
import { placeNews } from '../parts/news-place';
import { createCounter } from '../parts/numbers';
import { SKILL_NAMES } from '../parts/opponent-choice';
import { createPenaltyList } from '../parts/penalty-list';
import { CAMERA_NAMES } from '../parts/settings';
import { createSoloBoard } from '../parts/solo-board';

export interface MatchScreen {
  readonly element: HTMLElement;
  start(mode: ModeDefinition, robot: RobotDefinition, settings: Settings): void;
  /** `isFree`: the player holds the camera instead of using the chosen one. */
  update(status: SessionStatus, isFree: boolean): void;
  addEvents(events: readonly RuleEvent[]): void;
  addMoments(moments: readonly Moment[]): void;
  setSettings(settings: Settings): void;
  pause(): void;
  resume(): void;
  /** Removes everything that still runs. */
  stop(): void;
  /** All keys in one line, or only the one that shows them. */
  showKeys(shown: boolean): void;
  toggleLog(): void;
}

export function createMatch(onPause: () => void, onEdges: (edges: Edges) => void): MatchScreen {
  let mode: ModeDefinition | null = null;
  let team: Team = 'blue';
  let botName = '';
  let last: SessionStatus | null = null;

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
  let chosenCamera: CameraMode = 'driver';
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
    el('span', {}, 'Keys'),
    keycaps([pageKey('help')]),
  );
  const showKeys = (shown: boolean): void => {
    keyHelp.hidden = !shown;
    keyHint.hidden = shown;
  };

  const nameOf = (one: Team): string => (one === team ? 'You' : 'Bot');
  const news = createMatchNews();
  const penalties = createPenaltyList();

  const spoken = el('p', { class: 'only-spoken', role: 'status' });
  const message = el('p', { class: 'plate message', hidden: true });
  const setMessage = onChange((text: string) => {
    message.textContent = text;
    message.hidden = text === '';
  });
  const countdown = createCountdown();

  const left = el('div', { class: 'match-left' }, counters);
  const board = el('div', { class: 'board' }, soloBoard.element, duelBoard.element, news.banner);
  const middle = el('div', { class: 'match-middle' }, board, message);
  const keys = el('div', { class: 'match-bottom' }, keyHelp, keyHint);
  const element = el(
    'section',
    { class: 'screen match', 'aria-label': 'Match display' },
    left,
    middle,
    el('div', { class: 'match-right' }, tools, news.cards, penalties.element),
    keys,
    countdown.element,
    spoken,
  );
  const cards = (): HTMLElement => (news.cards.hidden ? penalties.element : news.cards);
  const seeFromAbove = placeNews(
    {
      display: element,
      left,
      counters,
      middle,
      board,
      banner: news.banner,
      hint: message,
      cards,
      keys,
    },
    onEdges,
  );

  function setNames(): void {
    const names = { [team]: 'You', [otherTeam(team)]: botName };
    duelBoard.setNames(names as Record<Team, string>);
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
      news.start(isDuel());
      penalties.start(mode.seconds, isDuel() ? nameOf : null);
      spoken.textContent = '';
      carried.set(0);
      loose.set(0);
      setMessage('');
      countdown.start(isDuel() ? 'You are blue' : null);
      chosenCamera = settings.camera;
      setCamera(CAMERA_NAMES[chosenCamera]);
      keyList.replaceChildren(...matchKeys(robot, settings.level));
    },
    update(status, isFree) {
      const { phase, remaining, robot } = status;
      last = status;
      setCamera(isFree ? 'Free' : CAMERA_NAMES[chosenCamera]);
      seeFromAbove(!isFree && chosenCamera === 'top');
      if (robot.team !== team) {
        team = robot.team;
        setNames();
      }
      (isDuel() ? duelBoard : soloBoard).update(status);
      news.update(status);
      carried.set(robot.carrying);
      loose.set(robot.loose, phase === 'running' && isFinalStretch(remaining));
      countdown.update(status);
      setMessage(
        phase === 'settling' || phase === 'finished'
          ? 'Robots off. The pieces come to rest.'
          : robot.rescueIn !== null
            ? `Rescue: your robot drives again in ${Math.ceil(robot.rescueIn)}`
            : robot.isStuckOnBumper
              ? BUMPER_HINT
              : robot.wayOffCone
                ? coneHint(robot.wayOffCone)
                : '',
      );
    },
    addEvents(events) {
      news.addEvents(events);
      penalties.add(events);
    },
    addMoments(moments) {
      news.addMoments(moments);
      if (!isDuel() || !last) return;
      for (const moment of moments) {
        const words = spokenWords(moment, last.scores, team);
        if (words) spoken.textContent = words;
      }
    },
    setSettings(settings) {
      chosenCamera = settings.camera;
    },
    pause: news.pause,
    resume: news.resume,
    stop() {
      news.stop();
      countdown.stop();
    },
    showKeys,
    toggleLog() {
      news.cards.hidden = penalties.toggle();
    },
  };
}
