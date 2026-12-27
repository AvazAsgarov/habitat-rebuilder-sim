/** The home screen: the chosen robot fills the picture, one panel starts the game, the rest opens over it. */
import type { LabView } from '../../../modes/lab';
import type { Tournament } from '../../../modes/tournament';
import { checkFor, pathOf, type Evidence, type Marks } from '../../../progress';
import type { Settings } from '../../../progress/types';
import { modeOf, robotOf } from '../../logic/catalogue';
import { QUESTIONS } from '../../logic/questions';
import { dayNote } from '../../logic/tournament-words';
import { pageLink } from '../../parts/button';
import { el } from '../../parts/dom';
import { createKeyCheck } from '../../parts/key-check';
import { keyOverview } from '../../parts/keycaps';
import { quietButtons } from '../../parts/quiet-buttons';
import { askSetting } from '../../parts/settings';
import type { TreeValue } from '../../../spec/rules';
import type { UiActions, UiData } from '../../types';
import type { PageEntry } from './chooser';
import { createCompare } from './compare';
import { createDrawer } from './drawer';
import { createFront } from './front';
import { listenToKeys } from './keys';
import { createLabPage } from './lab';
import { createPathPage } from './path';
import { createResultList } from './results';
import { followPlaces } from './robot-place';
import { createRobotPage } from './robots';
import { createStage } from './stage';
import type { HomeState } from './state';
import { createTournamentPage } from './tournament';
import { createTwoPlayersPage } from './two-players';

export interface HomeScreen {
  readonly element: HTMLElement;
  /** The newest result comes first. */
  show(settings: Settings, known: Evidence, marks: Marks, day: Tournament): void;
  openTournament(): void;
  /** `wasPlaying`: the key that led here must not press a button of this page as well. */
  focus(wasPlaying: boolean): void;
  /** News from the matches of the strategy lab. */
  showLab(view: LabView): void;
  /** Its page is open again, after one of its matches. */
  focusLab(): void;
  /** As it was chosen here. */
  treeValue(): TreeValue;
}

const NOTHING: Evidence = { results: [], runs: [], steps: [] };

