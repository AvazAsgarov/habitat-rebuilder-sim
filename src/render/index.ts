/** The 3D picture. The page calls createGameView once and feeds it positions. */
import type { Team } from '../spec/field';
import { Arena } from './arena';
import { breathe } from './breathe';
import type { GameView, ViewOptions } from './types';
import { openCard, View } from './view';

/**
 * Built in portions, because the menu in front of it has to answer in the meantime. The robot is the
 * one that is most likely asked for first.
 */
export async function createGameView(
  canvas: HTMLCanvasElement,
  options: ViewOptions,
  robotId: string,
  team: Team,
): Promise<GameView> {
  await breathe();
  const renderer = openCard(canvas);
  await breathe();
  const arena = new Arena(renderer);
  await breathe();
  const view = new View(canvas, options, renderer, arena);
  await breathe();
  await view.drawRobot(robotId, team);
  return view;
}

export type { GameView, ViewOptions, ViewStats } from './types';
