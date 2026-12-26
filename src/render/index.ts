/** The 3D picture. The page calls createGameView once and feeds it positions. */
import { breathe } from './breathe';
import type { GameView, ViewOptions } from './types';
import { openCard, View } from './view';

/** Built in portions, because the menu in front of it has to answer in the meantime. */
export async function createGameView(
  canvas: HTMLCanvasElement,
  options: ViewOptions,
): Promise<GameView> {
  await breathe();
  const renderer = openCard(canvas);
  await breathe();
  const view = new View(canvas, options, renderer);
  await view.ready();
  return view;
}

export type { GameView, ViewOptions, ViewStats } from './types';
