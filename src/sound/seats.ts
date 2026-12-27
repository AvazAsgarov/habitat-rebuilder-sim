/** Where the listeners sit: from which side they hear something, and how loud the robots are. */
import { FIELD_SIZE, START_POSES, type Team } from '../spec/field';
import { OTHER_ROBOT_DB, SHARED_DB } from './levels';

/** How far to the side the robot of each of two players is, from 0 to 1. */
const SEATS = 0.34;
/** How far to the side something at the wall of the field is, for one player. */
const WIDE = 0.55;
/** The own robot stays near the middle: the camera is always with it. */
const OWN = 0.2;
/** The same with two, who have a side each. */
const BESIDE = 0.12;

export class Seats {
  /** Two of them sit side by side, the first one on the left, as in the picture. */
  constructor(private readonly players: readonly Team[]) {}

  private get areTwo(): boolean {
    return this.players.length > 1;
  }

  /** Nobody here drives this robot. */
  isFar(team: Team): boolean {
    return !this.players.includes(team);
  }

  /** How much louder than the robot of a player who plays alone, in dB. */
  robotDb(team: Team): number {
    if (this.isFar(team)) return OTHER_ROBOT_DB;
    return this.areTwo ? SHARED_DB : 0;
  }

  /** A signal sits at the side of the one whom it is for. */
  sideOf(whose: Team | null): number {
    if (!whose) return 0;
    const at = this.players.indexOf(whose);
    if (this.areTwo) return at < 0 ? 0 : at === 0 ? -SEATS : SEATS;
    return at < 0 ? SEATS * Math.sign(START_POSES[whose].x) : 0;
  }

  /** `x`: across the field, in metres from its middle. */
  robotAt(team: Team, x: number): number {
    const across = x / (FIELD_SIZE / 2);
    if (this.areTwo) return this.sideOf(team) + BESIDE * across;
    return across * (this.isFar(team) ? WIDE : OWN);
  }

  /** The same for a blow, which belongs to nobody. */
  blowAt(x: number): number {
    return (WIDE * x) / (FIELD_SIZE / 2);
  }
}
