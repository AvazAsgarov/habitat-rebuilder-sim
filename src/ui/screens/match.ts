/**
 * The match display. It keeps to the top and bottom edges, because the student drives in the
 * middle. Nothing here can take the keyboard: Space and the arrow keys belong to the robot.
 */
import type { ModeDefinition, SessionStatus } from '../../modes/types';
import type { Settings } from '../../progress/types';
import type { RuleEvent } from '../../rules/types';
import type { Team } from '../../spec/field';
import { MAX_CARRIED, MAX_LOOSE, RULES } from '../../spec/rules';
import { formatChange, formatClock, formatMoment, formatPoints } from '../logic/format';
import { carriedState, isFinalStretch, looseState, type CounterState } from '../logic/warnings';
import { el, liveText, onChange, reducedMotion } from '../parts/dom';
import { keycaps } from '../parts/keycaps';
import { KEY_GROUPS, LETTERS, type KeyLine } from '../parts/keys';
import { createPenaltyCards } from '../parts/penalty-cards';
import { CAMERA_NAMES } from '../parts/settings';

const LOG_LINES = 7;
const GO_MS = 700;

export interface MatchScreen {
  readonly element: HTMLElement;
  start(mode: ModeDefinition, settings: Settings): void;
  update(status: SessionStatus): void;
  addEvents(events: readonly RuleEvent[]): void;
  setSettings(settings: Settings): void;
  pause(): void;
  resume(): void;
  /** Removes everything that still runs. */
  stop(): void;
  toggleKeys(): void;
  toggleLog(): void;
}

