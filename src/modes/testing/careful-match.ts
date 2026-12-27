/** A whole match that the automatic driver plays with a robot that can break. */
import { Autopilot } from '../../control/autopilot';
import type { Accuracy } from '../../control/autopilot/options';
import { getRobot } from '../../robots';
import { MATCH_SECONDS } from '../../spec/rules';
import type { MatchResult, SessionOptions } from '../types';
import { playDrill } from './play-drill';

export function playCareful(robotId: string, accuracy: Accuracy): Promise<MatchResult> {
  const options: SessionOptions = {
    modeId: 'solo-match',
    robotId,
    level: 'easy',
    treeValue: 140,
    team: 'blue',
    seed: 1,
    breakdowns: true,
  };
  const { seed, team } = options;
  const order = { ...accuracy, seed, seconds: MATCH_SECONDS };
  return playDrill(options, new Autopilot(getRobot(robotId), team, order));
}
