/** Gets out of a narrow place with short moves, the way a driver leaves a tight parking space. */
import { degrees } from '../../spec/units';
import type { Leg } from '../autopilot/driving';
import type { Keys, Player, Stand } from '../autopilot/player';
import { legsOf, longer, pointAhead, startAt, type Step } from './steps';
import { Portions } from './portions';
import { Queue } from './queue';
import { rivalNear } from './rival';
import { Survey } from './survey';

/** One move: a turn on the spot, then a short straight drive. In radians and metres. */
const TURNS = [0, -20, 20, -45, 45].map(degrees);
const DRIVES = [-0.16, -0.07, 0.07, 0.16];
/** Places closer together than this are the same, in metres and radians. */
const SAME_PLACE = 0.04;
const SAME_HEADING = degrees(15);
/** With the other robot this far away, in metres, there is always room to turn. */
const PLENTY = 0.9;
/** Seconds that each missing metre to that takes about. */
const SECONDS_PER_METRE = 1.5;
const MOST_LOOKS = 4000;
const LOOKS_PER_STEP = 50;

interface Candidate {
  readonly step: Step;
  readonly least: number;
}

/** Short moves to a place where the robot can turn round, or null when there are none. */
export function* wayOut(player: Player): Keys<readonly Leg[] | null> {
  const rival = rivalNear(player);
  if (!rival) return null;
  const survey = new Survey(player, { isNarrow: true });
  const [x, , z] = rival.robot.position;
  const missing = (at: Stand): number => Math.max(0, PLENTY - Math.hypot(at.x - x, at.z - z));
  const candidates = new Queue<Candidate>();
  const seen = new Set<string>();
  const work = new Portions(survey, LOOKS_PER_STEP);
  candidates.push({ step: startAt(player.stand), least: 0 });
  while (survey.looked < MOST_LOOKS) {
    if (work.isEnough()) yield* player.hold();
    const next = candidates.pop();
    if (!next) return null;
    const { step } = next;
    const place = nameOf(step.end);
    if (seen.has(place)) continue;
    seen.add(place);
    if (step.leg && survey.hasRoomToTurn(step.end)) return legsOf(step);
    for (const turn of TURNS) {
      const from = { ...step.end, heading: step.end.heading + turn };
      for (const way of DRIVES) {
        const move = longer(step, { to: pointAhead(from, way), backwards: way < 0 });
        if (seen.has(nameOf(move.end)) || !survey.isPossible(move)) continue;
        candidates.push({
          step: move,
          least: survey.look(move) + missing(move.end) * SECONDS_PER_METRE,
        });
      }
    }
  }
  return null;
}

const nameOf = ({ x, z, heading }: Stand): string => {
  const turned = Math.round(
    (heading - 2 * Math.PI * Math.floor(heading / (2 * Math.PI))) / SAME_HEADING,
  );
  return [Math.round(x / SAME_PLACE), Math.round(z / SAME_PLACE), turned % 24].join();
};
