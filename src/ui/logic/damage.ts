/** What hard hits did to the robot, in a few words. */
import { RULES } from '../../spec/rules';
import type { Breakable, Damage } from '../../sim/types';
import { pageKey } from './key-names';

/** Seconds for which a hard hit without harm is worth a line. */
const HARD_HIT_SHOWN = 2;

const isChain = (part: Breakable): boolean => part !== 'hand';

/** For the match display: what does not work, and which key helps. Empty when all is well. */
export function damageNow(damage: Damage | undefined): string {
  if (!damage) return '';
  const { broken, hitAgo } = damage;
  if (broken.length === 0) {
    return hitAgo !== null && hitAgo < HARD_HIT_SHOWN ? 'That was hard.' : '';
  }
  const chains = broken.filter(isChain);
  const hand = broken.includes('hand');
  const names = [
    ...(chains.length === 2 ? ['both chains'] : []),
    ...(chains.length === 1 ? [`the ${chains[0]!.replace('-', ' ')}`] : []),
    ...(hand ? ['the hand'] : []),
  ].join(' and ');
  const isOne = broken.length === 1;
  const state = `${isOne ? 'is' : 'are'} ${hand ? 'broken' : 'off'}`;
  const cost = -RULES['P-TOUCH'].points;
  const help = `${pageKey('rescue')} repairs ${isOne ? 'it' : 'them'} for ${cost} points.`;
  const words = `${names} ${state}. ${help}`;
  return words[0]!.toUpperCase() + words.slice(1);
}

/** For the result: one line about how the robot was treated. */
export function hitsLine({ hardHits, worn }: Pick<Damage, 'hardHits' | 'worn'>): string {
  if (hardHits === 0) return 'No hard hits. Ready for the next match.';
  const hits = `${hardHits} hard ${hardHits === 1 ? 'hit' : 'hits'}.`;
  const servos = worn.filter((part) => part === 'hand').length;
  // The same chain is tightened once, however often it came off.
  const chains = new Set(worn.filter(isChain)).size;
  const needs = [...some(servos, 'new servo'), ...some(chains, 'tighter chain')];
  return `${hits} ${needs.length > 0 ? `The robot needs ${needs.join(' and ')}.` : 'Nothing broke.'}`;
}

const some = (count: number, thing: string): string[] =>
  count === 0 ? [] : [count === 1 ? `a ${thing}` : `${count} ${thing}s`];
