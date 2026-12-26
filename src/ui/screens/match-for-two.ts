/**
 * The match display for two friends. Each half has everything that is about its own robot at its
 * outer edge, away from the robot in the middle and from the other half. Only the clock, both scores
 * and the keys of the page belong to both, and they lie over the line between the halves.
 */
import { keySet, SIDES, type Side } from '../../control';
import { seenBy } from '../../modes';
import type { Moment, Scores } from '../../modes/types';
import { paceOf } from '../../progress';
import type { Settings } from '../../progress/types';
import type { Edges } from '../../render/types';
import type { RobotDefinition } from '../../robots/types';
import type { Team } from '../../spec/field';
import { pullNow } from '../logic/damage';
import { edgesBehind } from '../logic/display-edges';
import { NO_HINT, warningNow } from '../logic/hints';
import { friendSigns, nameOf, type KeySigns } from '../logic/key-names';
import { spokenWords } from '../logic/spoken';
import { SIDE_NAMES } from '../logic/team-words';
import { createCountdown } from '../parts/countdown';
import { createCounters } from '../parts/counters';
import { el, liveText } from '../parts/dom';
import { createDuelBoard } from '../parts/duel-board';
import { createHintLine } from '../parts/hint-line';
import { friendKeyList, keycaps } from '../parts/keycaps';
import { createMatchNews } from '../parts/match-news';
import { createPenaltyList } from '../parts/penalty-list';
import { CAMERA_NAMES } from '../parts/settings';
import type { MatchScreen, StartedMatch } from './match';

const TEAM_AT: Readonly<Record<Side, Team>> = { left: 'blue', right: 'red' };
const FRIENDS = { team: 'blue', isFriends: true } as const;

/** In the size of the text: room below the scoreboard for a hint or a card in the view from above. */
const NEWS_HEIGHT = 3.4;

export function createMatchForTwo(
  onPause: () => void,
  onEdges: (edges: Edges, team: Team) => void,
): MatchScreen {
  const board = createDuelBoard();
  board.setNames({ blue: SIDE_NAMES.blue, red: SIDE_NAMES.red });
  /** Only what is about both. The cards lie in the halves. */
  const news = createMatchNews();
  const boardPlace = el('div', { class: 'board' }, board.element, news.banner);
  const spoken = el('p', { class: 'only-spoken', role: 'status' });
  const announce = liveText(spoken);

  // The keys of the page, for both
  const pageKeys = el('p', { class: 'plate two-page-keys' });
  const pageEntry = (code: string, text: string): HTMLElement =>
    el('span', {}, keycaps([nameOf(code)]), text);

  const halves = { left: createHalf('left'), right: createHalf('right') };
  const both = SIDES.map((side) => halves[side]);
  const element = el(
    'section',
    { class: 'screen match-two', 'aria-label': 'Match display' },
    boardPlace,
    ...both.map((half) => half.element),
    pageKeys,
    spoken,
  );
  let last: StartedMatch['settings'] | null = null;
  let scores: Scores = {};

  const measure = (): void => {
    const { width, height } = element.getBoundingClientRect();
    if (width === 0) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const boardEnd = boardPlace.getBoundingClientRect().bottom;
    for (const half of both) {
      const keys = half.keysTop();
      const size = { height, keys, board: boardEnd + (half.isAbove() ? NEWS_HEIGHT * rem : 0) };
      onEdges(edgesBehind(size), half.team);
    }
  };
  const watch = new ResizeObserver(measure);
  for (const part of [element, boardPlace, ...both.map(({ keys }) => keys)]) watch.observe(part);

  let showsKeys = true;
  function drawPageKeys(settings: Settings): void {
    const { help, replay, penalties, pause } = keySet(settings.keySet).both;
    // The keyboard has a key for it, and the focus must stay off the page.
    const pauseButton = el(
      'button',
      { type: 'button', tabindex: -1, class: 'pause-button' },
      ...pageEntry(pause, 'Pause').childNodes,
    );
    pauseButton.addEventListener('mousedown', (event) => event.preventDefault());
    pauseButton.addEventListener('click', onPause);
    pageKeys.replaceChildren(
      pageEntry(help, showsKeys ? 'Hide' : 'Keys'),
      ...(showsKeys ? [pageEntry(replay, 'Replay'), pageEntry(penalties, 'Penalties')] : []),
      pauseButton,
    );
  }

  return {
    element,
    start(match) {
      const { mode, settings } = match;
      last = settings;
      scores = {};
      board.start(mode);
      news.start({ ...FRIENDS, isDuel: true });
      announce('');
      for (const half of both) half.start(match);
      drawPageKeys(settings);
    },
    update(status, isFree, isFriendFree) {
      scores = status.scores;
      board.update(status);
      news.update(status);
      halves.left.update(seenBy(status, halves.left.team), isFree);
      halves.right.update(seenBy(status, halves.right.team), isFriendFree);
      if (both.some((half) => half.hasMovedCamera())) measure();
    },
    addEvents(events) {
      for (const half of both) half.addEvents(events.filter(({ team }) => team === half.team));
    },
    addMoments(moments) {
      news.addMoments(moments.filter(isAboutBoth));
      for (const half of both) half.addMoments(moments.filter(({ team }) => team === half.team));
      for (const moment of moments) {
        const words = spokenWords(moment, scores, FRIENDS);
        if (words) announce(words);
      }
    },
    setSettings(settings) {
      last = settings;
      for (const half of both) half.setSettings(settings);
      drawPageKeys(settings);
    },
    showKeys(shown) {
      showsKeys = shown;
      element.classList.toggle('has-keys', shown);
      for (const half of both) half.keys.hidden = !shown;
      if (last) drawPageKeys(last);
    },
    toggleLog() {
      for (const half of both) half.toggleLog();
    },
    pause() {
      news.pause();
      for (const half of both) half.pause();
    },
    resume() {
      news.resume();
      for (const half of both) half.resume();
    },
    stop() {
      news.stop();
      for (const half of both) half.stop();
    },
    // Two friends play for no step, in no drill, and nobody can go back.
    reachStep() {},
    setBest() {},
    setGap() {},
    forgetAfter() {},
  };
}

