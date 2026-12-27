/** The home screen: the chosen robot fills the picture, one panel starts the game, the rest opens over it. */
import type { LabView } from '../../../modes/lab';
import type { Tournament } from '../../../modes/tournament';
import type { ModeDefinition } from '../../../modes/types';
import { checkFor, paceOf, pathOf, type Evidence, type Marks } from '../../../progress';
import type { Settings } from '../../../progress/types';
import { dayNote } from '../../logic/tournament-words';
import { el } from '../../parts/dom';
import { createKeyCheck } from '../../parts/key-check';
import { keyOverview } from '../../parts/keycaps';
import { icon } from '../../parts/icons';
import { quietButtons } from '../../parts/quiet-buttons';
import {
  breakdownsChoice,
  cameraChoice,
  facingChoice,
  paceChoice,
  pieceChoice,
  textChoice,
  qualityChoice,
  volumeChoice,
  sideChoice,
  treeChoice,
} from '../../parts/settings';
import type { TreeValue } from '../../../spec/rules';
import type { UiActions, UiData } from '../../types';
import type { PageEntry } from './chooser';
import { createCompare } from './compare';
import { createDrawer } from './drawer';
import { createFront } from './front';
import { createLabPage } from './lab';
import { createPathPage } from './path';
import { createResultList } from './results';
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

/** Pages on which the arrows change no robot. */
const WITHOUT_STAGE = ['path', 'two', 'check', 'tournament', 'lab'];

const NOTHING: Evidence = { results: [], runs: [], steps: [] };

export function createHome(data: UiData, actions: UiActions, openRules: () => void): HomeScreen {
  let settings: Settings;
  let known: Evidence = NOTHING;
  let marks: Marks = {};
  let day: Tournament;

  const change = (part: Partial<Settings>): void => {
    settings = { ...settings, ...part };
    actions.changeSettings(settings);
    refresh();
  };
  const chooseRobot = (robotId: string): void => change({ robotId });
  /** A mode stored by another version of the page may be unknown here. */
  const modeOf = ({ modeId }: Settings): ModeDefinition =>
    data.modes.find(({ id, group }) => id === modeId && group) ?? data.modes[0]!;

  const start = (part?: Partial<Settings>, stepId?: string): void => {
    if (data.modes.some(({ id, isTournament }) => isTournament && id === part?.modeId)) {
      return openTournament();
    }
    if (part) change(part);
    actions.start(modeOf(settings).id, stepId);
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
  const side = sideChoice('home', change);
  const facing = facingChoice('home', change);
  const pace = paceChoice('home', change);
  const breakdowns = breakdownsChoice('home', change);
  const quality = qualityChoice('home', change);
  const volume = volumeChoice('home', change);
  const camera = cameraChoice('home', change);
  const pieces = pieceChoice('home', change);
  const text = textChoice('home', change);
  const tree = treeChoice('home', change);
  const keys = el('div', { class: 'scroll' });
  const checkKeys = el('button', { type: 'button', class: 'page-link' });
  checkKeys.append('Check the keyboard for two players', icon('right'));
  checkKeys.addEventListener('click', () => openCheck(null));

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
          side.element,
          facing.element,
          pace.element,
          breakdowns.element,
          volume.element,
          text.element,
          quality.element,
          camera.element,
          pieces.element,
          tree.element,
          checkKeys,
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
      twoPlayers.calm();
      labPage.setOpen(page === 'lab');
    },
  );
  const link = (page: string, label: string): HTMLElement => {
    const button = el('button', { type: 'button', class: 'page-link' }, label, icon('right'));
    button.addEventListener('click', () => drawer.open(page));
    return button;
  };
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

  /** The robot has the room beside the menu and above its plate. */
  const measure = (): void => {
    const isDay = element.dataset.page === 'tournament';
    const [room, plate] = isDay
      ? [tournament.room, tournament.plate]
      : [stage.element, stage.plate];
    const free = room.getBoundingClientRect();
    if (free.width === 0) return;
    const { innerWidth, innerHeight } = window;
    const covered = {
      left: free.left / innerWidth,
      bottom: 1 - plate.getBoundingClientRect().top / innerHeight,
    };
    actions.cover(covered, isDay ? tournament.guest() : null);
  };
  const watch = new ResizeObserver(measure);
  for (const part of [stage.element, stage.plate, tournament.room, tournament.plate]) {
    watch.observe(part);
  }

  window.addEventListener('keydown', (event) => {
    if (element.hidden || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') drawer.close();
    // After a drag on the picture nothing has the focus, after a click on a robot its name has it.
    // Enter still means the next step.
    const focused = document.activeElement;
    const isIdle =
      focused === document.body ||
      (focused instanceof HTMLInputElement && stage.element.contains(focused));
    if (
      event.key === 'Enter' &&
      isIdle &&
      !front.element.hidden &&
      !event.defaultPrevented &&
      !event.repeat
    )
      front.goOn();
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (by === 0 || event.defaultPrevented || WITHOUT_STAGE.includes(element.dataset.page!)) return;
    const { target } = event;
    // These have their own use for the arrows. Other buttons do not, whichever has the focus.
    const taken =
      target instanceof Element && target.closest('input, select, [tabindex="0"], .ask-once');
    if (taken && !stage.element.contains(taken)) return;
    event.preventDefault();
    stage.step(by);
  });

  function refresh(): void {
    const robot = data.robots.find(({ id }) => id === settings.robotId) ?? data.robots[0]!;
    const { results, runs } = known;
    const path = pathOf(known);
    const mode = modeOf(settings);
    const state: HomeState = { settings, robot, mode, results, runs, path, marks, day };
    front.show(state);
    pathPage.show(state);
    robotPage.show(state);
    drawer.rename('robot', robot.name);
    compare.show(state);
    labPage.show(state);
    stage.show(robot);
    side.set(settings.side);
    facing.set(settings.facing);
    pace.set(paceOf(settings));
    breakdowns.set(settings.breakdowns ? 'on' : 'off');
    volume.set(settings.volume);
    quality.set(settings.quality);
    camera.set(settings.camera);
    pieces.set(settings.pieceLook);
    text.set(settings.textSize);
    tree.set(settings.treeValue);
    resultList.show(state);
    twoPlayers.show(settings);
    tournament.show(state);
    measure();
    keys.replaceChildren(keyOverview(robot, settings.level));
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
