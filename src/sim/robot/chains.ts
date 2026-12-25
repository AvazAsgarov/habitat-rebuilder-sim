/** The motor of a side sits between its two wheels and turns each of them with a chain of its own. */
import type { Wheel } from '../../robots/types';
import type { Breakable, Chain } from '../types';

export const chainOf = ({ side, at }: Pick<Wheel, 'side' | 'at'>): Chain =>
  `${side}-${at[0] > 0 ? 'front' : 'rear'}-chain`;

export const isChain = (part: Breakable): part is Chain => part !== 'hand';

/** The sides that have lost both chains, so that their motor turns no wheel. */
export const lameSides = (broken: readonly Breakable[]): Wheel['side'][] =>
  (['left', 'right'] as const).filter((side) =>
    (['front', 'rear'] as const).every((end) => broken.includes(`${side}-${end}-chain`)),
  );
