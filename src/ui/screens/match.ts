/**
 * The match display. It keeps to the top and bottom edges, because the student drives in the
 * middle. Nothing here can take the keyboard: Space and the arrow keys belong to the robot.
 */
import { BUMPER_HINT } from '../../control/bumper-hint';
import { needsRepair } from '../../control/repair';
import type { Pace } from '../../control/types';
import type { Instruction } from '../../modes/drill';
import type { ModeDefinition, Moment, SessionStatus } from '../../modes/types';
import { paceOf, SKILLS, type BestRun, type Skill } from '../../progress';
import type { CameraMode, Settings } from '../../progress/types';
import type { Edges } from '../../render/types';
import type { RobotDefinition } from '../../robots/types';
import type { RuleEvent } from '../../rules/types';
import { otherTeam, type Team } from '../../spec/field';
import { MAX_CARRIED, MAX_LOOSE } from '../../spec/rules';
import { damageNow, pullNow, type Driving } from '../logic/damage';
import { formatCount } from '../logic/format';
import { goalLine, type GoalLine } from '../logic/goal';
import { keyFor, pageKey } from '../logic/key-names';
import { isOver } from '../logic/phase';
import { spokenWords } from '../logic/spoken';
import { createSteadyLine } from '../logic/steady';
import { carriedLook, coneHint, holdHint, isFinalStretch, looseLook } from '../logic/warnings';
import { createCountdown } from '../parts/countdown';
import { createDecisionBoard } from '../parts/decision-board';
import { el, liveText, onChange } from '../parts/dom';
import { createDrillBoard } from '../parts/drill-board';
import { createDuelBoard } from '../parts/duel-board';
import { keycaps, keysInOrder, matchKeys } from '../parts/keycaps';
import { createMatchNews } from '../parts/match-news';
import { placeNews } from '../parts/news-place';
import { createCounter } from '../parts/numbers';
import { SKILL_NAMES } from '../parts/opponent-choice';
import { createPenaltyList } from '../parts/penalty-list';
import { CAMERA_NAMES } from '../parts/settings';
import { createSoloBoard } from '../parts/solo-board';
import { wipe } from '../parts/wipe';

