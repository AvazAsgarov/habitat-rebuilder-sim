/**
 * The learning path as a map: a strip of tape winds over the mat from tree to tree. Every skill is
 * a tree that grows with it, and the chosen robot stands where the player is.
 */
import { paceOf, type Step } from '../../../progress';
import type { Settings } from '../../../progress/types';
import { modeOf } from '../../logic/catalogue';
import { placeOf, seams, wayBetween } from '../../logic/path-map';
import { bestOf, goalOf, settingsFor } from '../../logic/path-words';
import { el, svg } from '../../parts/dom';
import { robotDrawings } from '../../parts/robot-drawing';
import { mainButton } from '../../parts/sheet';
import { skillTree } from '../../parts/skill-tree';
import { starRow } from '../../parts/stars';
import type { UiData } from '../../types';
import type { HomeState } from './state';

export function createPathPage(
  { modes, robots }: UiData,
  start: (part: Partial<Settings>, stepId: string) => void,
) {
  const drawings = robotDrawings(robots);
  const map = el('fieldset', { class: 'path-map' });
  const count = el('p', { class: 'path-count' });
  const reason = el('div', {});
  const goal = el('div', {});
  const button = mainButton('Start');
  const card = el('div', { class: 'path-card' }, reason, goal, button);
  let state: HomeState | null = null;
  let chosen = '';

  const go = (): void => {
    const step = state?.path.find(({ skill }) => skill.id === chosen);
    if (step) start({ ...settingsFor(step.skill), modeId: step.modeId }, step.skill.id);
  };
  button.addEventListener('click', go);
  map.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.repeat && !event.defaultPrevented) go();
  });

  function showCard(step: Step): void {
    const { skill, isDone, modeId } = step;
    const { robot, runs, settings } = state!;
    const mode = modeOf({ modes }, modeId);
    reason.replaceChildren(el('h2', {}, skill.title), el('p', {}, skill.why));
    goal.className = isDone ? 'path-goal is-done' : 'path-goal';
    goal.replaceChildren(
      el('strong', {}, isDone ? 'Done' : mode.title),
      el('p', {}, goalOf(step, mode, { robotId: robot.id, pace: paceOf(settings) })),
      el('p', {}, bestOf(mode, runs, robot.id)),
    );
  }

  function stop(step: Step, index: number, isHere: boolean): HTMLElement {
    const { skill, isDone, share } = step;
    const { x, y, size, isBack } = placeOf(index);
    const input = el('input', {
      type: 'radio',
      name: 'path-skill',
      value: skill.id,
      'aria-label': `${skill.title}${isDone ? ', done' : isHere ? ', next' : ''}`,
    });
    input.checked = skill.id === chosen;
    input.addEventListener('change', () => {
      chosen = skill.id;
      showCard(step);
    });
    const { target } = skill;
    return el(
      'label',
      {
        class: `stop ${isDone ? 'is-done' : ''} ${isHere ? 'is-here' : ''} ${isBack ? 'is-back' : ''}`,
        style: `left: ${x}%; top: ${y}%; --size: ${size}; --turn: ${index}`,
      },
      input,
      el(
        'span',
        { class: 'stop-tree' },
        skillTree(share),
        isHere ? drawings[robots.indexOf(state!.robot)] : null,
      ),
      el(
        'span',
        { class: 'stop-name' },
        el('strong', {}, skill.title),
        target.kind === 'stars'
          ? starRow(Math.round(share * target.stars), '', target.stars)
          : null,
      ),
    );
  }

  function draw({ path }: HomeState): void {
    const here = hereOn(path);
    if (!path.some(({ skill }) => skill.id === chosen)) chosen = path[here]!.skill.id;
    const done = path.filter(({ isDone }) => isDone).length;
    count.textContent = `${done} of ${path.length}`;
    map.replaceChildren(
      el('legend', { class: 'only-spoken' }, 'Skills'),
      tape(path),
      ...path.map((step, index) => stop(step, index, index === here)),
    );
    showCard(path.find(({ skill }) => skill.id === chosen)!);
  }
  const focusChosen = (): void =>
    map.querySelector<HTMLElement>(':checked')?.focus({ preventScroll: true });

  return {
    element: el('div', { class: 'path-page' }, count, map, card),
    /** Another tab can finish a match meanwhile. The choice and the focus stay where they are. */
    show(next: HomeState) {
      const hadFocus = map.contains(document.activeElement);
      state = next;
      draw(next);
      if (hadFocus) focusChosen();
    },
    /** Begins at the next step. Arrow keys go along the way, Enter starts. */
    open() {
      chosen = '';
      if (state) draw(state);
      focusChosen();
    },
  };
}

/** Where the player is: at the first step that is missing, or at the end. */
function hereOn(path: readonly Step[]): number {
  const open = path.findIndex(({ isDone }) => !isDone);
  return open < 0 ? path.length - 1 : open;
}

/** The mat, and on it blue tape behind every skill that is done and chalk where the way goes on. */
function tape(path: readonly Step[]): SVGSVGElement {
  const ways = path.slice(1).map((_, index) => {
    const from = placeOf(index);
    const isDone = path[index]!.isDone;
    return `<path class="${isDone ? 'is-done' : 'is-open'}" style="--size: ${from.size}" d="${wayBetween(from, placeOf(index + 1))}"/>`;
  });
  return svg(
    `<svg class="path-tape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="seams" d="${seams()}"/>${ways.join('')}</svg>`,
  );
}
