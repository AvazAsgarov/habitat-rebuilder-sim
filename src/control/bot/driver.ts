import { getRobot } from '../../robots';
import { IDLE, type WorldState } from '../../sim/types';
import { MATCH_SECONDS } from '../../spec/rules';
import { Player, type Keys } from '../autopilot/player';
import { Caution } from './caution';
import { Contact } from './contact';
import { Escape } from './escape';
import { Guard } from './guard';
import { Play } from './play';
import { SKILLS } from './skills';
import { TroubleWatch } from './trouble';
import type { Bot, BotOptions, BotOrder } from './types';

/** Eyes, plans and fingers of one bot. It only decides which keys are down. */
export class BotDriver implements Bot {
  private readonly player: Player;
  private readonly contact: Contact;
  private readonly caution: Caution;
  private readonly watch: TroubleWatch;
  private readonly run: Keys;

  constructor({ team, robotId, skill, seed }: BotOptions) {
    const robot = getRobot(robotId);
    const level = SKILLS[skill];
    const { aim, pause, care } = level;
    const seconds = MATCH_SECONDS;
    this.player = new Player(robot, team, { seed, aim, pause, care, seconds, pace: 'full' });
    this.contact = new Contact(this.player);
    this.caution = new Caution(this.player, level.speed, this.contact);
    this.watch = new TroubleWatch(this.player, this.contact);
    const guard = new Guard(this.player, level, this.caution, this.watch);
    const escape = new Escape(this.player, guard);
    this.run = new Play(this.player, guard, escape).match();
  }

  update(state: WorldState): BotOrder {
    const { player } = this;
    player.see(state);
    this.contact.see();
    const step = this.run.next();
    if (step.done) return { command: IDLE, rescue: false };
    const keys = this.caution.check(step.value);
    this.watch.see(keys);
    return { command: player.send(keys), rescue: player.wantsRescue };
  }
}
