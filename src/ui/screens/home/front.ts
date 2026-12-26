/** The title screen: the next step on the path, or any mode with as much help as you like. */
import { BOT_PACES } from '../../../control/bot';
import type { AssistLevel } from '../../../control/types';
import { paceOf } from '../../../progress';
import type { Settings } from '../../../progress/types';
import { MATCHES } from '../../../modes/judging';
import { bestLine, judgedLine } from '../../logic/best-line';
import { LEVEL_NAMES, PACE_NAMES, speedName } from '../../logic/names';
import { offerOf } from '../../logic/path-words';
import { choice } from '../../parts/choice';
import { el } from '../../parts/dom';
import { createFullScreenButton } from '../../parts/full-screen';
import { icon } from '../../parts/icons';
import { botRobotChoice, skillChoice } from '../../parts/opponent-choice';
import { fieldEdge } from '../../parts/sheet';
import type { UiData } from '../../types';
import { createChooser, type PageEntry } from './chooser';
import { createNextStep } from './next-step';
import type { HomeState } from './state';

export interface FrontActions {
  change(part: Partial<Settings>): void;
  /** Starts the chosen mode, after this change and for this step of the path. */
  start(part?: Partial<Settings>, stepId?: string): void;
  openPath(): void;
  openTwo(): void;
}

/** `pages` stand beside the modes. `links` are the buttons that lead to everything else. */
export function createFront(
  { modes, robots }: UiData,
  actions: FrontActions,
  pages: readonly PageEntry[],
  links: readonly HTMLElement[],
) {
  const next = createNextStep(({ change, stepId }) => {
    actions.start(change, stepId);
    chooser.turnToChosen();
  }, actions.openPath);
  const chooser = createChooser(
    modes,
    pages,
    (modeId) => actions.change({ modeId }),
    () => {
      const isReady = chooser.isReady();
      conditions.hidden = !isReady;
      go.classList.toggle('is-idle', !isReady);
    },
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
  const conditions = el(
    'div',
    { class: 'conditions in-rows' },
    ...[bot.element, botRobot.element, level.element],
  );
  const choices = el('div', { class: 'choices' }, chooser.element, conditions);
  // The answers are no buttons, so Enter on them would do nothing.
  choices.addEventListener('keydown', (event) => {
    const isAnswer = event.target instanceof HTMLInputElement;
    const isEnter = event.key === 'Enter' && !event.repeat && !event.defaultPrevented;
    if (isEnter && isAnswer && chooser.isReady()) {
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
  // A beginner drives at Calm and has to know how fast the other one is.
  const botPace = el('span', {});
  const botSpeed = el('p', { class: 'bot-speed' }, 'Bot: ', botPace, el('span', {}, ' speed'));
  const go = el('div', { class: 'go' }, el('div', {}, best, about, botSpeed), start, two);

  return {
    element: el(
      'section',
      { class: 'front', 'aria-label': 'Play' },
      el('h1', {}, 'Habitat Rebuilder ', el('span', {}, 'Simulator')),
      next.element,
      choices,
      go,
      el('nav', { class: 'pages-nav', 'aria-label': 'More' }, ...links, createFullScreenButton()),
      el('footer', {}, 'Unofficial. Not affiliated with GENIUS Olympiad.'),
      fieldEdge(),
    ),
    show(state: HomeState) {
      const { settings, robot, mode, results, runs, path, marks } = state;
      next.show(offerOf(path, modes, runs, robot), path);
      chooser.show(state);
      // Bots drive both robots there, always the same ones.
      const isJudged = mode.isJudged === true;
      const hasBot = mode.opponent !== undefined && !isJudged;
      bot.element.hidden = botRobot.element.hidden = !hasBot;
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
      botSpeed.hidden = !hasBot;
      botPace.textContent = PACE_NAMES[BOT_PACES[settings.botSkill]].toLowerCase();
      // In a match against a bot that says it all.
      about.textContent = line || (hasBot && !mode.drill) ? '' : mode.summary;
      best.replaceChildren(
        ...(line ? [el('strong', {}, line.title), ' ', el('span', {}, line.detail)] : []),
      );
    },
    goOn: next.go,
    focus: next.focus,
  };
}
