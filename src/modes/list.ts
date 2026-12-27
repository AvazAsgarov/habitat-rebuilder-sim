/** Every way to play. A new mode is one folder plus one line here. */
import { botMatch } from './bot-match';
import { freePractice } from './free-practice';
import { friendMatch } from './friend-match';
import { judging } from './judging';
import { lastSeconds } from './last-seconds';
import { nurseryRush } from './nursery-rush';
import { precision } from './precision';
import { rampRun } from './ramp-run';
import { soloMatch } from './solo-match';
import { tournamentMatch } from './tournament/match';
import type { ModeDefinition } from './types';

export const MODES: readonly ModeDefinition[] = [
  freePractice,
  soloMatch,
  botMatch,
  judging,
  friendMatch,
  tournamentMatch,
  precision,
  rampRun,
  nurseryRush,
  lastSeconds,
];

export function getMode(id: string): ModeDefinition {
  const mode = MODES.find((candidate) => candidate.id === id);
  if (!mode) throw new Error(`Unknown mode: ${id}`);
  return mode;
}
