/** Eyes, plans and fingers of one bot. It only decides which keys are down. */
import { getRobot } from '../../robots';
import type { WorldState } from '../../sim/types';
import { MATCH_SECONDS } from '../../spec/rules';
import { Player, type Keys } from '../autopilot/player';
import type { Pace, PlayerInput } from '../types';
import { carelessPlaces, Mistakes } from './careless';
import { Caution } from './caution';
import { Contact } from './contact';
import { Escape } from './escape';
import { Guard } from './guard';
import { Hunter } from './hunter';
import { Play } from './play';
import type { SkillLevel } from './skills';
import { StandstillWatch } from './standstill';
import type { Outlook } from './survey';
import { TroubleWatch } from './trouble';
import type { Bot, BotOptions, BotOrder } from './types';

const NOTHING: PlayerInput = { held: new Set(), pressed: new Set() };

interface DriverOptions extends Omit<BotOptions, 'skill'> {
  readonly level: SkillLevel;
  /** The robot speed, one of those that a player can choose. */
  readonly pace: Pace;
}

export class BotDriver implements Bot {
  private readonly player: Player;
  private readonly contact: Contact;
  private readonly hunter: Hunter;
  private readonly caution: Caution;
  private readonly watch: TroubleWatch;
  private readonly standstill: StandstillWatch;
  private readonly mistakes: Mistakes | null;
  private readonly run: Keys;

  constructor({ team, robotId, level, pace, seed, plan, careless }: DriverOptions) {
    const robot = getRobot(robotId);
    const { aim, pause, care, overBumper } = level;
    const seconds = MATCH_SECONDS;
    const places = careless && carelessPlaces(team, careless);
    this.player = new Player(robot, team, {
      seed,
      aim,
      pause,
      care,
      seconds,
      pace,
      ...(overBumper && { overBumper }),
      ...(places && { places }),
    });
    this.mistakes = careless ? new Mistakes(this.player, careless) : null;
    this.contact = new Contact(this.player);
    this.hunter = new Hunter(this.player, this.contact);
    this.caution = new Caution(this.player, this.contact);
    this.watch = new TroubleWatch(this.player, this.contact);
    const guard = new Guard(this.player, level, this.caution, this.watch);
    const outlook = (): Outlook => ({
      chase: this.hunter.chase(),
      mayPush: this.contact.mayPush,
      nextComes: this.hunter.nextComes,
      pace,
    });
    const escape = new Escape(this.player, guard, outlook);
    const { player, hunter, mistakes } = this;
    const play = new Play(player, guard, escape, hunter, outlook, mistakes, plan);
    this.run = play.match();
    this.standstill = new StandstillWatch(player, escape, () => play.hasFinished);
  }

  update(state: WorldState): BotOrder {
    this.next(state);
    const { command } = this.player;
    return { command, rescue: this.wantsRescue, standstill: this.standstill.see() };
  }

  /** The keys for the next step, for a match in which it sits at the keyboard of a player. */
  next(state: WorldState): PlayerInput {
    const { player } = this;
    player.see(state);
    this.contact.see();
    this.hunter.see();
    const step = this.run.next();
    const wanted = step.done ? NOTHING : step.value;
    const keys = this.mistakes?.isRamming ? wanted : this.caution.check(wanted);
    this.watch.see(keys);
    player.send(keys);
    return keys;
  }

  get wantsRescue(): boolean {
    return this.player.wantsRescue;
  }
}
