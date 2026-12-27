/** Every robot the student can choose. A new robot is one file plus one line here. */
import { classBotPlus } from './class-bot-plus';
import { rollerTube } from './roller-tube';
import { treeLifter } from './tree-lifter';
import type { RobotDefinition } from './types';

export const ROBOTS: readonly RobotDefinition[] = [classBotPlus, treeLifter, rollerTube];

export function getRobot(id: string): RobotDefinition {
  const robot = ROBOTS.find((candidate) => candidate.id === id);
  if (!robot) throw new Error(`Unknown robot: ${id}`);
  return robot;
}

export type { PoseName, RobotDefinition } from './types';
export { POSES } from './types';