export function createHome(data: UiData, actions: UiActions, openRules: () => void): HomeScreen {
  let settings: Settings;
  let known: Evidence = NOTHING;
  let marks: Marks = {};
  let day: Tournament;
  let state: HomeState;

  const change = (part: Partial<Settings>): void => {
    settings = { ...settings, ...part };
    actions.changeSettings(settings);
    refresh();
  };
  const chooseRobot = (robotId: string): void => change({ robotId });
  /** The other modes have a page of their own, so none of them can be the chosen one here. */
  const offered = { modes: data.modes.filter(({ group }) => group) };

  const start = (part?: Partial<Settings>, stepId?: string): void => {
    if (data.modes.some(({ id, isTournament }) => isTournament && id === part?.modeId)) {
      return openTournament();
    }
    if (part) change(part);
    actions.start(modeOf(offered, settings.modeId).id, stepId);
  };
  /** What the two wanted to play when the keyboard was not checked yet. */
  let afterCheck: (() => void) | null = null;
  const keyCheck = createKeyCheck('home', data.robots, change, () => {
    if (afterCheck) afterCheck();
    else drawer.close();
  });
  const openCheck = (then: (() => void) | null, crew = settings.crew): void => {
    afterCheck = then;
    drawer.open('check');
    keyCheck.start({ ...settings, crew }, then ? 'Start' : 'Done');
  };
  /** Two people play only when their keyboard can do it. A crew holds other keys than two friends. */
  const playForTwo = (crew: boolean, play: () => void): void => {
    if (settings.keysChecked.includes(checkFor(crew, settings.keySet))) play();
    else openCheck(play, crew);
  };
  const twoPlayers = createTwoPlayersPage(data, {
    change,
    start: (modeId, crew) => playForTwo(crew, () => actions.start(modeId, undefined, crew)),
    checkKeys: () => openCheck(null),
  });
  const tournament = createTournamentPage(data, {
    change,
    play(isCrew) {
      const play = (): void => actions.playTournament(isCrew);
      if (isCrew) playForTwo(true, play);
      else play();
    },
    renew: actions.renewTournament.bind(actions),
    train(modeId, isCrew) {
      change({ modeId });
      actions.start(modeId, undefined, isCrew);
    },
  });

  const pathPage = createPathPage(data, start);
  const robotPage = createRobotPage(data, () => drawer.open('compare'));
  const labPage = createLabPage(data, actions, change);
  const compare = createCompare(data, chooseRobot);
  const resultList = createResultList(data, () => {
    actions.clearResults();
    known = NOTHING;
    marks = {};
    refresh();
  });
  const settingRows = QUESTIONS.map((question) => askSetting(question, 'home', change));
  const keys = el('div', { class: 'scroll' });

  /** What the pages in the drawer show. The lab follows its matches also while it is closed. */
  const contents: Readonly<Record<string, () => void>> = {
    path: () => pathPage.show(state),
    two: () => twoPlayers.show(settings),
    tournament: () => tournament.show(state),
    robot: () => robotPage.show(state),
    compare: () => compare.show(state),
    results: () => resultList.show(state),
    settings: () => settingRows.forEach((row) => row.show(settings)),
    keys: () => keys.replaceChildren(keyOverview(state.robot, settings.level)),
  };
  /**
   * Pages that show what is true now. The others wait until somebody opens them: to draw all of them
   * after each click would make the click slow.
   */
  const fresh = new Set<string>();
  const drawPage = (page: string): void => {
    if (!fresh.has(page)) contents[page]?.();
    fresh.add(page);
  };

  const element = el('main', { class: 'screen home' });
  const drawer = createDrawer(
    [
      { name: 'path', title: 'Path', content: pathPage.element },
      { name: 'two', title: 'Two players', content: twoPlayers.element },
      {
        name: 'check',
        title: 'Keyboard check',
        content: el('div', { class: 'scroll' }, keyCheck.element),
      },
      { name: 'tournament', title: 'Tournament', content: tournament.element },
      { name: 'robot', title: 'Robot', content: robotPage.element },
      { name: 'compare', title: 'Compare the robots', content: compare.element },
      { name: 'lab', title: 'Strategy lab', content: labPage.element },
      { name: 'results', title: 'My results', content: resultList.element },
      {
        name: 'settings',
        title: 'Settings',
        content: el(
          'div',
          { class: 'scroll settings' },
          ...settingRows.map(({ element }) => element),
          pageLink('Check the keyboard for two players', () => openCheck(null)),
          el('p', { class: 'version' }, `Version ${data.version}`),
        ),
      },
      { name: 'keys', title: 'Keys', content: keys },
    ],
    (page) => {
      if (page) drawPage(page);
      element.dataset.page = page ?? 'front';
      front.element.hidden = page !== null;
      drawer.element.hidden = page === null;
      resultList.stopAsking();
      twoPlayers.calm();
      labPage.setOpen(page === 'lab');
    },
  );
  const link = (page: string, label: string): HTMLElement =>
    pageLink(label, () => drawer.open(page));
  const openPath = (): void => {
    drawer.open('path');
    pathPage.open();
  };
  const openTwo = (): void => drawer.open('two');
  const openTournament = (): void => {
    drawer.open('tournament');
    measure();
    tournament.open();
  };
  /** What stands beside the modes and has a page of its own. */
  const pages: readonly PageEntry[] = [
    {
      group: 'play',
      title: 'Tournament',
      summary: 'Five matches, one table',
      note: ({ day }) => dayNote(day),
      open: openTournament,
    },
    {
      group: 'think',
      title: 'Compare robots',
      summary: 'Points, trees and what each costs',
      open: () => drawer.open('compare'),
    },
    {
      group: 'think',
      title: 'Strategy lab',
      summary: 'Which plan earns the most with your robot',
      open: () => drawer.open('lab'),
    },
    {
      group: 'think',
      title: 'Rules',
      summary: 'What brings points and what costs them',
      open: openRules,
    },
  ];
  const front = createFront(data, { change, start, openPath, openTwo }, pages, [
    link('robot', 'Robot'),
    link('keys', 'Keys'),
    link('results', 'Results'),
    link('settings', 'Settings'),
  ]);
  const stage = createStage(data.robots, chooseRobot);
  element.append(front.element, drawer.element, stage.element, stage.spoken);
  element.dataset.page = 'front';
  drawer.element.hidden = true;
  // Here the arrow keys choose the robot, and they press nothing.
  const guard = quietButtons(element, false);

  const chosen = { room: stage.element, plate: stage.plate };
  const measure = followPlaces(
    [chosen, tournament],
    () => (element.dataset.page === 'tournament' ? tournament : chosen),
    actions,
  );
  listenToKeys(element, { front, drawer, stage });

  function refresh(): void {
    const robot = robotOf(data, settings.robotId);
    const { results, runs } = known;
    const path = pathOf(known);
    const mode = modeOf(offered, settings.modeId);
    state = { settings, robot, mode, results, runs, path, marks, day };
    front.show(state);
    drawer.rename('robot', robot.name);
    labPage.show(state);
    stage.show(robot);
    fresh.clear();
    drawPage(element.dataset.page!);
    measure();
  }

  return {
    element,
    show(nextSettings, nextKnown, nextMarks, nextDay) {
      settings = nextSettings;
      known = nextKnown;
      marks = nextMarks;
      day = nextDay;
      refresh();
    },
    openTournament,
    focus(wasPlaying) {
      drawer.closeAll();
      // The picture is drawn right after this, so it has to know its room already.
      measure();
      if (wasPlaying) guard.ask();
      front.focus();
    },
    showLab: labPage.showLab,
    focusLab: labPage.focus,
    treeValue: () => settings.treeValue,
  };
}
