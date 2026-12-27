/** The 3D picture: the menu does not wait for it, and a match opens together with its first picture. */
import type { Settings } from '../progress';
import type { GameView, ViewOptions } from '../render/types';
import type { WorldSetup } from '../sim/types';
import type { Listeners, SoundView } from '../sound';
import type { Team } from '../spec/field';
import { drawsWithoutCard } from './graphics-card';

/** What is about to open, once the view has drawn its first picture. */
export interface Coming {
  readonly setup: WorldSetup;
  /** The players, each with a camera of their own. */
  readonly teams: readonly Team[];
  readonly listeners: Listeners;
  /** Puts the pieces, the robots and the camera at their places. */
  readonly arrange: () => void;
  readonly begin: () => void;
}

/** What the picture has to know about the page. */
interface Page {
  readonly settings: () => Settings;
  readonly options: () => ViewOptions;
  /** One rem of the page, in CSS pixels. */
  readonly rem: () => number;
  /** The player waits for something to open. */
  readonly isLoading: () => boolean;
  /** The view is there. */
  readonly arrived: () => void;
  /** What the player waited for has begun. */
  readonly opened: () => void;
  readonly fail: (error: unknown) => void;
}

export class Stage {
  private loaded: GameView | null = null;
  /** The first picture of what it built last is on the screen, so it can go on drawing. */
  private isDrawn = false;
  /** It is ready to begin, but its picture is not there yet. */
  private next: Coming | null = null;
  private isWithoutCard = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly sound: SoundView,
    private readonly page: Page,
  ) {}

  /** The menu comes first, so at first there is none. */
  get view(): GameView | null {
    return this.loaded;
  }

  get withoutCard(): boolean {
    return this.isWithoutCard;
  }

  /** Two thirds of the code are the 3D view, and it takes a moment to build. */
  load(): void {
    this.build().catch(this.page.fail);
  }

  private async build(): Promise<void> {
    const { canvas, page } = this;
    const { createGameView } = await import('../render');
    const { robotId, side } = page.settings();
    const view = await createGameView(canvas, page.options(), robotId, side);
    this.loaded = view;
    // Meanwhile the player may have changed the settings, or started a match for two.
    this.refresh();
    this.isWithoutCard = drawsWithoutCard(canvas);
    this.resize();
    page.arrived();
    await view.firstPicture();
    this.isDrawn = true;
    canvas.classList.add('is-drawn');
    if (this.next) this.prepare(this.next);
  }

  resize(): void {
    this.loaded?.resize(window.innerWidth, window.innerHeight, this.page.rem());
  }

  /** The player has chosen something, or another page begins. */
  refresh(): void {
    this.loaded?.setOptions(this.page.options());
  }

  /** It opens as soon as the view is there. */
  open(coming: Coming): void {
    this.next = coming;
    if (this.isDrawn) this.prepare(coming);
  }

  /** Something else was asked for before it could open. */
  forget(): void {
    this.next = null;
  }

  /** Draws its field, behind the note that it is coming. */
  private prepare(coming: Coming): void {
    if (!this.page.isLoading()) return;
    const view = this.loaded!;
    this.isDrawn = false;
    view.load(coming.setup, coming.teams);
    this.sound.load(coming.setup, coming.listeners);
    coming.arrange();
    view.firstPicture().then(() => {
      this.isDrawn = true;
      if (this.next !== coming) return this.next ? this.prepare(this.next) : undefined;
      this.next = null;
      if (!this.page.isLoading()) return;
      coming.begin();
      this.page.opened();
    }, this.page.fail);
  }

  draw(nowMs: number): void {
    if (this.isDrawn) this.loaded!.render(nowMs);
  }
}
