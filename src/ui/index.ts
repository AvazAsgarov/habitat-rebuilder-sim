/** Menus and match display: shows one screen at a time over the canvas. */
import { PAGE_KEYS } from '../control';
import type { NextMatch } from '../modes/tournament';
import type { ModeDefinition, SessionStatus } from '../modes/types';
import type { RobotDefinition } from '../robots/types';
import { fitsTwo } from './logic/halves';
import { isOver } from './logic/phase';
import { remInPixels } from './parts/dom';
import { listenToRuleLinks, type RulePlace } from './parts/rule-link';
import { createSpeedLine } from './parts/speed-line';
import { createHome } from './screens/home';
import { createJudge } from './screens/judge';
import { createMatch } from './screens/match';
import { createMatchForTwo } from './screens/match-for-two';
import { createError, createLoading } from './screens/notice';
import { createPause } from './screens/pause';
import { createReplay } from './screens/replay';
import { createResult } from './screens/result';
import { createRulesPage } from './screens/rules';
import './styles/index.css';
import type { GameUi, UiActions, UiData } from './types';

type ScreenName =
  'home' | 'loading' | 'match' | 'pause' | 'replay' | 'result' | 'judging' | 'error';

export function createGameUi(root: HTMLElement, data: UiData, actions: UiActions): GameUi {
  const home = createHome(data, actions, () => openRules());
  const matchForOne = createMatch(
    () => actions.pause(),
    (edges) => actions.coverMatch(edges),
  );
  const matchForTwo = createMatchForTwo(
    () => actions.pause(),
    (edges, team) => actions.coverMatch(edges, team),
  );
  /** One robot has the whole picture, two friends have half of it each. Only one is in the page. */
  let match = matchForOne;
  /** Somebody ended the match in the pause menu. It runs on for a moment, and nobody drives. */
  let isEnding = false;
  const pause = createPause(data, actions, () => {
    isEnding = true;
    actions.finish();
  });
  const replay = createReplay(actions);
  const result = createResult(data, actions);
  const judge = createJudge(actions);
  const error = createError();
  const screens: Record<ScreenName, HTMLElement> = {
    home: home.element,
    loading: createLoading(),
    match: match.element,
    pause: pause.element,
    replay: replay.element,
    result: result.element,
    judging: judge.element,
    error: error.element,
  };
  for (const screen of Object.values(screens)) screen.hidden = true;
  const speedLine = createSpeedLine();
  const rules = createRulesPage();
  root.replaceChildren(...Object.values(screens), speedLine.element, rules.element);
  // In Safari on a Mac a click gives nothing the focus, and then Enter would start something else
  // than what was chosen last. In the match and the replay the keys belong to the robot.
  const focusClicked = ({ target }: Event): void =>
    (target as Element).closest<HTMLElement>('button, input')?.focus({ preventScroll: true });
  for (const page of [home, pause, result, rules])
    page.element.addEventListener('click', focusClicked, { capture: true });

  let current: ScreenName | null = null;
  let mode: ModeDefinition | null = null;
  let status: SessionStatus | null = null;
  let isCrew = false;
  let round: NextMatch | null = null;

  const robotOf = (robotId: string): RobotDefinition =>
    data.robots.find(({ id }) => id === robotId) ?? data.robots[0]!;

  /** Hidden screens are not displayed at all, so nothing in them can keep or take the focus. */
  const show = (name: ScreenName): void => {
    if (current === 'match' && name !== 'pause' && name !== 'replay') match.stop();
    current = name;
    root.dataset.screen = name;
    document.documentElement.classList.toggle(
      'has-halves',
      name === 'match' && match === matchForTwo,
    );
    for (const [key, screen] of Object.entries(screens)) screen.hidden = key !== name;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };

  /** A run that counts has to reach its result. One that does not has nothing to lose. */
  const canLeaveRun = (): boolean => !isOver(status) || status?.drill?.value === null;

  // A key of the display itself: in a drill the way back to its start.
  window.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code !== PAGE_KEYS.back || !mode?.drill) return;
    if (current === 'result') result.restartByKey(event.timeStamp);
    // Not in the pause menu: there the key looks like the way back, and would throw a run away.
    else if (current === 'match' && canLeaveRun()) actions.restart();
  });

  const openRules = (place?: RulePlace): void => {
    // A match to judge stands still already wherever it has a link to the rules.
    if (current === 'match') actions.pause();
    rules.open(home.treeValue(), place);
  };
  listenToRuleLinks(root, openRules);

  /** Two halves that are too narrow wait in the pause menu, which asks for a wider window. */
  const pauseIfNarrow = (): void => {
    if (current !== 'match' || match !== matchForTwo || isEnding) return;
    if (!fitsTwo(window.innerWidth)) actions.pause();
  };
  window.addEventListener('resize', pauseIfNarrow);

  return {
    showSpeedHelp: speedLine.show,
    showHome(settings, known, marks, day) {
      home.show(settings, known, marks, day);
      if (current === 'home') return;
      // Whoever has just opened the page was not driving, so their first press counts at once.
      const wasPlaying = current !== null;
      show('home');
      home.focus(wasPlaying);
    },
    openTournament: home.openTournament,
    showLoading() {
      show('loading');
    },
    showMatch(nextMode, settings, step = null, crew = false, nextRound = null) {
      mode = nextMode;
      status = null;
      isEnding = false;
      isCrew = crew;
      round = nextRound;
      match = mode.opponent === 'friend' ? matchForTwo : matchForOne;
      screens.match.replaceWith(match.element);
      screens.match = match.element;
      match.start({ mode, robotOf, settings, step, isCrew, round });
      show('match');
      // The game has to finish its own part of the change first.
      queueMicrotask(pauseIfNarrow);
    },
    updateMatch(nextStatus, isFree, isFriendFree = false) {
      status = nextStatus;
      match.update(nextStatus, isFree, isFriendFree);
      if (current === 'pause') pause.update(nextStatus);
    },
    showStepReached: matchForOne.reachStep,
    showBestRun: matchForOne.setBest,
    showGap: matchForOne.setGap,
    showKeys: (shown) => match.showKeys(shown),
    toggleLog: () => match.toggleLog(),
    setTextSize(size) {
      const { documentElement, activeElement } = document;
      if (documentElement.dataset.textSize === size) return;
      documentElement.dataset.textSize = size;
      // The question that was just answered moves with everything else.
      activeElement?.scrollIntoView({ block: 'nearest' });
    },
    rem: remInPixels,
    updateSettings(settings) {
      // The key for the sound works before the first match, too.
      if (mode) match.setSettings(settings);
      if (current === 'pause') pause.setVolume(settings.volume);
    },
    addEvents(events) {
      match.addEvents(events);
    },
    addMoments(moments) {
      match.addMoments(moments);
    },
    showPause(settings, isFree) {
      if (current === 'pause') return;
      match.pause();
      pause.show({ settings, mode, status, isFree, isCrew, rival: round?.rival ?? null });
      show('pause');
      pause.focus();
    },
    hidePause() {
      if (current !== 'pause') return;
      show('match');
      match.setSettings(pause.settings());
      match.resume();
      queueMicrotask(pauseIfNarrow);
    },
    openReplay(replayData) {
      match.pause();
      replay.open(replayData, round?.rival.name ?? null);
      show('replay');
      replay.focus();
    },
    drawReplay: replay.draw,
    openJudge(about) {
      judge.open(about);
      show('judging');
    },
    drawJudge: judge.draw,
    showJudged: judge.showResult,
    forgetAfter: matchForOne.forgetAfter,
    showLab: home.showLab,
    returnToLab() {
      show('home');
      home.focusLab();
    },
    returnToResult() {
      show('result');
      result.focusReplay();
    },
    showResult(matchResult, about) {
      result.show(matchResult, about);
      show('result');
      result.focus();
    },
    showError(what) {
      show('error');
      error.show(what);
    },
  };
}
