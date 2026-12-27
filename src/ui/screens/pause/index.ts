/** The pause menu: what to do next on the left, the keys and the way to a tree on the right. */
import { TEAM_AT, type Side } from '../../../control';
import type { Pace } from '../../../control/types';
import { allowsRewind } from '../../../modes';
import type { Rival } from '../../../modes/tournament';
import type { ModeDefinition, SessionStatus } from '../../../modes/types';
import type { Settings, Volume } from '../../../progress/types';
import { pageKey } from '../../logic/key-names';
import { fitsTwo, TOO_NARROW } from '../../logic/halves';
import { choiceOf, choose } from '../../logic/people';
import { CAMERA, PACE, QUALITY, TEXT, VOLUME } from '../../logic/questions';
import { QUIET_MS } from '../../logic/quiet';
import { SIDE_NAMES } from '../../logic/team-words';
import { button } from '../../parts/button';
import { el, walkWithArrows } from '../../parts/dom';
import { createFullScreenButton } from '../../parts/full-screen';
import { keycaps } from '../../parts/keycaps';
import { ruleLink } from '../../parts/rule-link';
import { quietButtons } from '../../parts/quiet-buttons';
import { askSetting, type Setting } from '../../parts/settings';
import { mainButton, sheet } from '../../parts/sheet';
import type { UiActions, UiData } from '../../types';
import { createHelp } from './help';
import { playedWith, standing } from './standing';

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

export function createPause(data: UiData, actions: UiActions, finish: () => void): PauseScreen {
  let settings: Settings;
  /** As the match stopped. `settings` goes on from there. */
  let paused: Paused | null = null;
  /** `crew` in the settings is only what the two chose last, and here counts who plays. */
  const shared = (): Settings => ({ ...settings, crew: paused?.isCrew ?? false });
  const change = (part: Partial<Settings>): void => {
    settings = { ...settings, ...part };
    actions.changeSettings(settings);
  };
  const pace = askSetting(PACE, 'pause', change);
  const friendPace = (side: Side): Setting => {
    const question = {
      ...PACE,
      title: `${SIDE_NAMES[TEAM_AT[side]]} speed`,
      read: (now: Settings) => choiceOf(now, side).pace,
      answer: (pace: Pace) => choose(shared(), side, { pace }),
    };
    return askSetting(question, `pause-${TEAM_AT[side]}`, change);
  };
  const [bluePace, redPace] = [friendPace('left'), friendPace('right')];
  redPace.element.dataset.owner = 'red';
  const camera = askSetting(CAMERA, 'pause', (part) => {
    settings = { ...settings, ...part };
    actions.chooseCamera(settings.camera);
  });
  const volume = askSetting(VOLUME, 'pause', change);
  const text = askSetting(TEXT, 'pause', change);
  const quality = askSetting(QUALITY, 'pause', change);
  const settingRows = [pace, bluePace, redPace, camera, volume, text, quality];

  const resume = mainButton('Continue');
  resume.addEventListener('click', () => actions.resume());
  const tooNarrow = el('p', { class: 'too-narrow', role: 'status' }, TOO_NARROW);
  const option = (
    act: () => void,
    label: string | Node,
    ...notes: (string | Node)[]
  ): HTMLButtonElement =>
    button(
      'button button-row',
      act,
      el('strong', {}, label),
      ...notes.map((note) => el('span', {}, note)),
    );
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
  const help = createHelp(data, shared, change, () => {
    // Somebody may still press the keys of the check.
    guard.arm(QUIET_MS);
    resume.focus({ preventScroll: true });
  });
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
        el('div', { class: 'settings in-rows' }, ...settingRows.map(({ element }) => element)),
      ),
      el('div', { class: 'column-side' }, help.element),
    ),
  );
  const guard = quietButtons(element);

  const isFriends = (): boolean => paused?.mode?.opponent === 'friend';

  const checkWidth = (): void => {
    const isNarrow = isFriends() && !fitsTwo(window.innerWidth);
    tooNarrow.hidden = !isNarrow;
    resume.disabled = isNarrow;
  };
  window.addEventListener('resize', checkWidth);

  function update(status: SessionStatus | null): void {
    facts.replaceChildren(...standing(paused!, status));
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
      volume.show(settings);
    },
    show(next) {
      paused = next;
      ({ settings } = next);
      const { mode, status, rival, isFree } = next;
      const drill = mode?.drill;
      const areFriends = isFriends();
      for (const row of settingRows) row.show(shared());
      pace.element.hidden = areFriends;
      bluePace.element.hidden = redPace.element.hidden = !areFriends;
      // Each of two friends has a key for it, and the row would not say whose camera it is.
      camera.element.hidden = areFriends;
      if (isFree) camera.show(null);
      playing.replaceChildren(...playedWith(data, next));
      finishing.data = drill ? 'End the run' : 'End and count the score';
      ending.data = drill
        ? drill.situations
          ? 'Your points stay as they are'
          : 'Unfinished, it earns no star'
        : mode?.opponent && status?.remaining
          ? 'Then nobody wins'
          : 'Saved in your results';
      starting.data = drill ? 'Again' : 'Start again';
      // A match of a tournament is played to its end, or it does not count.
      end.hidden = restart.hidden = rival !== null;
      leaving.textContent = rival ? 'This match begins again, with other pieces' : 'Without saving';
      rewind.hidden = mode === null || !allowsRewind(mode);
      update(status);
      help.show(mode);
      checkWidth();
    },
    settings: () => settings,
    focus() {
      // One of two people asks for it, or it comes by itself when another window is in front.
      const isSurprise = paused?.isCrew || isFriends() || !document.hasFocus();
      if (isSurprise) guard.arm(QUIET_MS);
      else guard.ask();
      help.leaveCheck();
      resume.focus({ preventScroll: true });
    },
  };
}
