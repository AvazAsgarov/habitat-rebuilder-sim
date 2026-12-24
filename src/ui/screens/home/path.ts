/**
 * The learning path as a map: a strip of tape winds over the mat from tree to tree. Every skill is
 * a tree that grows with it, and the chosen robot stands where the player is.
 */
import type { Step } from '../../../progress';
import type { Settings } from '../../../progress/types';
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
  start: (part: Partial<Settings>) => void,
) {
  const drawings = robotDrawings(robots);
  const map = el('fieldset', { class: 'path-map' });
  const count = el('p', { class: 'path-count' });
  const card = el('div', { class: 'path-card' });
  let state: HomeState | null = null;
  let chosen = '';

  const go = ({ skill, modeId }: Step): void => start({ ...settingsFor(skill), modeId });
  map.addEventListener('keydown', (event) => {
    const step = state?.path.find(({ skill }) => skill.id === chosen);
    if (event.key === 'Enter' && !event.repeat && !event.defaultPrevented && step) go(step);
  });

  function showCard(step: Step): void {
    const { skill, isDone, modeId } = step;
    const mode = modes.find(({ id }) => id === modeId)!;
    const button = mainButton('Start');
    button.addEventListener('click', () => go(step));
    card.replaceChildren(
      el('div', {}, el('h2', {}, skill.title), el('p', {}, skill.why)),
      el(
        'div',
        { class: isDone ? 'path-goal is-done' : 'path-goal' },
        el('strong', {}, isDone ? 'Done' : mode.title),
        el('p', {}, goalOf(step, mode, state!.robot.id)),
        el('p', {}, bestOf(mode, state!.runs, state!.robot.id)),
      ),
      button,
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

  return {
    element: el('div', { class: 'path-page' }, count, map, card),
    show(next: HomeState) {
      const isNew = next.path !== state?.path;
      state = next;
      const { path } = next;
      const open = path.findIndex(({ isDone }) => !isDone);
      const here = open < 0 ? path.length - 1 : open;
      const done = path.filter(({ isDone }) => isDone).length;
      count.textContent = `${done} of ${path.length}`;
      if (isNew || !path.some(({ skill }) => skill.id === chosen)) chosen = path[here]!.skill.id;
      map.replaceChildren(
        el('legend', { class: 'only-spoken' }, 'Skills'),
        tape(path),
        ...path.map((step, index) => stop(step, index, index === here)),
      );
      showCard(path.find(({ skill }) => skill.id === chosen)!);
    },
    /** On the chosen skill: arrow keys go along the way, Enter starts. */
    focus: () => map.querySelector<HTMLElement>(':checked')?.focus({ preventScroll: true }),
  };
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
