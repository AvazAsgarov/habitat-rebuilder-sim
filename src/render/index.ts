/** The 3D picture. The page calls createGameView once and feeds it positions. */
import type { Team } from '../spec/field';
import { breathe } from './breathe';
import { inPortions } from './steps';
import type { GameView, ViewOptions } from './types';
import { buildParts, View } from './view';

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
  const parts = await inPortions(buildParts(canvas, options));
  await breathe();
  const view = new View(canvas, options, parts);
  await breathe();
  await view.drawRobot(robotId, team);
  await view.ready();
  return view;
}

export type { GameView, ViewOptions, ViewStats } from './types';
