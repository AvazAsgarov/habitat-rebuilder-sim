/** The pause menu: what to do next on the left, the keys and the way to a tree on the right. */
import { SIDES, TEAM_AT, type Side } from '../../control';
import { allowsRewind } from '../../modes';
import type { Rival } from '../../modes/tournament';
import type { ModeDefinition, SessionStatus } from '../../modes/types';
import { paceOf } from '../../progress';
import type { Settings, Volume } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import { otherTeam } from '../../spec/field';
import { penaltiesOf } from '../logic/bill';
import { runFacts } from '../logic/drill';
import { formatClock, formatPoints } from '../logic/format';
import { pageKey } from '../logic/key-names';
import { fitsTwo, TOO_NARROW } from '../logic/halves';
import { LEVEL_NAMES } from '../logic/names';
import { choiceOf, choose } from '../logic/people';
import { QUIET_MS } from '../logic/quiet';
import { SIDE_NAMES } from '../logic/team-words';
import { el, walkWithArrows } from '../parts/dom';
import { duelRules } from '../parts/duel-rules';
import { createFullScreenButton } from '../parts/full-screen';
import { createKeyCheck } from '../parts/key-check';
import { keycaps, keyOverview } from '../parts/keycaps';
import { SKILL_NAMES } from '../parts/opponent-choice';
import { ruleLink } from '../parts/rule-link';
import { quietButtons } from '../parts/quiet-buttons';
import { treeRecipe } from '../parts/recipe';
import {
  cameraChoice,
  paceChoice,
  qualityChoice,
  textChoice,
  volumeChoice,
} from '../parts/settings';
import { mainButton, sheet } from '../parts/sheet';
import { tabs } from '../parts/tabs';
import { twoKeys, twoRecipes } from '../parts/two-help';
import type { UiActions, UiData } from '../types';

/** The pages that do not fit every match: two robots, and two people at the keyboard. */
const DUEL_PAGE = 2;
const CHECK_PAGE = 3;

export interface Paused {
  readonly settings: Settings;
  readonly mode: ModeDefinition | null;
  readonly status: SessionStatus | null;
  /** The camera was turned by hand. */
  readonly isFree: boolean;
  /** Two people share the robot. */
  readonly isCrew: boolean;
  /** In a tournament: the team of the other robot. */
  readonly rival: Rival | null;
}

const fact = (name: string, value: string): HTMLElement =>
  el('span', {}, `${name} `, el('strong', {}, value));

export interface PauseScreen {
  readonly element: HTMLElement;
  /** The match changed behind the menu: the player went back. */
  update(status: SessionStatus): void;
  /** A key changed the sound. */
  setVolume(volume: Volume): void;
  show(paused: Paused): void;
  /** With everything that the player has changed here. */
  settings(): Settings;
  focus(): void;
}

