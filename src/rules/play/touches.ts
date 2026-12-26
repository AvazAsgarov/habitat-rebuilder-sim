/** Who touched each piece last: a robot itself, or through other pieces. */
import type { Team } from '../../spec/field';
import type { RobotState } from '../../sim/types';
import type { StateView } from '../state-view';

interface Touch {
  readonly id: number;
  /** Null when both robots were at it at the same moment. */
  readonly by: Team | null;
  /** Match seconds. */
  readonly at: number;
  /** How many pieces were between the robot and this one. */
  readonly between: number;
}
/** Only pieces that a robot has moved so far, or that lay against such a piece. */
export type Touches = readonly Touch[];

/**
 * A robot that touches a piece also touches those that lie against it, and so on. The nearer robot
 * counts. A piece that rolls on later takes its touch along to every piece that it meets. `answersFor`
 * names the team that a robot touches for: a parked one may be shoved through the pieces.
 */
export function noteTouches(
  last: Touches,
  view: StateView,
  answersFor: (robot: RobotState) => Team,
): Touches {
  const touches = new Map(last.map((touch) => [touch.id, touch]));
  const news: Touch[] = [...last];
  const note = (touch: Touch): void => {
    const known = touches.get(touch.id);
    const closer = known ? touch.at - known.at || known.between - touch.between : 1;
    if (closer < 0 || (closer === 0 && (known?.by === touch.by || known?.by === null))) return;
    const noted = closer === 0 ? { ...touch, by: null } : touch;
    touches.set(noted.id, noted);
    news.push(noted);
  };
  const at = view.state.time;
  for (const robot of view.state.robots) {
    const by = answersFor(robot);
    for (const id of view.onRobot[robot.team]) note({ id, by, at, between: 0 });
  }
  // The loop also visits what is noted while it runs.
  for (const touch of news) {
    const between = touch.between + 1;
    for (const id of view.neighbours(touch.id)) note({ ...touch, id, between });
  }
  return [...touches.values()];
}

/** The other robot touched it last. A piece that rolled over by itself comes from nobody. */
export const isFromOther = (touches: Touches, id: number, team: Team): boolean => {
  const by = touches.find((touch) => touch.id === id)?.by ?? null;
  return by !== null && by !== team;
};
