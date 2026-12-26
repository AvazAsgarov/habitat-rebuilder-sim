/** Those who sit in front of the picture: an eye for each of them, and a share of the window. */
import type { Scene, WebGLRenderer } from 'three';
import type { Team } from '../spec/field';
import { Eye } from './eye';
import { Split } from './split';
import type { PlayerView, ViewOptions } from './types';

/** The room behind everything, and the line between two halves. */
export const HAZE = 0xdfe3e6;
const INK = 0x15191c;

export class Seats {
  /** From left to right. The first one looks at the menu as well. */
  private readonly eyes: Eye[] = [];
  /** How many of them play. */
  private players = 1;
  private readonly split = new Split();
  private width = 1;
  private height = 1;
  private ratio = 1;

  constructor(
    private options: ViewOptions,
    private readonly isCalm: () => boolean,
    /** Where the eyes put what only they see. */
    private readonly scene: Scene,
  ) {
    this.eyeAt(0);
  }

  begin(teams: readonly Team[]): void {
    this.players = teams.length;
    this.split.begin(teams.length);
    teams.forEach((team, i) => this.eyeAt(i).begin(team, teams.length > 1));
    this.arrange();
  }

  /** The eyes of those who play. */
  get all(): readonly [Eye, ...Eye[]] {
    return this.eyes.slice(0, this.players) as [Eye, ...Eye[]];
  }

  /** The eye of this player. Without one, or for a robot that nobody drives: the first one. */
  of(player?: Team): Eye {
    const { all } = this;
    return all.find(({ team }) => team === player) ?? all[0];
  }

  at(x: number): Eye {
    return this.eyes[this.split.playerAt(x, this.width)]!;
  }

  setOptions(options: ViewOptions): void {
    this.options = options;
    this.eyes.forEach((eye, i) => eye.setView(this.viewOf(i)));
  }

  /** The window in CSS pixels, and how many real ones each of them has. */
  resize(width: number, height: number, ratio: number): void {
    [this.width, this.height, this.ratio] = [width, height, ratio];
    this.arrange();
  }

  /** The match is over: this eye gets the whole window. */
  grow(eye: Eye): void {
    this.split.grow(this.eyes.indexOf(eye), this.isCalm());
  }

  update(dt: number): void {
    this.split.update(dt);
    this.arrange();
  }

  draw(renderer: WebGLRenderer): void {
    if (this.players === 1) this.drawEye(renderer, this.all[0]);
    else this.drawHalves(renderer);
  }

  /** Nobody sees what belongs to the eye of another one. */
  drawEye(renderer: WebGLRenderer, eye: Eye): void {
    eye.group.visible = true;
    renderer.render(this.scene, eye.camera);
    eye.group.visible = false;
  }

  dispose(): void {
    for (const eye of this.eyes) eye.dispose();
  }

  private drawHalves(renderer: WebGLRenderer): void {
    const { all, width, height } = this;
    const parts = this.split.parts(width);
    const only = (from: number, to: number): void =>
      renderer.setScissor(from, 0, Math.max(0, to - from), height);
    // The graphics chip clears the whole window much faster than a part of it.
    renderer.clear();
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    // Under both edges as well: no gap opens where the window has broken pixels.
    only(parts[0]!.to - 1, parts[1]!.from + 1);
    renderer.setClearColor(INK);
    renderer.clearColor();
    renderer.setClearColor(HAZE);
    parts.forEach((part, i) => {
      if (part.to <= part.from) return;
      renderer.setViewport(part.left, 0, part.width, height);
      only(part.from, part.to);
      this.drawEye(renderer, all[i]!);
    });
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.autoClear = true;
  }

  private arrange(): void {
    const { width, height, ratio } = this;
    this.split.parts(width).forEach((part, i) => this.eyes[i]!.resize(part.width, height, ratio));
  }

  /** The eye is made when somebody sits here for the first time. */
  private eyeAt(seat: number): Eye {
    const known = this.eyes[seat];
    if (known) return known;
    const eye = new Eye(this.viewOf(seat), this.isCalm);
    this.eyes.push(eye);
    this.scene.add(eye.group);
    return eye;
  }

  private viewOf(seat: number): PlayerView {
    const { options } = this;
    return (seat > 0 && options.friend) || options;
  }
}
