/** The 3D picture. The page calls createGameView once and feeds it positions. */
import type { GameView, ViewOptions } from './types';
import { View } from './view';

export const createGameView = (canvas: HTMLCanvasElement, options: ViewOptions): GameView =>
  new View(canvas, options);

export type { GameView, ViewOptions, ViewStats } from './types';
