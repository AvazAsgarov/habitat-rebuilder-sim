/** Connects the picture, the menus, the keyboard and the physics worker. */
import { KEYS } from '../control';
import { MODES, getMode } from '../modes';
import type { ModeDefinition, SessionOptions } from '../modes/types';
import {
  bestResult,
  clearResults,
  loadResults,
  loadSettings,
  saveResult,
  saveSettings,
  type CameraMode,
  type SavedResult,
  type Settings,
} from '../progress';
import { createGameView } from '../render';
import type { GameView, ViewOptions } from '../render/types';
import { ROBOTS } from '../robots';
import { createGameUi } from '../ui';
import type { GameUi, UiActions } from '../ui/types';
import { HeldKeys } from './keyboard';
import type { FromWorker, ToWorker } from './protocol';

type Screen = 'home' | 'loading' | 'match' | 'paused' | 'result' | 'error';

const CAMERAS: readonly CameraMode[] = ['driver', 'chase', 'top', 'claw'];

export class Game implements UiActions {
  private readonly keys = new HeldKeys(KEYS);
  private readonly worker: Worker;
  private readonly view: GameView;
  private readonly ui: GameUi;
  private settings: Settings = loadSettings();
  private results: readonly SavedResult[] = loadResults();
  private screen: Screen = 'home';
  private mode: ModeDefinition = MODES[0]!;

  constructor(canvas: HTMLCanvasElement, root: HTMLElement, version: string) {
    this.ui = createGameUi(root, { modes: MODES, robots: ROBOTS, version }, this);
    this.view = createGameView(canvas, this.viewOptions());
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (event: MessageEvent<FromWorker>) => this.receive(event.data);
    this.worker.onerror = (event) => this.fail(event.message || 'The physics could not start.');

    const resize = (): void => this.view.resize(window.innerWidth, window.innerHeight);
    window.addEventListener('resize', resize);
    resize();
    window.addEventListener('keydown', (event) => this.keyDown(event));
    window.addEventListener('keyup', (event) => this.keys.release(event.code));
    window.addEventListener('blur', () => this.pause());
    document.addEventListener('visibilitychange', () => document.hidden && this.pause());

    this.goHome();
    requestAnimationFrame(this.draw);
  }

  start(modeId: string): void {
    this.mode = getMode(modeId);
    this.screen = 'loading';
    this.ui.showLoading();
    this.keys.clear();
    const options: SessionOptions = {
      modeId,
      robotId: this.settings.robotId,
      level: this.settings.level,
      treeValue: this.settings.treeValue,
      team: 'blue',
      seed: crypto.getRandomValues(new Uint32Array(1))[0]!,
    };
    this.send({ type: 'start', options });
  }

  pause(): void {
    this.keys.clear();
    if (this.screen !== 'match') return;
    this.screen = 'paused';
    this.send({ type: 'pause', paused: true });
    this.ui.showPause(this.settings);
  }

  resume(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'match';
    this.keys.clear();
    this.ui.hidePause();
    this.send({ type: 'pause', paused: false });
  }

  restart(): void {
    this.start(this.mode.id);
  }

  finish(): void {
    this.resume();
    if (this.screen === 'match') this.send({ type: 'finish' });
  }

  quit(): void {
    this.send({ type: 'stop' });
    this.goHome();
  }

  rescue(): void {
    if (this.screen === 'match') this.send({ type: 'rescue' });
  }

  changeSettings(settings: Settings): void {
    this.settings = settings;
    saveSettings(settings);
    this.view.setOptions(this.viewOptions());
  }

  clearResults(): void {
    clearResults();
    this.results = [];
  }

  private goHome(): void {
    this.screen = 'home';
    this.view.showIdle();
    this.ui.showHome(this.settings, this.results);
  }

  private viewOptions(): ViewOptions {
    const { quality, pieceLook, camera, level } = this.settings;
    return { quality, pieceLook, camera, aimGuide: level !== 'hard' };
  }

  private keyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.code === 'Escape' && !event.repeat) {
      if (this.screen === 'match') this.pause();
      else if (this.screen === 'paused') this.resume();
      return;
    }
    if (this.screen !== 'match') return;
    if (this.keys.press(event.code)) event.preventDefault();
    else if (event.repeat) return;
    else if (event.code === 'KeyC') this.nextCamera();
    else if (event.code === 'KeyT') this.rescue();
  }

  private nextCamera(): void {
    const next = CAMERAS[(CAMERAS.indexOf(this.settings.camera) + 1) % CAMERAS.length]!;
    this.changeSettings({ ...this.settings, camera: next });
    this.ui.updateSettings(this.settings);
  }

  private receive(message: FromWorker): void {
    if (message.type === 'error') return this.fail(message.message);
    if (message.type === 'ready') {
      if (this.screen !== 'loading') return;
      this.view.load(message.setup, message.options.team);
      this.screen = 'match';
      this.ui.showMatch(this.mode, this.settings);
      // The window may have lost its focus while the match was loading.
      if (!document.hasFocus()) this.pause();
      return;
    }
    if (this.screen !== 'match' && this.screen !== 'paused') return;
    const { status, scene, events, result } = message.update;
    this.view.push(scene, status, performance.now());
    this.ui.updateMatch(status, this.view.stats());
    if (events.length > 0) this.ui.addEvents(events);
    if (result) {
      const best = bestResult(this.results, result.modeId, result.treeValue);
      this.results = saveResult(result);
      this.screen = 'result';
      this.ui.showResult(result, best);
    }
  }

  private fail(message: string): void {
    this.screen = 'error';
    this.send({ type: 'stop' });
    this.ui.showError(message);
  }

  private send(message: ToWorker): void {
    this.worker.postMessage(message);
  }

  private readonly draw = (nowMs: number): void => {
    requestAnimationFrame(this.draw);
    if (this.screen === 'match') {
      this.send({ type: 'input', held: this.keys.held(), pressed: this.keys.takePressed() });
    }
    this.view.render(nowMs);
  };
}
