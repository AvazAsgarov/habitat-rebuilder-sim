/** The motor of a side sits between its two wheels and turns each of them with a chain of its own. */
import type { Wheel } from '../../robots/types';
import type { Breakable, Chain } from '../types';

export const chainOf = ({ side, at }: Pick<Wheel, 'side' | 'at'>): Chain =>
  `${side}-${at[0] > 0 ? 'front' : 'rear'}-chain`;

export const isChain = (part: Breakable): part is Chain => part !== 'hand';