const isAboutBoth = ({ kind }: Moment): boolean => kind === 'lead' || kind === 'last-seconds';

/** One half: the robot of one player. */
function createHalf(side: Side) {
  const team = TEAM_AT[side];
  const counters = createCounters();
  const camera = el('strong', {});
  const setCamera = liveText(camera);
  const hint = createHintLine();
  const news = createMatchNews();
  const penalties = createPenaltyList();
  const countdown = createCountdown();
  const keyList = el('dl', {});
  const keys = el('div', { class: 'plate key-help' }, keyList);
  const element = el(
    'section',
    { class: `half half-${side}`, 'data-owner': team, 'aria-label': SIDE_NAMES[team] },
    counters.element,
    el(
      'div',
      { class: 'half-news' },
      el('div', { class: 'half-hint' }, hint.element),
      news.cards,
      penalties.element,
    ),
    el('div', { class: 'half-keys' }, keys),
    countdown.element,
  );
  let signs: KeySigns;
  let own: Pick<Settings, 'level' | 'camera'> & { pace: ReturnType<typeof paceOf> };
  let robot: RobotDefinition;
  let above = false;
  let hasMoved = false;

  const take = (settings: Settings): void => {
    const chosen = side === 'left' ? settings : settings.friend;
    const { level } = chosen;
    own = { level, camera: chosen.camera, pace: paceOf(chosen) };
    // The two may have found out in the pause that other keys work better.
    const set = keySet(settings.keySet);
    signs = friendSigns(set, side);
    keyList.replaceChildren(...friendKeyList(robot, level, signs, camera));
    penalties.setKey(nameOf(set.both.penalties));
  };

  return {
    element,
    team,
    keys,
    /** Where the keys begin, or the lower edge while they are hidden. */
    keysTop(): number {
      const { top } = keys.getBoundingClientRect();
      return top || element.getBoundingClientRect().bottom;
    },
    isAbove: () => above,
    /** True once after the view from above has begun or ended. */
    hasMovedCamera: () => hasMoved && !(hasMoved = false),
    start({ mode, robotOf, settings }: StartedMatch) {
      robot = robotOf((side === 'left' ? settings : settings.friend).robotId);
      take(settings);
      counters.reset();
      hint.set(NO_HINT);
      news.start({ team, isFriends: true, isDuel: false });
      penalties.start(mode.seconds, null);
      countdown.start(SIDE_NAMES[team], team);
    },
    update(status: Parameters<typeof counters.update>[0], isFree: boolean) {
      setCamera(isFree ? 'Free' : CAMERA_NAMES[own.camera]);
      const isAbove = !isFree && own.camera === 'top';
      if (isAbove !== above) {
        above = isAbove;
        hasMoved = true;
        element.classList.toggle('is-above', above);
      }
      counters.update(status);
      news.update(status);
      countdown.update(status);
      const { level, pace } = own;
      const driving = { level, pace, remaining: status.remaining };
      const warning = warningNow(status, driving, signs);
      const pull = pullNow(status.damage?.[team], driving, signs);
      hint.set(warning.text ? warning : { ...NO_HINT, text: pull });
    },
    setSettings: take,
    addEvents(events: Parameters<typeof news.addEvents>[0]) {
      news.addEvents(events);
      penalties.add(events);
    },
    addMoments: news.addMoments,
    toggleLog() {
      news.cards.hidden = penalties.toggle();
    },
    pause: news.pause,
    resume: news.resume,
    stop() {
      news.stop();
      countdown.stop();
    },
  };
}
