/** Every way to play. A new mode is one folder plus one line here. */
import { freePractice } from './free-practice';
import { soloMatch } from './solo-match';
import type { ModeDefinition } from './types';

export const MODES: readonly ModeDefinition[] = [freePractice, soloMatch];

export function getMode(id: string): ModeDefinition {
  const mode = MODES.find((candidate) => candidate.id === id);
  if (!mode) throw new Error(`Unknown mode: ${id}`);
  return mode;
}
