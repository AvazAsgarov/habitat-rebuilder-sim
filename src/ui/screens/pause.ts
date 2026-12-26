/** The pause menu: what to do next on the left, the keys and the way to a tree on the right. */
import { allowsRewind } from '../../modes';
import type { ModeDefinition, SessionStatus } from '../../modes/types';
import { paceOf } from '../../progress';
import type { Settings, Volume } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import { otherTeam } from '../../spec/field';
import { penaltiesOf } from '../logic/bill';
import { runFacts } from '../logic/drill';
import { formatClock, formatPoints } from '../logic/format';
import { pageKey } from '../logic/key-names';
import { LEVEL_NAMES } from '../logic/names';
import { el, ignoreHeldKeys, walkWithArrows } from '../parts/dom';
import { duelRules } from '../parts/duel-rules';
import { createFullScreenButton } from '../parts/full-screen';
import { keycaps, keyOverview } from '../parts/keycaps';
import { SKILL_NAMES } from '../parts/opponent-choice';
import { treeRecipe } from '../parts/recipe';
import { cameraChoice, paceChoice, qualityChoice, volumeChoice } from '../parts/settings';
import { mainButton, sheet } from '../parts/sheet';
import { tabs } from '../parts/tabs';
import type { UiActions } from '../types';

/** A key held at the moment of the pause must not press "Continue". */
const GUARD_MS = 250;

/** The page that does not fit every mode: only a match against a bot has two scores. */
const DUEL_PAGE = 2;

const fact = (name: string, value: string): HTMLElement =>
  el('span', {}, `${name} `, el('strong', {}, value));

export interface PauseScreen {
  readonly element: HTMLElement;
  /** The match changed behind the menu: the player went back. */
  update(status: SessionStatus): void;
  /** A key changed the sound. */
  setVolume(volume: Volume): void;
  show(
    settings: Settings,
    robot: RobotDefinition,
    mode: ModeDefinition | null,
    status: SessionStatus | null,
    isFree: boolean,
  ): void;
  focus(): void;
}

export function createPause(actions: UiActions): PauseScreen {
  let settings: Settings;
  let shownMode: ModeDefinition | null = null;
  const change = (part: Partial<Settings>): void => {
    settings = { ...settings, ...part };
    actions.changeSettings(settings);
  };
  const pace = paceChoice('pause', change);
  const quality = qualityChoice('pause', change);
  const volume = volumeChoice('pause', change);
  const camera = cameraChoice('pause', ({ camera }) => {
    settings = { ...settings, camera: camera! };
    actions.chooseCamera(camera!);
  });

  const resume = mainButton('Continue');
  resume.addEventListener('click', () => actions.resume());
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
  const menu = el(
    'div',
    { class: 'menu' },
    resume,
    el('div', { class: 'menu-row' }, replay, rewind),
    option(() => actions.finish(), finishing, ending),
    el(
      'div',
      { class: 'unsaved', role: 'group', 'aria-labelledby': 'unsaved' },
      el('span', { id: 'unsaved' }, 'Without saving'),
      option(() => actions.restart(), starting),
      option(() => actions.quit(), 'Leave'),
    ),
  );
  walkWithArrows(menu);

  const playing = el('p', { class: 'played-with' });
  const facts = el('p', { class: 'facts' });
  const keys = el('div', { class: 'scroll' });
  const recipe = el('div', { class: 'scroll' });
  const pages = tabs('pause', [
    { title: 'Keys', content: keys },
    { title: 'How to build a tree', content: recipe },
    { title: 'Two robots', content: el('div', { class: 'scroll' }, duelRules()) },
  ]);
  const element = el(
    'section',
    { class: 'screen pause', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' },
    sheet(
      'wide',
      el(
        'div',
        { class: 'column-main' },
        el('header', {}, el('h1', {}, 'Paused'), createFullScreenButton()),
        playing,
        facts,
        menu,
        el(
          'div',
          { class: 'settings in-rows' },
          pace.element,
          camera.element,
          quality.element,
          volume.element,
        ),
      ),
      el('div', { class: 'column-side' }, pages.element),
    ),
  );
  const guard = ignoreHeldKeys(element);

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
              points(bot ? 'You' : 'Score', own?.total),
              bot ? points('Bot', bot.total) : null,
              bot && own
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
    show(next, robot, mode, status, isFree) {
      settings = next;
      shownMode = mode;
      pace.set(paceOf(settings));
      quality.set(settings.quality);
      volume.set(settings.volume);
      camera.set(isFree ? null : settings.camera);
      const left = status?.remaining ?? null;
      const against = mode?.opponent ? ` against the ${SKILL_NAMES[settings.botSkill]} bot` : '';
      playing.replaceChildren(
        el('strong', {}, robot.name),
        `, ${LEVEL_NAMES[settings.level]}. ${mode?.title ?? ''}${against}.`,
      );
      const drill = mode?.drill;
      pages.offer(DUEL_PAGE, against !== '' && !drill);
      finishing.data = drill ? 'End the run' : 'End and count the score';
      ending.data = drill
        ? 'Unfinished, it earns no star'
        : against && left
          ? 'Then nobody wins'
          : 'Saved in your results';
      starting.data = drill ? 'Again' : 'Start again';
      rewind.hidden = mode === null || !allowsRewind(mode);
      update(status);
      keys.replaceChildren(keyOverview(robot, settings.level, mode));
      recipe.replaceChildren(treeRecipe(robot, settings.level));
    },
    focus() {
      guard.arm(GUARD_MS);
      resume.focus({ preventScroll: true });
    },
  };
}
