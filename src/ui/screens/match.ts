/**
 * The match display. It keeps to the top and bottom edges, because the student drives in the
 * middle. Nothing here can take the keyboard: Space and the arrow keys belong to the robot.
 */
import { keySet } from '../../control';
import type { Pace } from '../../control/types';
import type { Instruction } from '../../modes/drill';
import type { NextMatch } from '../../modes/tournament';
import type { ModeDefinition, Moment, SessionStatus } from '../../modes/types';
import { paceOf, SKILLS, type BestRun, type Skill } from '../../progress';
import type { CameraMode, Settings } from '../../progress/types';
import type { Edges } from '../../render/types';
import type { RobotDefinition } from '../../robots/types';
import type { RuleEvent } from '../../rules/types';
import { otherTeam, type Team } from '../../spec/field';
import { CALLS, CallWatch } from '../logic/calls';
import { pullNow } from '../logic/damage';
import { formatCount } from '../logic/format';
import { goalLine } from '../logic/goal';
import { NO_HINT, treeHint, warningNow, type Hint } from '../logic/hints';
import { ALONE, crewSigns, keyFor, nameOf as nameOfKey, pageKey } from '../logic/key-names';
import { spokenWords } from '../logic/spoken';
import { createSteadyLine } from '../logic/steady';
import { SIDE_NAMES, sideOf, withName } from '../logic/team-words';
import { matchName } from '../logic/tournament-words';
import { createCountdown } from '../parts/countdown';
import { createCounters } from '../parts/counters';
import { createDecisionBoard } from '../parts/decision-board';
import { el, liveText, onChange } from '../parts/dom';
import { createDrillBoard } from '../parts/drill-board';
import { createDuelBoard } from '../parts/duel-board';
import { createHintLine, spokenHint } from '../parts/hint-line';
import { crewKeyList, keycaps, matchKeys } from '../parts/keycaps';
import { createMatchNews } from '../parts/match-news';
import { placeNews } from '../parts/news-place';
import { SKILL_NAMES } from '../parts/opponent-choice';
import { createPenaltyList } from '../parts/penalty-list';
import { CAMERA_NAMES } from '../parts/settings';
import { createSoloBoard } from '../parts/solo-board';
import { wipe } from '../parts/wipe';

export interface StartedMatch {
  readonly mode: ModeDefinition;
  readonly robotOf: (robotId: string) => RobotDefinition;
  readonly settings: Settings;
  /** The step of the learning path that the match is played for. */
  readonly step: Skill | null;
  /** Two people share the robot. */
  readonly isCrew: boolean;
  /** In a tournament: which match it is, and against whom. */
  readonly round: NextMatch | null;
}

