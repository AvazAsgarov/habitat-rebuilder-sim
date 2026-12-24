/** The home screen: choose, start, and look things up, with the chosen robot in view on the right. */
import type { ModeDefinition } from '../../../modes/types';
import type { SavedResult, Settings } from '../../../progress/types';
import { el } from '../../parts/dom';
import { keyOverview } from '../../parts/keycaps';
import { cameraChoice, pieceChoice, qualityChoice, treeChoice } from '../../parts/settings';
import { sheet } from '../../parts/sheet';
import { tabs } from '../../parts/tabs';
import type { UiActions, UiData } from '../../types';
import { createCompare } from './compare';
import { createPlay } from './play';
import { createResultList } from './results';
import { createRobotPage } from './robots';
import { createStage } from './stage';

export interface HomeScreen {
  readonly element: HTMLElement;
  /** The newest result comes first. */
  show(settings: Settings, results: readonly SavedResult[]): void;
  focus(): void;
}

const PAGES = { play: 0, robots: 1, compare: 2 } as const;

export function createHome(data: UiData, actions: UiActions): HomeScreen {
  let settings: Settings;
  let results: readonly SavedResult[] = [];

  const change = (part: Partial<Settings>): void => {
    settings = { ...settings, ...part };
    actions.changeSettings(settings);
    refresh();
  };
  const chooseRobot = (robotId: string): void => change({ robotId });
  /** A mode stored by another version of the page may be unknown here. */
  const modeOf = ({ modeId }: Settings): ModeDefinition =>
    data.modes.find(({ id }) => id === modeId) ?? data.modes[0]!;
  const start = (): void => actions.start(modeOf(settings).id);

  const play = createPlay(data, {
    change,
    explainRobots() {
      pages.open(PAGES.robots);
      robotPage.focus();
    },
    start,
  });
  const robotPage = createRobotPage(data, {
    choose: chooseRobot,
    compare: () => pages.open(PAGES.compare),
    start,
  });
  const compare = createCompare(data, chooseRobot);
  const resultList = createResultList(data, () => {
    actions.clearResults();
    results = [];
    refresh();
  });
  const quality = qualityChoice('home', change);
  const camera = cameraChoice('home', change);
  const pieces = pieceChoice('home', change);
  const tree = treeChoice('home', change);
  const keys = el('div', { class: 'scroll' });
  const stage = createStage(data.robots, chooseRobot);

  const element = el('main', { class: 'screen home' });
  const pages = tabs(
    'home',
    [
      { title: 'Play', content: play.element },
      { title: 'Robots', content: robotPage.element },
      { title: 'Compare', content: compare.element },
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
    ],
    // A table with a column per robot needs the room of the picture.
    (index) => element.classList.toggle('is-wide', index === PAGES.compare),
  );
  element.append(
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
    stage.element,
    stage.spoken,
  );

  // The arrow keys swipe while the focus is on the plate or nowhere: whoever walks through the page
  // with the keyboard does not expect a robot to change under the button that he is about to press.
  window.addEventListener('keydown', (event) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (by === 0 || element.hidden || event.ctrlKey || event.metaKey || event.altKey) return;
    const { target } = event;
    const onControl = target instanceof Element && target.closest('input, button, [tabindex]');
    if (onControl && !stage.element.contains(onControl)) return;
    event.preventDefault();
    stage.step(by);
  });

  function refresh(): void {
    const robot = data.robots.find(({ id }) => id === settings.robotId) ?? data.robots[0]!;
    const state = { settings, robot, mode: modeOf(settings), results };
    play.show(state);
    robotPage.show(state);
    compare.show(state);
    stage.show(robot);
    quality.set(settings.quality);
    camera.set(settings.camera);
    pieces.set(settings.pieceLook);
    tree.set(settings.treeValue);
    resultList.show(results, settings);
    keys.replaceChildren(
      el('h2', { class: 'keys-title' }, `${robot.name}, ${settings.level} help`),
      keyOverview(robot, settings.level),
    );
  }

  return {
    element,
    show(nextSettings, nextResults) {
      settings = nextSettings;
      results = nextResults;
      refresh();
    },
    focus() {
      pages.open(PAGES.play);
      play.focus();
    },
  };
}