export interface MatchScreen {
  readonly element: HTMLElement;
  /** `step`: the step of the learning path that the match is played for. */
  start(mode: ModeDefinition, robot: RobotDefinition, settings: Settings, step: Skill | null): void;
  reachStep(): void;
  /** `isFree`: the player holds the camera instead of using the chosen one. */
  update(status: SessionStatus, isFree: boolean): void;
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

/** After a step is done, for this many seconds of play: what now? */
const WHAT_NOW_SECONDS = 12;
const WHAT_NOW: GoalLine = { text: 'Play on, or end the match:', keys: [pageKey('pause')] };
const NOTHING: GoalLine = { text: '', keys: [] };
/** What going back costs, on the plate that counts it. */
const PRACTICE = 'Practice: no best score';

export function createMatch(onPause: () => void, onEdges: (edges: Edges) => void): MatchScreen {
  let mode: ModeDefinition | null = null;
  let team: Team = 'blue';
  let botName = '';
  let last: SessionStatus | null = null;
  let step: Skill | null = null;
  let level: Settings['level'] = 'easy';
  let pace: Pace = 'calm';
  /** Match time when the step was reached. */
  let reachedAt: number | null = null;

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
  const carried = createCounter('Carrying', MAX_CARRIED, carriedLook);
  const loose = createCounter('Loose on your side', MAX_LOOSE, looseLook);
  const counters = el('div', { class: 'plate counters' }, carried.element, loose.element);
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
  const showKeys = (shown: boolean): void => {
    keyHelp.hidden = !shown;
    keyHint.hidden = shown;
  };

  const nameOf = (one: Team): string => (one === team ? 'You' : 'Bot');
  const news = createMatchNews();
  const penalties = createPenaltyList();

  const spoken = el('p', { class: 'only-spoken', role: 'status' });
  const announce = liveText(spoken);
  const message = el('p', { class: 'plate message', hidden: true });
  let shownText = '';
  const setMessage = ({ text, keys }: GoalLine): void => {
    if (text === shownText) return;
    shownText = text;
    message.replaceChildren(
      text,
      ...(keys.length > 0 ? [keysInOrder(keys.map((key) => [key]))] : []),
    );
    message.hidden = text === '';
  };
  /** Said once for each move, with its keys. */
  const say = onChange((line: string) => line && announce(line));
  const spokenLine = ({ text, keys }: GoalLine): string => [text, keys.join(', ')].join(' ').trim();

  let steady = createSteadyLine();
  /** What to do now, in a drill or for a step of the path. */
  function moveOf(status: SessionStatus): GoalLine {
    if (status.drill) return drillLine(status.drill);
    if (!step) return NOTHING;
    if (reachedAt === null) return steady(goalLine(step, status, level), performance.now());
    return status.elapsed - reachedAt < WHAT_NOW_SECONDS ? WHAT_NOW : NOTHING;
  }
  const countdown = createCountdown();

  const left = el('div', { class: 'match-left' }, counters, rewinds);
  const board = el(
    'div',
    { class: 'board' },
    soloBoard.element,
    duelBoard.element,
    courseBoard.element,
    decisionBoard.element,
    news.banner,
  );
  const line = el('div', { class: 'message-line' }, message);
  const keys = el('div', { class: 'match-bottom' }, keyHelp, keyHint);
  const element = el(
    'section',
    { class: 'screen match', 'aria-label': 'Match display' },
    left,
    el('div', { class: 'match-middle' }, board, line),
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
    start(nextMode, robot, settings, nextStep) {
      mode = nextMode;
      last = null;
      step = nextStep;
      level = settings.level;
      pace = paceOf(settings);
      reachedAt = null;
      steady = createSteadyLine();
      team = 'blue';
      botName = `${SKILL_NAMES[settings.botSkill]} bot`;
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
      if (isDrill()) drillBoard.start(mode, { robotId: robot.id, pace: paceOf(settings) });
      // The steps of a drill already say what is in the hand and what lies where.
      counters.hidden = isDrill();
      news.start(isDuel());
      penalties.start(mode.seconds, isDuel() ? nameOf : null);
      announce('');
      say('');
      carried.set(0);
      loose.set(0);
      setMessage(NOTHING);
      countdown.start(isDuel() ? 'You are blue' : null);
      chosenCamera = settings.camera;
      setCamera(CAMERA_NAMES[chosenCamera]);
      keyList.replaceChildren(...matchKeys(robot, settings.level, mode));
      // The keys hide by themselves after the first match, and most drills come later.
      keyHint.replaceChildren(
        ...(isDrill() ? [hintFor('Again', pageKey('back'))] : []),
        hintFor('Keys', pageKey('help')),
      );
    },
    update(status, isFree) {
      const { phase, remaining, robot, drill } = status;
      last = status;
      setCamera(isFree ? 'Free' : CAMERA_NAMES[chosenCamera]);
      seeFromAbove(!isFree && chosenCamera === 'top');
      if (robot.team !== team) {
        team = robot.team;
        setNames();
      }
      (drill ? drillBoard : isDuel() ? duelBoard : soloBoard).update(status);
      news.update(status);
      carried.set(robot.carrying);
      loose.set(robot.loose, phase === 'running' && isFinalStretch(remaining));
      setRewinds(status.rewinds);
      countdown.update(status);
      if (drill) announce(spokenLine(drillLine(drill)));
      const driving = { level, pace, remaining };
      const text = messageOf(status, driving);
      // Also behind a warning, so that no old line comes back after it.
      const goal = moveOf(status);
      const move = text ? { text, keys: [] } : goal;
      const pull = pullNow(status.damage?.[robot.team], driving);
      setMessage(move.text ? move : { text: pull, keys: [] });
      if (!text && !drill && reachedAt === null) say(spokenLine(move));
    },
    reachStep() {
      if (!step || !last) return;
      reachedAt = last.elapsed;
      const text = `Step ${SKILLS.indexOf(step) + 1} done`;
      news.addStep(text);
      say(`${text}. ${spokenLine(WHAT_NOW)}`);
    },
    setBest: (best) => drillBoard.setBest(best),
    setGap: (gap) => drillBoard.setGap(gap),
    forgetAfter(time) {
      // What going back has changed shows at once.
      steady = createSteadyLine();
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
        const words = spokenWords(moment, last.scores, team);
        if (words) announce(words);
      }
    },
    setSettings(settings) {
      chosenCamera = settings.camera;
      pace = paceOf(settings);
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

const drillLine = ({ task, keys = [] }: Instruction): GoalLine => ({
  text: task,
  keys: keys.map(keyFor),
});

/** One line below the board, if there is something else to say than what to do now. */
function messageOf(status: SessionStatus, driving: Driving): string {
  const { robot, drill } = status;
  const damage = status.damage?.[robot.team];
  // The task of a drill that is over says why.
  if (isOver(status)) return drill?.task || 'Robots off. The pieces come to rest.';
  if (robot.rescueIn !== null) {
    const help = damage?.broken.length ? 'Repair' : 'Rescue';
    return `${help}: your robot drives again in ${Math.ceil(robot.rescueIn)}`;
  }
  // A drill is short, and its next move matters more than a hit without harm. The result counts those.
  const isHarmless = !damage || damage.broken.length === 0;
  const hits = drill && isHarmless ? '' : damageNow(damage, driving);
  // Hints for getting free come first, as long as the robot can still build.
  if (damage && needsRepair(damage.broken)) return hits;
  if (robot.isStuckOnBumper) return BUMPER_HINT;
  if (robot.wayFree) return holdHint(robot.wayFree);
  return robot.wayOffCone ? coneHint(robot.wayOffCone, drill !== undefined) : hits;
}
