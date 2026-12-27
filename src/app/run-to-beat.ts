/** The best run of a drill: its ghost on the field, and on the board how far this run is behind it. */
import type { Pace } from '../control/types';
import type { ModeDefinition, SessionOptions, SessionUpdate } from '../modes/types';
import { isOutdated, PACES } from '../progress';
import type { GameView } from '../render/types';
import type { WorldSetup } from '../sim/types';
import type { GameUi } from '../ui/types';
import type { Logbook } from './logbook';
import { Race } from './race';

const isFaster = (pace: Pace, than: Pace): boolean => PACES.indexOf(pace) > PACES.indexOf(than);

export class RunToBeat {
  private drill: ModeDefinition['drill'];
  /** The options of this match, with the fastest speed so far: that is the one its result counts for. */
  private played: (SessionOptions & { readonly pace: Pace }) | null = null;
  /** The place of the player's robot in every frame. */
  private seat = 0;
  /** Only in a drill that takes the time, and with a best run to compare with. */
  private race: Race | null = null;

  constructor(
    private readonly ui: GameUi,
    private readonly view: () => GameView,
    private readonly logbook: Logbook,
  ) {}

  /** A new match. Without a drill there is no run to beat. */
  start({ drill }: ModeDefinition, options: SessionOptions, { robots }: WorldSetup): void {
    this.drill = drill;
    this.played = { ...options, pace: options.pace ?? 'full' };
    this.seat = robots.findIndex(({ team }) => team === options.team);
    this.show();
  }

  /** The player has changed the speed of the robot in the middle of the match. */
  changePace(pace: Pace): void {
    if (!this.played || !isFaster(pace, this.played.pace)) return;
    this.played = { ...this.played, pace };
    this.show();
  }

  watch({ drill }: SessionUpdate['status'], { robots }: SessionUpdate['scene']): void {
    if (!drill || !this.race) return;
    this.ui.showGap(this.race.update(drill, robots[this.seat]!));
  }

  /** The ghost drives along, unless the robots of its version drove differently. */
  private show(): void {
    const { drill } = this;
    const played = this.played!;
    const situation = drill?.situations?.of(played.seed).id;
    const best = drill ? this.logbook.runToBeat({ ...played, situation }) : null;
    const rival = best && !isOutdated(best) ? best : null;
    this.view().setGhost((drill?.ghost && rival?.track) || null);
    this.race = rival?.steps ? new Race({ ...rival, steps: rival.steps }, drill?.ghost) : null;
    this.ui.showBestRun(best);
  }
}
