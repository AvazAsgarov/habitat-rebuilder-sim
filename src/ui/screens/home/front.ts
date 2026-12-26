/** The title screen: the next step on the path, or any mode with as much help as you like. */
import type { AssistLevel } from '../../../control/types';
import { paceOf } from '../../../progress';
import type { Settings } from '../../../progress/types';
import { MATCHES } from '../../../modes/judging';
import { bestLine, judgedLine } from '../../logic/best-line';
import { LEVEL_NAMES, speedName } from '../../logic/names';
import { offerOf } from '../../logic/path-words';
import { choice } from '../../parts/choice';
import { el } from '../../parts/dom';
import { createFullScreenButton } from '../../parts/full-screen';
import { icon } from '../../parts/icons';
import { botRobotChoice, skillChoice } from '../../parts/opponent-choice';
import { fieldEdge } from '../../parts/sheet';
import type { UiData } from '../../types';
import { createNextStep } from './next-step';
import type { HomeState } from './state';

export interface FrontActions {
  change(part: Partial<Settings>): void;
  /** Starts the chosen mode, after this change and for this step of the path. */
  start(part?: Partial<Settings>, stepId?: string): void;
  openPath(): void;
  openTwo(): void;
}

/** `pages` are the buttons that lead to everything else. */
export function createFront(
  { modes, robots }: UiData,
  actions: FrontActions,
  pages: readonly HTMLElement[],
) {
  const next = createNextStep(
    ({ change, stepId }) => actions.start(change, stepId),
    actions.openPath,
  );
  // A match against a friend has a page of its own.
  const alone = modes.filter(({ opponent }) => opponent !== 'friend');
  const modeInputs = alone.map((mode) => {
    const input = el('input', {
      type: 'radio',
      name: 'home-mode',
      value: mode.id,
      'aria-description': mode.summary,
    });
    input.addEventListener('change', () => actions.change({ modeId: mode.id }));
    return { mode, input };
  });
  const modeChoice = el(
    'fieldset',
    { class: 'modes' },
    el('legend', { class: 'only-spoken' }, 'Mode'),
    ...modeInputs.map(({ mode, input }) =>
      el(
        'label',
        { class: mode.drill ? 'taped mode is-drill' : 'taped mode', title: mode.summary },
        input,
        el('span', {}, mode.title),
      ),
    ),
  );
  const bot = skillChoice('home', actions.change);
  const botRobot = botRobotChoice(robots, actions.change);
  const level = choice<AssistLevel>({
    name: 'home-level',
    title: 'Help',
    options: (['easy', 'medium', 'hard'] as const).map((value) => ({
      value,
      label: LEVEL_NAMES[value],
    })),
    onChoose: (chosen) => actions.change({ level: chosen }),
  });
  const choices = el(
    'div',
    { class: 'choices' },
    modeChoice,
    el('div', { class: 'conditions in-rows' }, bot.element, botRobot.element, level.element),
  );
  // The answers are no buttons, so Enter on them would do nothing.
  choices.addEventListener('keydown', (event) => {
    const isAnswer = event.target instanceof HTMLInputElement;
    if (event.key === 'Enter' && isAnswer && !event.repeat && !event.defaultPrevented) {
      actions.start();
    }
  });
  const speed = el('small', { class: 'speed' });
  const start = el(
    'button',
    { type: 'button', class: 'start', 'aria-label': 'Start' },
    el('strong', {}, 'Start '),
    speed,
  );
  start.addEventListener('click', () => actions.start());
  const two = el(
    'button',
    { type: 'button', class: 'two-link' },
    el('strong', {}, 'Two players'),
    el('small', {}, 'on one keyboard', icon('right')),
  );
  two.addEventListener('click', actions.openTwo);
  const best = el('p', { class: 'best' });
  // Until there is something to beat, its place says what the mode is.
  const about = el('p', { 'aria-hidden': 'true' });

  return {
    element: el(
      'section',
      { class: 'front', 'aria-label': 'Play' },
      el('h1', {}, 'Habitat Rebuilder ', el('span', {}, 'Simulator')),
      next.element,
      choices,
      el('div', { class: 'go' }, el('div', {}, best, about), start, two),
      el('nav', { class: 'pages-nav', 'aria-label': 'More' }, ...pages, createFullScreenButton()),
      el('footer', {}, 'Unofficial. Not affiliated with GENIUS Olympiad.'),
      fieldEdge(),
    ),
    show({ settings, robot, mode, results, runs, path, marks }: HomeState) {
      next.show(offerOf(path, modes, runs, robot), path);
      for (const entry of modeInputs) entry.input.checked = entry.mode === mode;
      // Bots drive both robots there, always the same ones.
      const isJudged = mode.isJudged === true;
      bot.element.hidden = botRobot.element.hidden = !mode.opponent || isJudged;
      level.element.hidden = isJudged;
      bot.set(settings.botSkill);
      botRobot.set(settings.botRobot);
      level.set(settings.level);
      speed.textContent = isJudged ? '' : speedName(paceOf(settings));
      const what = isJudged ? mode.title : `${mode.title}, ${speed.textContent}`;
      start.setAttribute('aria-description', what);
      const line = isJudged
        ? judgedLine(marks, MATCHES.length)
        : bestLine(mode, { ...settings, robotId: robot.id }, results, runs);
      about.textContent = line ? '' : mode.summary;
      best.replaceChildren(
        ...(line ? [el('strong', {}, line.title), ' ', el('span', {}, line.detail)] : []),
      );
    },
    goOn: next.go,
    focus: next.focus,
  };
}
