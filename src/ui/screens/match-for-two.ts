/**
 * The match display for two friends. Each half has everything that is about its own robot at its
 * outer edge, away from the robot in the middle and from the other half. Only the clock, both scores
 * and the keys of the page belong to both, and they lie over the line between the halves.
 */
import { keySet, SIDES, TEAM_AT, type Side } from '../../control';
import { seenBy } from '../../modes';
import type { Moment, Scores } from '../../modes/types';
import { friendOn, paceOf } from '../../progress';
import type { Settings } from '../../progress/types';
import type { Edges } from '../../render/types';
import type { RobotDefinition } from '../../robots/types';
import type { Team } from '../../spec/field';
import { pullNow } from '../logic/damage';
import { edgesBehind } from '../logic/display-edges';
import { NO_HINT, treeHint, warningNow } from '../logic/hints';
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

const FRIENDS = { team: 'blue', isFriends: true } as const;

/** In the size of the text: room above the keys for a hint, or for the line of a card. */
const HINT_HEIGHT = 2.9;

export function createMatchForTwo(
  onPause: () => void,
  onEdges: (edges: Edges, team: Team) => void,
): MatchScreen {
  const board = createDuelBoard();
  board.setNames({ blue: SIDE_NAMES.blue, red: SIDE_NAMES.red });
  /** Only what is about both. The cards lie in the halves. */
  const news = createMatchNews();
  const countdown = createCountdown();
  const boardPlace = el('div', { class: 'board' }, board.element, news.banner, countdown.element);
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
    const board = boardPlace.getBoundingClientRect().bottom;
    for (const half of both) {
      const keys = half.keysTop();
      onEdges(edgesBehind({ height, keys, board, hint: HINT_HEIGHT * rem }), half.team);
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
      countdown.start();
      for (const half of both) half.start(match);
      drawPageKeys(settings);
    },
    update(status, isFree, isFriendFree) {
      scores = status.scores;
      board.update(status);
      news.update(status);
      countdown.update(status);
      const { left, right } = halves;
      const leftMoved = left.update(seenBy(status, left.team), isFree);
      const rightMoved = right.update(seenBy(status, right.team), isFriendFree);
      if (leftMoved || rightMoved) measure();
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
      countdown.stop();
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
  const keyList = el('dl', {});
  const keys = el('div', { class: 'plate key-help' }, keyList);
  const hintPlace = el('div', { class: 'hint-place' }, hint.element);
  const newsPlace = el('div', { class: 'half-news' }, news.cards, penalties.element);
  const element = el(
    'section',
    { class: `half half-${side}`, 'data-owner': team, 'aria-label': SIDE_NAMES[team] },
    counters.element,
    newsPlace,
    el('div', { class: 'half-keys' }, hintPlace, keys),
  );
  let signs: KeySigns;
  let own: Pick<Settings, 'level' | 'camera'> & { pace: ReturnType<typeof paceOf> };
  let robot: RobotDefinition;
  let above = false;

  const take = (settings: Settings): void => {
    const { level, pace, camera: chosen } = friendOn(settings, side);
    own = { level, camera: chosen, pace: paceOf({ level, pace }) };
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
    /** Where the keys begin, or those of the page while these are hidden. */
    keysTop: (): number => hintPlace.getBoundingClientRect().bottom,
    start({ mode, robotOf, settings }: StartedMatch) {
      robot = robotOf(friendOn(settings, side).robotId);
      take(settings);
      counters.reset();
      hint.set(NO_HINT);
      news.start({ team, isFriends: true, isDuel: false });
      penalties.start(mode.seconds, null);
    },
    /** True when the view from above has begun or ended: the display then hides other parts. */
    update(status: Parameters<typeof counters.update>[0], isFree: boolean): boolean {
      setCamera(isFree ? 'Free' : CAMERA_NAMES[own.camera]);
      const isAbove = !isFree && own.camera === 'top';
      const hasMoved = isAbove !== above;
      if (hasMoved) {
        above = isAbove;
        // The field fills the half then, and a card is only a line above the keys.
        if (above) hintPlace.append(news.cards);
        else newsPlace.prepend(news.cards);
      }
      counters.update(status);
      news.update(status);
      const { level, pace } = own;
      const { isRescueFree } = status.robot;
      const driving = { level, pace, remaining: status.remaining, isRescueFree };
      const warning = warningNow(status, driving, signs);
      const pull = pullNow(status.damage?.[team], driving, signs);
      const tree = treeHint(status, robot, driving, signs);
      hint.set(warning.text ? warning : tree.text ? tree : { ...NO_HINT, text: pull });
      return hasMoved;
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
    stop: news.stop,
  };
}
