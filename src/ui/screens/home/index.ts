/** The home screen: choose, start, and look things up, with the field in view on the right. */
import type { ModeDefinition } from '../../../modes/types';
import { bestResult } from '../../../progress';
import type { SavedResult, Settings } from '../../../progress/types';
import type { RobotDefinition } from '../../../robots/types';
import { formatCount, formatPoints } from '../../logic/format';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { keyOverview } from '../../parts/keycaps';
import { robotDrawing } from '../../parts/robot-drawing';
import {
  cameraChoice,
  levelChoice,
  pieceChoice,
  qualityChoice,
  treeChoice,
} from '../../parts/settings';
import { mainButton, sheet } from '../../parts/sheet';
import { tabs } from '../../parts/tabs';
import type { UiActions, UiData } from '../../types';
import { createResultList } from './results';

/** Up to this many modes get a row each; more modes share a grid with one explanation below it. */
const ROOMY_MODES = 4;

export interface HomeScreen {
  readonly element: HTMLElement;
  /** The newest result comes first. On arrival the mode played last is chosen; later calls keep the player's choice. */
  show(settings: Settings, results: readonly SavedResult[], arriving: boolean): void;
  focus(): void;
}

export function createHome(data: UiData, actions: UiActions): HomeScreen {
  let settings: Settings;
  let results: readonly SavedResult[] = [];
  let mode = data.modes[0]!;

  const change = (part: Partial<Settings>): void => {
    settings = { ...settings, ...part };
    actions.changeSettings(settings);
    refresh();
  };

  const robotOf = ({ robotId }: Settings): RobotDefinition =>
    data.robots.find((candidate) => candidate.id === robotId) ?? data.robots[0]!;

  // Mode
  const roomy = data.modes.length <= ROOMY_MODES;
  const modeText = el('p', { class: 'mode-text' });
  const modeInputs = data.modes.map((option) => {
    const input = el('input', { type: 'radio', name: 'home-mode', value: option.id });
    input.addEventListener('change', () => {
      mode = option;
      refresh();
    });
    return { option, input };
  });
  const modes = el(
    'fieldset',
    { class: roomy ? 'modes' : 'modes modes-many' },
    el('legend', {}, 'Mode'),
    el(
      'div',
      { class: 'mode-list' },
      ...modeInputs.map(({ option, input }) =>
        el(
          'label',
          { class: 'taped mode' },
          input,
          el(
            'span',
            {},
            el('strong', {}, option.title),
            roomy ? el('span', { class: 'mode-time' }, timeOf(option)) : null,
            roomy ? el('span', { class: 'mode-summary' }, option.summary) : null,
          ),
        ),
      ),
    ),
    roomy ? null : modeText,
  );

  const robot = createRobotPicker(data, (robotId) => change({ robotId }));
  const level = levelChoice('home', change);

  // Start
  const bestScore = el('strong', {});
  const bestLabel = el('span', {});
  const start = mainButton('Start', 'submit');
  const play = el(
    'form',
    { class: 'play' },
    el('div', { class: 'scroll' }, modes, robot.element, level.element),
    el('div', { class: 'start-row' }, el('p', { class: 'best' }, bestScore, bestLabel), start),
  );
  play.addEventListener('submit', (event) => {
    event.preventDefault();
    actions.start(mode.id);
  });

  // Settings
  const quality = qualityChoice('home', change);
  const camera = cameraChoice('home', change);
  const pieces = pieceChoice('home', change);
  const tree = treeChoice('home', change);

  const resultList = createResultList(data, () => {
    actions.clearResults();
    results = [];
    refresh();
  });

  const keys = el('div', { class: 'scroll' });

  const pages = tabs('home', [
    { title: 'Play', content: play },
    { title: 'My results', content: resultList.element },
    {
      title: 'Settings',
      content: el(
        'div',
        { class: 'scroll settings' },
        quality.element,
        camera.element,
        pieces.element,
        tree.element,
      ),
    },
    { title: 'Keys', content: keys },
  ]);

  function refresh(): void {
    for (const { option, input } of modeInputs) input.checked = option === mode;
    modeText.textContent = `${mode.summary} ${timeOf(mode)}.`;
    robot.show(settings.robotId);
    keys.replaceChildren(keyOverview(robotOf(settings), settings.level));
    level.set(settings.level);
    quality.set(settings.quality);
    camera.set(settings.camera);
    pieces.set(settings.pieceLook);
    tree.set(settings.treeValue);
    const best = bestResult(results, { ...settings, modeId: mode.id });
    bestScore.textContent = best ? formatPoints(best.total) : '';
    bestLabel.textContent = best
      ? `Your best in ${mode.title}`
      : `No result yet in ${mode.title}. Play the first one!`;
    resultList.show(results, settings);
  }

  return {
    element: el(
      'main',
      { class: 'screen home' },
      sheet(
        'home',
        el('h1', {}, 'Habitat Rebuilder Simulator'),
        pages.element,
        el(
          'footer',
          {},
          el('span', {}, 'Unofficial practice tool. Not affiliated with GENIUS Olympiad.'),
          el('span', {}, `Version ${data.version}`),
        ),
      ),
    ),
    show(nextSettings, nextResults, arriving) {
      settings = nextSettings;
      results = nextResults;
      const last = arriving ? results[0] : undefined;
      mode = data.modes.find((option) => option.id === last?.modeId) ?? mode;
      refresh();
    },
    focus() {
      pages.open(0);
      modeInputs.find(({ option }) => option === mode)?.input.focus({ preventScroll: true });
    },
  };
}