export function createMatch(onPause: () => void): MatchScreen {
  let mode: ModeDefinition | null = null;
  let team: Team = 'blue';
  let penalties: RuleEvent[] = [];
  let keysShown = true;

  // Scoreboard
  const clock = el('span', { class: 'clock-time' });
  const clockPlate = el('div', { class: 'clock', role: 'timer' }, clock);
  const score = createScore('Score if it ended now', 'now', true);
  const paid = createScore('Penalties so far', 'penalties', false);
  const scoreboard = el('div', { class: 'scoreboard' }, score.element, clockPlate, paid.element);
  const setClock = liveText(clock);
  const setFinal = onChange((final: boolean) => clockPlate.classList.toggle('is-final', final));
  const setPaid = onChange((points: number) =>
    paid.element.classList.toggle('has-penalties', points < 0),
  );

  // Counters
  const carried = createCounter('Carrying', MAX_CARRIED, carriedState, 'Full');
  const loose = createCounter('Loose on your side', MAX_LOOSE, looseState, 'Limit');
  const counters = el('div', { class: 'plate counters' }, carried.element, loose.element);

  // Camera and pause
  const camera = el('strong', {});
  const setCamera = liveText(camera);
  // Reachable with the mouse only: the keyboard has Escape, and focus must stay off the page.
  const pauseButton = el(
    'button',
    { type: 'button', tabindex: -1, class: 'pause-button' },
    el('span', {}, 'Pause'),
    keycaps(['Esc']),
  );
  pauseButton.addEventListener('pointerdown', (event) => event.preventDefault());
  pauseButton.addEventListener('mousedown', (event) => event.preventDefault());
  pauseButton.addEventListener('click', onPause);
  const tools = el(
    'div',
    { class: 'plate tools' },
    el('p', {}, el('span', {}, 'Camera: ', camera), keycaps(['C'])),
    pauseButton,
  );

  // Keys
  const keyList = el('dl', {});
  const keyHelp = el('div', { class: 'plate key-help' }, keyList);
  const keyHint = el('p', { class: 'plate key-hint' }, el('span', {}, 'Show keys'), keycaps(['H']));
  const showKeys = (shown: boolean): void => {
    keysShown = shown;
    keyHelp.hidden = !shown;
    keyHint.hidden = shown;
  };

  // Penalties
  const cards = createPenaltyCards();
  const logLines = el('ol', {});
  const logMore = el('p', { class: 'log-more' });
  const log = el(
    'section',
    { class: 'plate log', hidden: true },
    el('header', {}, el('h2', {}, 'Penalty list'), keycaps(['L'])),
    logLines,
    logMore,
  );

  // Messages
  const message = el('p', { class: 'plate message', hidden: true });
  const setMessage = onChange((text: string) => {
    message.textContent = text;
    message.hidden = text === '';
  });
  const count = el('strong', {});
  const countdown = el(
    'div',
    { class: 'countdown', hidden: true },
    el('span', {}, 'Get ready'),
    count,
  );
  let goTimer = 0;
  const setCountdown = onChange((text: string) => {
    clearTimeout(goTimer);
    count.textContent = text;
    countdown.hidden = text === '';
    countdown.classList.toggle('is-go', text === 'Go');
    if (text === 'Go') goTimer = window.setTimeout(() => (countdown.hidden = true), GO_MS);
    if (text === '' || reducedMotion()) return;
    count.animate(
      [
        { transform: 'scale(1.25)', opacity: 0.4 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  });

  const element = el(
    'section',
    { class: 'screen match', 'aria-label': 'Match display' },
    el('div', { class: 'match-left' }, counters),
    el('div', { class: 'match-middle' }, scoreboard, message),
    el('div', { class: 'match-right' }, tools, cards.element, log),
    el('div', { class: 'match-bottom' }, keyHelp, keyHint),
    countdown,
  );

  function drawLog(): void {
    const shown = penalties.slice(-LOG_LINES).reverse();
    logLines.replaceChildren(
      ...shown.map((event) =>
        el(
          'li',
          {},
          el('span', { class: 'log-time' }, formatMoment(event.time, mode?.seconds ?? null)),
          el('span', {}, RULES[event.rule].title),
          el('strong', {}, formatPoints(event.points)),
        ),
      ),
    );
    const earlier = penalties.length - shown.length;
    logMore.hidden = shown.length > 0 && earlier === 0;
    logMore.textContent =
      shown.length === 0 ? 'Nothing yet. Keep it clean!' : `and ${earlier} more`;
  }

  return {
    element,
    start(nextMode, settings) {
      mode = nextMode;
      penalties = [];
      cards.clear();
      clearTimeout(goTimer);
      drawLog();
      log.hidden = true;
      cards.element.hidden = false;
      scoreboard.classList.toggle('no-clock', mode.seconds === null);
      clockPlate.hidden = mode.seconds === null;
      setClock(formatClock(mode.seconds ?? 0));
      setFinal(false);
      score.reset();
      paid.reset();
      setPaid(0);
      carried.set(0);
      loose.set(0);
      setMessage('');
      setCountdown('');
      countdown.hidden = true;
      showKeys(keysShown);
      setCamera(CAMERA_NAMES[settings.camera]);
      keyList.replaceChildren(...helpLines(settings.level === 'hard' ? 'hand' : 'ready'));
    },
    update({ phase, countdown: left, remaining, scores, robot }) {
      team = robot.team;
      if (remaining !== null) {
        setClock(formatClock(remaining));
        setFinal(phase !== 'countdown' && isFinalStretch(remaining));
      }
      const own = scores[team];
      score.set(own?.total ?? 0);
      paid.set(own?.playPenalties ?? 0);
      setPaid(own?.playPenalties ?? 0);
      carried.set(robot.carrying);
      loose.set(robot.loose);
      setCountdown(
        phase === 'countdown' ? String(Math.max(1, Math.ceil(left))) : afterwards(phase),
      );
      setMessage(
        phase === 'settling' || phase === 'finished'
          ? 'Robots off. Waiting until the pieces lie still.'
          : robot.rescueIn !== null
            ? `Rescue: your robot drives again in ${Math.ceil(robot.rescueIn)}`
            : '',
      );
    },
    addEvents(events) {
      const own = events.filter((event) => event.team === team);
      if (own.length === 0) return;
      penalties.push(...own);
      own.forEach(cards.add);
      drawLog();
    },
    setSettings(settings) {
      setCamera(CAMERA_NAMES[settings.camera]);
    },
    pause: cards.pause,
    resume: cards.resume,
    stop() {
      cards.clear();
      clearTimeout(goTimer);
    },
    toggleKeys: () => showKeys(!keysShown),
    toggleLog() {
      log.hidden = !log.hidden;
      cards.element.hidden = !log.hidden;
    },
  };

  /** "Go" follows the countdown; a match that starts without one shows nothing. */
  function afterwards(phase: SessionStatus['phase']): string {
    return phase === 'running' && count.textContent !== '' ? 'Go' : '';
  }
}

/** A number with its name. When it changes it jumps; `withChange` shows by how much for a moment. */
function createScore(name: string, kind: string, withChange: boolean) {
  const number = el('strong', {});
  const change = el('span', { class: 'change', 'aria-hidden': 'true' });
  const element = el(
    'div',
    { class: `score score-${kind}` },
    el('span', { class: 'score-name' }, name),
    el('span', { class: 'score-number' }, number, withChange ? change : null),
  );
  let shown: number | null = null;

  function react(difference: number): void {
    const still = reducedMotion();
    if (!still) {
      number.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], {
        duration: 320,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      });
    }
    if (!withChange) return;
    change.textContent = formatChange(difference);
    change.className = difference > 0 ? 'change is-gain' : 'change is-loss';
    for (const animation of change.getAnimations()) animation.cancel();
    change.animate(
      [
        { opacity: 1, transform: 'none' },
        { opacity: 1, transform: 'none', offset: 0.7 },
        { opacity: 0, transform: still ? 'none' : 'translateY(-0.4em)' },
      ],
      { duration: 1400, easing: 'ease-out' },
    );
  }

  return {
    element,
    reset() {
      shown = null;
      number.textContent = '0';
    },
    set(points: number) {
      if (points === shown) return;
      const difference = points - (shown ?? points);
      shown = points;
      number.textContent = formatPoints(points);
      if (difference !== 0) react(difference);
    },
  };
}

/** Pieces out of a limit, as filled places. */
function createCounter(
  name: string,
  limit: number,
  stateOf: (count: number) => CounterState,
  fullWord: string,
) {
  const places = Array.from({ length: limit }, () => el('i', {}));
  const number = el('strong', {});
  const element = el(
    'p',
    { class: 'counter' },
    el('span', { class: 'counter-name' }, name),
    el('span', { class: 'places', 'aria-hidden': 'true' }, ...places),
    number,
  );
  const words: Record<CounterState, (count: number) => string> = {
    calm: (count) => `${count} of ${limit}`,
    full: () => fullWord,
    over: () => 'Too many',
  };
  return {
    element,
    set: onChange((count: number) => {
      const state = stateOf(count);
      element.dataset.state = state;
      number.textContent = words[state](count);
      places.forEach((place, index) => place.classList.toggle('is-filled', index < count));
    }),
  };
}

/** The keys that work with the chosen help level, in short words. */
function helpLines(arm: 'ready' | 'hand'): HTMLElement[] {
  const { drive, claw, ready, hand, match } = KEY_GROUPS;
  const lines: KeyLine[] = [
    ...drive.lines,
    ...claw.lines,
    ...(arm === 'ready' ? ready : hand).lines,
  ];
  const line = ({ keys, text, brief }: KeyLine): HTMLElement =>
    el('div', {}, el('dt', {}, keycaps(keys)), el('dd', {}, brief ?? text));
  const briefMatch = (match.lines as readonly KeyLine[]).filter((entry) => entry.brief);
  return [
    el('div', { class: 'help-drive' }, el('dt', {}, keycaps(LETTERS)), el('dd', {}, 'Drive')),
    ...lines.map(line),
    ...briefMatch.map(line),
  ];
}
