/** What the robot carries and what lies loose on its side, against what the rules allow. */
import type { SessionStatus } from '../../modes/types';
import { MAX_CARRIED, MAX_LOOSE } from '../../spec/rules';
import { carriedLook, isFinalStretch, looseLook } from '../logic/warnings';
import { el } from './dom';
import { createCounter } from './numbers';

export function createCounters() {
  const carried = createCounter('Carrying', MAX_CARRIED, carriedLook);
  const loose = createCounter('Loose on your side', MAX_LOOSE, looseLook);
  return {
    element: el('div', { class: 'plate counters' }, carried.element, loose.element),
    reset() {
      carried.set(0);
      loose.set(0);
    },
    update({ robot, phase, remaining }: SessionStatus) {
      const isFinal = phase === 'running' && isFinalStretch(remaining);
      carried.set(robot.carrying, isFinal && !robot.isKeepingFree);
      loose.set(robot.loose, isFinal);
    },
  };
}