const timeOf = ({ seconds }: ModeDefinition): string =>
  seconds === null
    ? 'No clock'
    : seconds % 60
      ? formatCount(seconds, 'second')
      : formatCount(seconds / 60, 'minute');

/** One robot at a time; the arrows appear as soon as there is a second one. */
function createRobotPicker(data: UiData, choose: (id: string) => void) {
  const cards = data.robots.map((robot) =>
    el(
      'article',
      { class: 'robot-card' },
      robotDrawing(robot),
      el(
        'div',
        {},
        el('p', {}, robot.summary),
        el(
          'ul',
          {},
          ...robot.strengths.map((text) =>
            el('li', { class: 'pro' }, icon('plus'), el('span', {}, text)),
          ),
          ...robot.weaknesses.map((text) =>
            el('li', { class: 'con' }, icon('minus'), el('span', {}, text)),
          ),
        ),
      ),
    ),
  );
  let at = 0;
  const count = data.robots.length;
  const step = (by: number): void => choose(data.robots[(at + by + count) % count]!.id);
  const arrow = (name: 'left' | 'right', label: string, by: number): HTMLButtonElement => {
    const button = el('button', { type: 'button', class: 'step', 'aria-label': label }, icon(name));
    button.addEventListener('click', () => step(by));
    return button;
  };
  const name = el('h2', { 'aria-live': 'polite' });
  const position = el('span', {});
  const element = el(
    'section',
    { class: 'robots', 'aria-label': 'Robot' },
    el(
      'header',
      {},
      name,
      count > 1
        ? el(
            'div',
            { class: 'robot-steps' },
            arrow('left', 'Previous robot', -1),
            position,
            arrow('right', 'Next robot', 1),
          )
        : null,
    ),
    ...cards,
  );
  element.addEventListener('keydown', (event) => {
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (by === 0 || count < 2) return;
    event.preventDefault();
    step(by);
  });
  return {
    element,
    show(robotId: string) {
      at = Math.max(
        0,
        data.robots.findIndex((robot) => robot.id === robotId),
      );
      cards.forEach((card, index) => (card.hidden = index !== at));
      name.textContent = `Robot: ${data.robots[at]!.name}`;
      position.textContent = `${at + 1} of ${count}`;
    },
  };
}
