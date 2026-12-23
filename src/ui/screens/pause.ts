/** The pause menu: what to do next on the left, every key on the right. */
import type { ModeDefinition, SessionStatus } from '../../modes/types';
import type { Settings } from '../../progress/types';
import type { ViewStats } from '../../render/types';
import { formatClock, formatPoints } from '../logic/format';
import { el, ignoreHeldKeys, walkWithArrows } from '../parts/dom';
import { keyOverview } from '../parts/keycaps';
import { cameraChoice, qualityChoice } from '../parts/settings';
import { mainButton, sheet } from '../parts/sheet';
import type { UiActions } from '../types';

/** A key held at the moment of the pause must not press "Continue". */
const GUARD_MS = 250;

export interface PauseScreen {
  readonly element: HTMLElement;
  show(
    settings: Settings,
    mode: ModeDefinition | null,
    status: SessionStatus | null,
    stats: ViewStats | null,
  ): void;
  focus(): void;
}

export function createPause(actions: UiActions): PauseScreen {
  let settings: Settings;
  const change = (part: Partial<Settings>): void => {
    settings = { ...settings, ...part };
    actions.changeSettings(settings);
  };
  const quality = qualityChoice('pause', change);
  const camera = cameraChoice('pause', change);

  const resume = mainButton('Continue');
  resume.addEventListener('click', () => actions.resume());
  const option = (label: string, text: string, act: () => void): HTMLElement => {
    const button = el(
      'button',
      { type: 'button', class: 'button button-row' },
      el('strong', {}, label),
      el('span', {}, text),
    );
    button.addEventListener('click', act);
    return button;
  };
  const menu = el(
    'div',
    { class: 'menu' },
    resume,
    option('End and count the score', 'Saved in your results', () => actions.finish()),
    option('Start again', 'This match is not saved', () => actions.restart()),
    option('Leave', 'This match is not saved', () => actions.quit()),
  );
  walkWithArrows(menu);

  const facts = el('p', { class: 'facts' });
  const speed = el('p', { class: 'speed' });
  const element = el(
    'section',
    { class: 'screen pause', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' },
    sheet(
      'wide',
      el(
        'div',
        { class: 'column-main' },
        el('h1', {}, 'Paused'),
        facts,
        menu,
        el('div', { class: 'settings' }, camera.element, quality.element, speed),
      ),
      el('div', { class: 'column-side scroll' }, el('h2', {}, 'Keys'), keyOverview()),
    ),
  );
  const guard = ignoreHeldKeys(element);

  return {
    element,
    show(next, mode, status, stats) {
      settings = next;
      quality.set(settings.quality);
      camera.set(settings.camera);
      const own = status?.scores[status.robot.team];
      const left = status?.remaining ?? null;
      facts.replaceChildren(
        ...[
          el('span', {}, mode?.title ?? ''),
          left === null ? null : el('span', {}, el('strong', {}, formatClock(left)), ' left'),
          el('span', {}, 'Score ', el('strong', {}, formatPoints(own?.total ?? 0))),
          el('span', {}, 'Penalties ', el('strong', {}, formatPoints(own?.playPenalties ?? 0))),
        ].filter((fact) => fact !== null),
      );
      speed.textContent = stats
        ? `Now: ${stats.quality}, ${Math.round(stats.fps)} pictures per second.`
        : '';
    },
    focus() {
      guard.arm(GUARD_MS);
      resume.focus({ preventScroll: true });
    },
  };
}
