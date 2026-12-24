/** The home screen: the chosen robot fills the picture, one panel starts the game, the rest opens over it. */
import type { ModeDefinition } from '../../../modes/types';
import { paceOf } from '../../../progress';
import type { SavedResult, Settings } from '../../../progress/types';
import { el, ignoreHeldKeys } from '../../parts/dom';
import { keyOverview } from '../../parts/keycaps';
import { icon } from '../../parts/icons';
import {
  breakdownsChoice,
  cameraChoice,
  paceChoice,
  pieceChoice,
  qualityChoice,
  treeChoice,
} from '../../parts/settings';
import type { UiActions, UiData } from '../../types';
import { createCompare } from './compare';
import { createDrawer } from './drawer';
import { createFront } from './front';
import { createResultList } from './results';
import { createRobotPage } from './robots';
import { createStage } from './stage';

export interface HomeScreen {
  readonly element: HTMLElement;
  /** The newest result comes first. */
  show(settings: Settings, results: readonly SavedResult[]): void;
  focus(): void;
}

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

  const robotPage = createRobotPage(data);
  const compare = createCompare(data, chooseRobot);
  const resultList = createResultList(data, () => {
    actions.clearResults();
    results = [];
    refresh();
  });
  const pace = paceChoice('home', change);
  const breakdowns = breakdownsChoice('home', change);
  const quality = qualityChoice('home', change);
  const camera = cameraChoice('home', change);
  const pieces = pieceChoice('home', change);
  const tree = treeChoice('home', change);
  const keys = el('div', { class: 'scroll' });

  const element = el('main', { class: 'screen home' });
  const drawer = createDrawer(
    [
      { name: 'robot', title: 'Robot', content: robotPage.element },
      { name: 'compare', title: 'Compare the robots', content: compare.element },
      { name: 'results', title: 'My results', content: resultList.element },
      {
        name: 'settings',
        title: 'Settings',
        content: el(
          'div',
          { class: 'scroll settings' },
          pace.element,
          breakdowns.element,
          quality.element,
          camera.element,
          pieces.element,
          tree.element,
          el('p', { class: 'version' }, `Version ${data.version}`),
        ),
      },
      { name: 'keys', title: 'Keys', content: keys },
    ],
    (page) => {
      element.dataset.page = page ?? 'front';
      front.element.hidden = page !== null;
      drawer.element.hidden = page === null;
      resultList.stopAsking();
    },
  );
  const link = (page: string, label: string): HTMLElement => {
    const button = el('button', { type: 'button', class: 'page-link' }, label, icon('right'));
    button.addEventListener('click', () => drawer.open(page));
    return button;
  };
  const start = (): void => actions.start(modeOf(settings).id);
  const front = createFront(data, { change, start }, [
    link('robot', 'Robot'),
    link('compare', 'Compare'),
    link('keys', 'Keys'),
    link('results', 'Results'),
    link('settings', 'Settings'),
  ]);
  const stage = createStage(data.robots, chooseRobot);
  element.append(front.element, drawer.element, stage.element, stage.spoken);
  element.dataset.page = 'front';
  drawer.element.hidden = true;
  const guard = ignoreHeldKeys(element);

  /** The robot has the room beside the menu and above its plate. */
  const measure = (): void => {
    const free = stage.element.getBoundingClientRect();
    if (free.width === 0) return;
    const { innerWidth, innerHeight } = window;
    actions.cover({
      left: free.left / innerWidth,
      bottom: 1 - stage.plate.getBoundingClientRect().top / innerHeight,
    });
  };
  const watch = new ResizeObserver(measure);
  for (const part of [stage.element, stage.plate]) watch.observe(part);

  window.addEventListener('keydown', (event) => {
    if (element.hidden || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') drawer.close();
    // After a drag on the picture nothing has the focus, and Enter still means Start.
    const isIdle = document.activeElement === document.body && !front.element.hidden;
    if (event.key === 'Enter' && isIdle && !event.defaultPrevented && !event.repeat) start();
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (by === 0) return;
    const { target } = event;
    // These have their own use for the arrows. Other buttons do not, whichever has the focus.
    const taken =
      target instanceof Element && target.closest('input, select, [tabindex="0"], .remove');
    if (taken && !stage.element.contains(taken)) return;
    event.preventDefault();
    stage.step(by);
  });

  function refresh(): void {
    const robot = data.robots.find(({ id }) => id === settings.robotId) ?? data.robots[0]!;
    const state = { settings, robot, mode: modeOf(settings), results };
    front.show(state);
    robotPage.show(state);
    drawer.rename('robot', robot.name);
    compare.show(state);
    stage.show(robot);
    pace.set(paceOf(settings));
    breakdowns.set(settings.breakdowns ? 'on' : 'off');
    quality.set(settings.quality);
    camera.set(settings.camera);
    pieces.set(settings.pieceLook);
    tree.set(settings.treeValue);
    resultList.show(results, settings);
    keys.replaceChildren(keyOverview(robot, settings.level));
  }

  return {
    element,
    show(nextSettings, nextResults) {
      settings = nextSettings;
      results = nextResults;
      refresh();
    },
    focus() {
      drawer.close();
      // The picture is drawn right after this, so it has to know its room already.
      measure();
      guard.arm(250);
      front.focus();
    },
  };
}
