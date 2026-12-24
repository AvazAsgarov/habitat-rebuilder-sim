import type { SessionStatus } from '../../modes/types';

/** The robots are off. Only the pieces may still move. */
export const isOver = (status: Pick<SessionStatus, 'phase'> | null): boolean =>
  status?.phase === 'settling' || status?.phase === 'finished';