export interface MatchScreen {
  readonly element: HTMLElement;
  start(match: StartedMatch): void;
  /** `next`: the display goes on with this step. */
  reachStep(next: Skill | null): void;
  /** `isFree`: the player holds the camera instead of using the chosen one, or the friend does. */
  update(status: SessionStatus, isFree: boolean, isFriendFree: boolean): void;
  /** The best run of a drill so far. */
  setBest(best: BestRun | null): void;
  /** Seconds behind it, negative for ahead. */
  setGap(gap: number | null): void;
  /** The player went back: nothing may speak of the lost seconds any more. */
  forgetAfter(time: number): void;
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

/** After a step with none to follow it in this match, for this many seconds of play: what now? */
const WHAT_NOW_SECONDS = 12;
const WHAT_NOW: Hint = { text: 'Play on, or end the match:', keys: [pageKey('pause')] };
/** What going back costs, on the plate that counts it. */
const PRACTICE = 'Practice: no best score';

export function createMatch(onPause: () => void, onEdges: (edges: Edges) => void): MatchScreen {
  let mode: ModeDefinition | null = null;
  let team: Team = 'blue';
  /** On the scoreboard. */
  let botName = '';
  /** The team of the other robot, in a tournament. */
  let rival: string | null = null;
  let last: SessionStatus | null = null;
  let step: Skill | null = null;
  let level: Settings['level'] = 'easy';
  let pace: Pace = 'calm';
  /** Match time when the step was reached. */
  let reachedAt: number | null = null;
  /** Only for two people who share the robot. */
  let calls: CallWatch | null = null;
  let signs = ALONE;
  let ownRobot: RobotDefinition;

  const soloBoard = createSoloBoard();
  const duelBoard = createDuelBoard();
  const courseBoard = createDrillBoard();
  const decisionBoard = createDecisionBoard();
  /** The one for this drill. */
  let drillBoard = courseBoard;
  const isDrill = (): boolean => mode?.drill !== undefined;
  /** Two scores count. In a drill against the bot they do not. */
  const isDuel = (): boolean => mode?.opponent !== undefined && !isDrill();

  // Counters
  const counters = createCounters();
  const rewindCount = el('strong', {});
  const rewinds = el(
    'p',
    { class: 'plate rewinds', hidden: true },
    rewindCount,
    el('span', {}, PRACTICE),
  );
  const setRewinds = onChange((count: number) => {
    rewinds.hidden = count === 0;
    rewindCount.textContent = formatCount(count, 'rewind');
    if (count > 0) announce(`${rewindCount.textContent}. ${PRACTICE}`);
  });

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
  // What is left when the keys are hidden.
  const keyHint = el('p', { class: 'plate key-hint' });
  const hintFor = (text: string, key: string): HTMLElement =>
    el('span', {}, el('span', {}, text), keycaps([key]));
  /** A crew may have found out in the pause that other keys work better. */
  function drawKeys({ keySet: id, driver }: Settings): void {
    const set = keySet(id);
    signs = calls ? crewSigns(set, driver) : ALONE;
    penalties.setKey(calls ? nameOfKey(set.both.penalties) : pageKey('penalties'));
    keyList.replaceChildren(
      ...(calls ? crewKeyList(ownRobot, level, set, driver) : matchKeys(ownRobot, level, mode!)),
    );
  }
  const showKeys = (shown: boolean): void => {
    keyHelp.hidden = !shown;
    keyHint.hidden = shown;
  };

  const nameOf = (one: Team): string =>
    withName(SIDE_NAMES[sideOf(one, { team, isFriends: false })], rival);
  const news = createMatchNews();
  const penalties = createPenaltyList();

  const spoken = el('p', { class: 'only-spoken', role: 'status' });
  const announce = liveText(spoken);
  const hint = createHintLine(() => calls !== null);
  /** Said once for each move, with its keys. */
  const say = onChange((line: string) => line && announce(line));

  let steady = createSteadyLine();
  /** What to do now, in a drill or for a step of the path. */
  function moveOf(status: SessionStatus): Hint {
    if (status.drill) return drillLine(status.drill);
    if (!step) return NO_HINT;
    if (reachedAt === null) return steady(goalLine(step, status, level), performance.now());
    return status.elapsed - reachedAt < WHAT_NOW_SECONDS ? WHAT_NOW : NO_HINT;
  }
  const countdown = createCountdown();

  const left = el('div', { class: 'match-left' }, counters.element, rewinds);
  const board = el(
    'div',
    { class: 'board' },
    soloBoard.element,
    duelBoard.element,
    courseBoard.element,
    decisionBoard.element,
    news.banner,
    countdown.element,
  );
  const line = el('div', { class: 'hint-place' }, hint.element);
  const cardColumn = el('div', { class: 'card-column' }, news.cards, penalties.element);
  const keys = el('div', { class: 'match-keys' }, keyHelp, keyHint);
  const element = el(
    'section',
    { class: 'screen match', 'aria-label': 'Match display' },
    left,
    board,
    el('div', { class: 'match-right' }, tools, cardColumn),
    el('div', { class: 'match-bottom' }, line, keys),
    spoken,
  );
  const seeFromAbove = placeNews(
    {
      display: element,
      left,
      counters: counters.element,
      board,
      banner: news.banner,
      hint: hint.element,
      cards: news.cards,
      column: cardColumn,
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
    start({ mode: nextMode, robotOf, settings, step: nextStep, isCrew, round }) {
      mode = nextMode;
      last = null;
      step = nextStep;
      ownRobot = robotOf(settings.robotId);
      calls = isCrew ? new CallWatch() : null;
      level = settings.level;
      pace = paceOf(settings);
      reachedAt = null;
      steady = createSteadyLine();
      team = settings.side;
      rival = round?.rival.name ?? null;
      botName = rival ?? `${SKILL_NAMES[settings.botSkill]} bot`;
      setNames();
      element.classList.toggle('is-duel', isDuel());
      element.classList.toggle('is-drill', isDrill());
      soloBoard.element.hidden = isDuel() || isDrill();
      duelBoard.element.hidden = !isDuel();
      drillBoard.element.hidden = true;
      drillBoard = mode.drill?.situations ? decisionBoard : courseBoard;
      drillBoard.element.hidden = !isDrill();
      soloBoard.start(mode);
      duelBoard.start(mode);
      if (isDrill()) drillBoard.start(mode, { robotId: ownRobot.id, pace: paceOf(settings) });
      // The steps of a drill already say what is in the hand and what lies where.
      counters.element.hidden = isDrill();
      news.start({ team, isFriends: false, isDuel: isDuel(), rival });
      penalties.start(mode.seconds, isDuel() ? nameOf : null);
      announce('');
      say('');
      counters.reset();
      hint.set(NO_HINT);
      countdown.start(round ? matchName(round) : undefined);
      chosenCamera = settings.camera;
      setCamera(CAMERA_NAMES[chosenCamera]);
      drawKeys(settings);
      // The keys hide by themselves after the first match, and most drills come later.
      keyHint.replaceChildren(
        ...(isDrill() ? [hintFor('Again', pageKey('back'))] : []),
        hintFor('Keys', pageKey('help')),
      );
    },
    update(status, isFree) {
      const { remaining, drill } = status;
      last = status;
      setCamera(isFree ? 'Free' : CAMERA_NAMES[chosenCamera]);
      seeFromAbove(!isFree && chosenCamera === 'top');
      (drill ? drillBoard : isDuel() ? duelBoard : soloBoard).update(status);
      news.update(status);
      counters.update(status);
      setRewinds(status.rewinds);
      countdown.update(status);
      if (drill) announce(spokenHint(drillLine(drill)));
      // In a drill a rescue ends the run, wherever it is.
      const isRescueFree = !drill && status.robot.isRescueFree;
      const driving = { level, pace, remaining, isRescueFree };
      const warning = warningNow(status, driving, signs);
      // Also behind a warning, so that no old line comes back after it.
      const goal = moveOf(status);
      const call = calls?.now(status);
      // The driver may leave when the operator has it. Then comes how to drive.
      const tree = call === CALLS['got-it'] ? NO_HINT : treeHint(status, ownRobot, driving, signs);
      const move = warning.text ? warning : tree.text ? tree : goal;
      const pull = pullNow(status.damage?.[team], driving, signs);
      if (move.text) hint.set(move);
      else if (call && level === 'easy') hint.set({ ...NO_HINT, call });
      else hint.set({ ...NO_HINT, text: pull });
      if (!warning.text && !drill && reachedAt === null) say(spokenHint(move));
    },
    reachStep(next) {
      if (!step || !last) return;
      const text = `Step ${SKILLS.indexOf(step) + 1} done`;
      news.addStep(text);
      steady = createSteadyLine();
      if (next) step = next;
      else reachedAt = last.elapsed;
      say(`${text}. ${spokenHint(moveOf(last))}`);
    },
    setBest: (best) => drillBoard.setBest(best),
    setGap: (gap) => drillBoard.setGap(gap),
    forgetAfter(time) {
      // What going back has changed shows at once.
      steady = createSteadyLine();
      if (reachedAt !== null) reachedAt = Math.min(reachedAt, time);
      news.forget();
      penalties.forgetAfter(time);
      wipe(element);
    },
    addEvents(events) {
      news.addEvents(events);
      penalties.add(events);
    },
    addMoments(moments) {
      // Points come and go in a drill too, but nobody counts them there.
      if (isDrill()) return;
      news.addMoments(moments);
      if (!isDuel() || !last) return;
      for (const moment of moments) {
        const words = spokenWords(moment, last.scores, { team, isFriends: false });
        if (words) announce(withName(words, rival));
      }
    },
    setSettings(settings) {
      chosenCamera = settings.camera;
      pace = paceOf(settings);
      drawKeys(settings);
    },
    pause: news.pause,
    resume: news.resume,
    stop() {
      news.stop();
      countdown.stop();
    },
    showKeys,
    toggleLog() {
      if (isDrill()) return;
      news.cards.hidden = penalties.toggle();
    },
  };
}

const drillLine = ({ task, keys = [] }: Instruction): Hint => ({
  text: task,
  keys: keys.map(keyFor),
});
