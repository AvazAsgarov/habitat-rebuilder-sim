/** The pause menu: what to do next on the left, the keys and the way to a tree on the right. */
import type { ModeDefinition, SessionStatus } from '../../modes/types';
import { paceOf } from '../../progress';
import type { Settings } from '../../progress/types';
import type { RobotDefinition } from '../../robots/types';
import { otherTeam } from '../../spec/field';
import { penaltiesOf } from '../logic/bill';
import { formatClock, formatPoints } from '../logic/format';
import { LEVEL_NAMES } from '../logic/names';
import { el, ignoreHeldKeys, walkWithArrows } from '../parts/dom';
import { duelRules } from '../parts/duel-rules';
import { createFullScreenButton } from '../parts/full-screen';
import { keyOverview } from '../parts/keycaps';
import { SKILL_NAMES } from '../parts/opponent-choice';
import { treeRecipe } from '../parts/recipe';
import { cameraChoice, paceChoice, qualityChoice } from '../parts/settings';
import { mainButton, sheet } from '../parts/sheet';
import { tabs } from '../parts/tabs';
import type { UiActions } from '../types';

/** A key held at the moment of the pause must not press "Continue". */
const GUARD_MS = 250;

/** The page about the other robot, offered only when there is one. */
const DUEL_PAGE = 2;

const fact = (name: string, points: number): HTMLElement =>
  el('span', {}, `${name} `, el('strong', {}, formatPoints(points)));

export interface PauseScreen {
  readonly element: HTMLElement;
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
  const change = (part: Partial<Settings>): void => {
    settings = { ...settings, ...part };
    actions.changeSettings(settings);
  };
  const pace = paceChoice('pause', change);
  const quality = qualityChoice('pause', change);
  const camera = cameraChoice('pause', ({ camera }) => {
    settings = { ...settings, camera: camera! };
    actions.chooseCamera(camera!);
  });

  const resume = mainButton('Continue');
  resume.addEventListener('click', () => actions.resume());
  const option = (act: () => void, label: string, text?: Node): HTMLElement => {
    const button = el(
      'button',
      { type: 'button', class: 'button button-row' },
      el('strong', {}, label),
      text && el('span', {}, text),
    );
    button.addEventListener('click', act);
    return button;
  };
  const ending = document.createTextNode('');
  const menu = el(
    'div',
    { class: 'menu' },
    resume,
    option(() => actions.finish(), 'End and count the score', ending),
    el(
      'div',
      { class: 'unsaved', role: 'group', 'aria-labelledby': 'unsaved' },
      el('span', { id: 'unsaved' }, 'Without saving'),
      option(() => actions.restart(), 'Start again'),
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
        el('div', { class: 'settings in-rows' }, pace.element, camera.element, quality.element),
      ),
      el('div', { class: 'column-side' }, pages.element),
    ),
  );
  const guard = ignoreHeldKeys(element);

  return {
    element,
    show(next, robot, mode, status, isFree) {
      settings = next;
      pace.set(paceOf(settings));
      quality.set(settings.quality);
      camera.set(isFree ? null : settings.camera);
      const own = status?.scores[status.robot.team];
      const bot = status?.scores[otherTeam(status.robot.team)];
      const left = status?.remaining ?? null;
      const against = mode?.opponent ? ` against the ${SKILL_NAMES[settings.botSkill]} bot` : '';
      playing.replaceChildren(
        el('strong', {}, robot.name),
        `, ${LEVEL_NAMES[settings.level]}. ${mode?.title ?? ''}${against}.`,
      );
      pages.offer(DUEL_PAGE, against !== '');
      ending.data = against && left ? 'Then nobody wins' : 'Saved in your results';
      facts.replaceChildren(
        ...[
          left === null ? null : el('span', {}, el('strong', {}, formatClock(left)), ' left'),
          fact(bot ? 'You' : 'Score', own?.total ?? 0),
          bot ? fact('Bot', bot.total) : null,
          bot && own
            ? fact('Your penalties', penaltiesOf(own))
            : fact('Penalties', own?.playPenalties ?? 0),
        ].filter((fact) => fact !== null),
      );
      keys.replaceChildren(keyOverview(robot, settings.level));
      recipe.replaceChildren(treeRecipe(robot, settings.level));
    },
    focus() {
      guard.arm(GUARD_MS);
      resume.focus({ preventScroll: true });
    },
  };
}
