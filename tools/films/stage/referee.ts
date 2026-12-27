/** Lets a film judge a match: the room of the simulator, and presses that somebody wrote down before. */
import { JudgeRoom } from '../../../src/app/judge-room';
import type { Logbook } from '../../../src/app/logbook';
import type { ToWorker } from '../../../src/app/protocol';
import { judgedOptions } from '../../../src/modes/judging';
import type { GameView } from '../../../src/render/types';
import type { SoundView } from '../../../src/sound/types';
import type { GameUi } from '../../../src/ui/types';
import type { Play } from './play';

/** What somebody presses, each at a second of the film. */
export type Presses = readonly (readonly [at: number, press: (room: JudgeRoom) => void])[];

/** Seconds that the match is played ahead: a call is judged by what comes after it as well. */
const AHEAD = 10;
/** Milliseconds between two looks at the clock on the way to the first picture. */
const STRIDE = 100;

export class Referee {
  private readonly room: JudgeRoom;
  private pressed = 0;
  private time = 0;

  /** `number`: which of the matches to judge it is. `play` plays it, and the worker is not needed. */
  constructor(
    private readonly play: Play,
    number: number,
    { ui, view, sound }: { ui: GameUi; view: GameView; sound: Pick<SoundView, 'show' | 'pause'> },
    private readonly presses: Presses,
  ) {
    const show = (time: number): void =>
      this.room.receive({ type: 'scene', ...play.lookAt((this.time = time)) });
    const answer = (message: ToWorker): void => {
      if (message.type === 'look') show(message.time);
      if (message.type === 'review') this.room.review({ type: 'review', ...play.review() });
    };
    // Nobody finishes a match in a film, so nothing has to be kept.
    this.room = new JudgeRoom(ui, () => view, answer, sound, {} as Logbook);
    this.room.prepare(number);
    const first = { ...play.lookAt(0), events: [], moments: [], result: null };
    this.room.meet({ type: 'ready', setup: play.setup, options: judgedOptions(number), first });
  }

  /** Runs through the match to this second. `pass` lets a moment pass for the whole page. */
  goTo(second: number, pass: (ms: number) => number): void {
    const { play, room } = this;
    while (play.look().time < second + AHEAD) play.step();
    room.open();
    const { log, free, known } = play.truth!;
    room.learn({ type: 'truth', log, free, known, end: null });
    room.draw(pass(0));
    while (this.time < second - STRIDE / 1000) room.draw(pass(STRIDE));
  }

  /** `at` is the second of the film. */
  draw(at: number, nowMs: number): void {
    const { presses, room } = this;
    while (presses[this.pressed] && presses[this.pressed]![0] <= at) {
      presses[this.pressed]![1](room);
      this.pressed += 1;
    }
    room.draw(nowMs);
  }
}
