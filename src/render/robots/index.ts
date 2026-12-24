/** How each robot looks. A new robot is one file plus one line here. */
import { buildClassBotPlus } from './class-bot-plus';
import { buildPlain } from './plain';
import { buildRollerTube } from './roller-tube';
import { buildTreeLifter } from './tree-lifter';
import type { RobotBuilder } from './types';

const BUILDERS: Readonly<Record<string, RobotBuilder>> = {
  'class-bot-plus': buildClassBotPlus,
  'tree-lifter': buildTreeLifter,
  'roller-tube': buildRollerTube,
};

/** A robot without its own look is drawn as its plain colliders. */
export const robotBuilder = (id: string): RobotBuilder => BUILDERS[id] ?? buildPlain;

export type { RobotBuilder, RobotLook } from './types';
