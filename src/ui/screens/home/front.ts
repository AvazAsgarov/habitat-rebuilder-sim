/** The title screen: the next step on the path, or any mode with as much help as you like. */
import { BOT_PACES } from '../../../control/bot';
import type { AssistLevel } from '../../../control/types';
import { paceOf } from '../../../progress';
import type { Settings } from '../../../progress/types';
import { MATCHES } from '../../../modes/judging';
import { HELP_ANSWERS } from '../../logic/answers';
import { bestLine, judgedLine } from '../../logic/best-line';
import { PACE_NAMES, speedName } from '../../logic/names';
import { offerOf } from '../../logic/path-words';
import { button } from '../../parts/button';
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
  const next = createNextStep(
    ({ change, stepId }) => actions.start(change, stepId),
    actions.openPath,
  );
  const chooser = createChooser(modes, pages, (modeId) => actions.change({ modeId }));
  const bot = skillChoice('home', actions.change);
  const botRobot = botRobotChoice(robots, actions.change);
  const level = choice<AssistLevel>({
    name: 'home-level',
    title: 'Help',
    options: HELP_ANSWERS,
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
    if (isEnter && isAnswer) {
      actions.start();
    }
  });
  const speed = el('small', { class: 'speed' });
  const start = button(
    { class: 'start', 'aria-label': 'Start' },
    () => actions.start(),
    el('strong', {}, 'Start '),
    speed,
  );
  const two = button(
    'two-link',
    () => actions.openTwo(),
    el('strong', {}, 'Two players'),
    el('small', {}, 'on one keyboard', icon('right')),
  );
  // Whoever opens the page for the first time does not know the game. After one step they do.
  const game = el('p', { class: 'game' }, 'Build trees out of foam in your containers.');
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
      game,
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
      game.hidden = path.some(({ isDone }) => isDone);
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