export function createPause(
  { robots }: UiData,
  actions: UiActions,
  finish: () => void,
): PauseScreen {
  let settings: Settings;
  let isCrew = false;
  let shownMode: ModeDefinition | null = null;
  /** The name on the scoreboard. */
  let botName = 'Bot';
  const change = (part: Partial<Settings>): void => {
    settings = { ...settings, ...part };
    actions.changeSettings(settings);
  };
  const pace = paceChoice('pause', change);
  const friendPaceOf = (side: Side, name: string) =>
    paceChoice(
      name,
      (part) => change(choose(shared(), side, part)),
      `${SIDE_NAMES[TEAM_AT[side]]} speed`,
    );
  const ownPace = friendPaceOf('left', 'pause-blue');
  const friendPace = friendPaceOf('right', 'pause-red');
  friendPace.element.dataset.owner = 'red';
  const quality = qualityChoice('pause', change);
  const volume = volumeChoice('pause', change);
  const text = textChoice('pause', change);
  const camera = cameraChoice('pause', ({ camera }) => {
    settings = { ...settings, camera: camera! };
    actions.chooseCamera(camera!);
  });

  const resume = mainButton('Continue');
  resume.addEventListener('click', () => actions.resume());
  const tooNarrow = el('p', { class: 'too-narrow', role: 'status' }, TOO_NARROW);
  const option = (
    act: () => void,
    label: string | Node,
    ...notes: (string | Node)[]
  ): HTMLButtonElement => {
    const button = el(
      'button',
      { type: 'button', class: 'button button-row' },
      el('strong', {}, label),
      ...notes.map((note) => el('span', {}, note)),
    );
    button.addEventListener('click', act);
    return button;
  };
  const replay = option(() => actions.openReplay(), 'Replay', keycaps([pageKey('replay')]));
  const rewind = option(
    () => actions.rewind(),
    '5 seconds back',
    'Practice',
    keycaps([pageKey('back')]),
  );
  const starting = document.createTextNode('');
  const finishing = document.createTextNode('');
  const ending = document.createTextNode('');
  const end = option(finish, finishing, ending);
  const restart = option(() => actions.restart(), starting);
  const leaving = el('span', { id: 'unsaved' });
  const menu = el(
    'div',
    { class: 'menu' },
    resume,
    el('div', { class: 'menu-row' }, replay, rewind),
    end,
    el(
      'div',
      { class: 'unsaved', role: 'group', 'aria-labelledby': 'unsaved' },
      leaving,
      restart,
      option(() => actions.quit(), 'Leave'),
    ),
  );
  walkWithArrows(menu);

  const playing = el('p', { class: 'played-with' });
  const facts = el('p', { class: 'facts' });
  const keys = el('div', { class: 'scroll' });
  const recipe = el('div', { class: 'scroll' });
  const keyCheck = createKeyCheck('pause', robots, change, () => {
    showHelp();
    pages.open(0);
    // Somebody may still press the keys of the check.
    guard.arm(QUIET_MS);
    resume.focus({ preventScroll: true });
  });
  const pages = tabs(
    'pause',
    [
      { title: 'Keys', content: keys },
      { title: 'How to build a tree', content: recipe },
      { title: 'Two robots', content: el('div', { class: 'scroll' }, duelRules()) },
      { title: 'Keyboard check', content: el('div', { class: 'scroll' }, keyCheck.element) },
    ],
    (index) => index === CHECK_PAGE && keyCheck.start(shared(), 'Done'),
  );
  const element = el(
    'section',
    { class: 'screen pause', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' },
    sheet(
      'wide',
      el(
        'div',
        { class: 'column-main' },
        el('header', {}, el('h1', {}, 'Paused'), ruleLink('Rules'), createFullScreenButton()),
        playing,
        facts,
        tooNarrow,
        menu,
        el(
          'div',
          { class: 'settings in-rows' },
          ...[pace, ownPace, friendPace, camera, volume, text, quality].map(
            ({ element }) => element,
          ),
        ),
      ),
      el('div', { class: 'column-side' }, pages.element),
    ),
  );
  const guard = quietButtons(element);

  const isFriends = (): boolean => shownMode?.opponent === 'friend';
  /** `crew` in the settings is only what the two chose last, and here counts who plays. */
  const shared = (): Settings => ({ ...settings, crew: isCrew });
  const robotOf = (robotId: string): RobotDefinition =>
    robots.find(({ id }) => id === robotId) ?? robots[0]!;

  function showHelp(): void {
    const { robotId, level } = settings;
    const robot = robotOf(robotId);
    const areTwo = isFriends() || isCrew;
    const canRewind = shownMode !== null && allowsRewind(shownMode);
    keys.replaceChildren(
      areTwo ? twoKeys(shared(), robots, canRewind) : keyOverview(robot, level, shownMode),
    );
    recipe.replaceChildren(areTwo ? twoRecipes(shared(), robots) : treeRecipe(robot, level));
  }

  const checkWidth = (): void => {
    const isNarrow = isFriends() && !fitsTwo(window.innerWidth);
    tooNarrow.hidden = !isNarrow;
    resume.disabled = isNarrow;
  };
  window.addEventListener('resize', checkWidth);

  /** Where the match stands. */
  function update(status: SessionStatus | null): void {
    const drill = shownMode?.drill;
    const own = status?.scores[status.robot.team];
    const bot = status?.scores[otherTeam(status.robot.team)];
    const left = status?.remaining ?? null;
    const points = (name: string, value = 0): HTMLElement => fact(name, formatPoints(value));
    facts.replaceChildren(
      ...[
        left === null ? null : el('span', {}, el('strong', {}, formatClock(left)), ' left'),
        ...(drill
          ? runFacts(status?.drill, drill.measure).map((args) => fact(...args))
          : [
              points(isFriends() ? SIDE_NAMES.blue : bot ? 'You' : 'Score', own?.total),
              bot ? points(isFriends() ? SIDE_NAMES.red : botName, bot.total) : null,
              isFriends()
                ? null
                : bot && own
                  ? points('Your penalties', penaltiesOf(own))
                  : points('Penalties', own?.playPenalties),
            ]),
      ].filter((fact) => fact !== null),
    );
    const isOnRewind = document.activeElement === rewind;
    replay.disabled = !status?.elapsed;
    rewind.disabled = !status?.canRewind;
    // Back at the start the button has nothing left to do, and the keyboard needs another one.
    if (isOnRewind && rewind.disabled) resume.focus({ preventScroll: true });
  }

  return {
    element,
    update,
    setVolume(value) {
      settings = { ...settings, volume: value };
      volume.set(value);
    },
    show(paused) {
      const { mode, status } = paused;
      ({ settings, isCrew } = paused);
      shownMode = mode;
      const { level } = settings;
      const drill = mode?.drill;
      const areFriends = isFriends();
      pace.set(paceOf(settings));
      ownPace.set(choiceOf(shared(), 'left').pace);
      friendPace.set(choiceOf(shared(), 'right').pace);
      pace.element.hidden = areFriends;
      ownPace.element.hidden = friendPace.element.hidden = !areFriends;
      // Each of two friends has a key for it, and the row would not say whose camera it is.
      camera.element.hidden = areFriends;
      quality.set(settings.quality);
      volume.set(settings.volume);
      text.set(settings.textSize);
      camera.set(paused.isFree ? null : settings.camera);
      const left = status?.remaining ?? null;
      const isBotThere = mode?.opponent !== undefined && !areFriends;
      botName = paused.rival?.name ?? 'Bot';
      const bot = paused.rival?.name ?? `the ${SKILL_NAMES[settings.botSkill]} bot`;
      const against = isBotThere ? ` against ${bot}` : '';
      const together = isCrew ? ', one robot together' : '';
      const robot = (robotId: string): HTMLElement => el('strong', {}, robotOf(robotId).name);
      playing.replaceChildren(
        ...(areFriends
          ? SIDES.flatMap((side) => {
              const chosen = choiceOf(shared(), side);
              const who = `${SIDE_NAMES[TEAM_AT[side]]}: `;
              return [who, robot(chosen.robotId), `, ${LEVEL_NAMES[chosen.level]}. `];
            })
          : [
              robot(settings.robotId),
              `, ${LEVEL_NAMES[level]}. ${mode?.title ?? ''}${against}${together}.`,
            ]),
      );
      pages.offer(DUEL_PAGE, (isBotThere || areFriends) && !drill);
      pages.offer(CHECK_PAGE, areFriends || isCrew);
      finishing.data = drill ? 'End the run' : 'End and count the score';
      ending.data = drill
        ? drill.situations
          ? 'Your points stay as they are'
          : 'Unfinished, it earns no star'
        : (isBotThere || areFriends) && left
          ? 'Then nobody wins'
          : 'Saved in your results';
      starting.data = drill ? 'Again' : 'Start again';
      // A match of a tournament is played to its end, or it does not count.
      end.hidden = restart.hidden = paused.rival !== null;
      leaving.textContent = paused.rival
        ? 'This match begins again, with other pieces'
        : 'Without saving';
      rewind.hidden = mode === null || !allowsRewind(mode);
      update(status);
      showHelp();
      checkWidth();
    },
    settings: () => settings,
    focus() {
      // One of two people asks for it, or it comes by itself when another window is in front.
      const isSurprise = isCrew || isFriends() || !document.hasFocus();
      if (isSurprise) guard.arm(QUIET_MS);
      else guard.ask();
      // A check that nobody finished must not listen to the keys behind the next pause.
      if (keyCheck.element.offsetParent !== null) pages.open(0);
      resume.focus({ preventScroll: true });
    },
  };
}
