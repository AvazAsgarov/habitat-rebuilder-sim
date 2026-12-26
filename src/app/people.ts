/** The people in front of the keyboard during a match, and which key belongs to whom. */
import { crewKeys, KEYS, PAGE_KEYS, SIDES, type KeySet, type Side } from '../control';
import type { Team } from '../spec/field';
import { HeldKeys } from './keyboard';
import type { Hands } from './protocol';

/** Of two friends the left one drives blue, as on the field. */
export const TEAM_AT: Readonly<Record<Side, Team>> = { left: 'blue', right: 'red' };

type PageKeys = KeySet['page'][Side];

interface Person {
  readonly keys: HeldKeys;
  readonly page: PageKeys;
  /** Whose robot it is. */
  readonly team: Team;
}

export interface Wish {
  readonly for: keyof PageKeys;
  readonly team: Team;
}

export class People {
  private constructor(private readonly persons: readonly Person[]) {}

  static readonly alone = (team: Team): People =>
    new People([{ keys: new HeldKeys(KEYS), page: PAGE_KEYS, team }]);

  /** Each of them drives a robot. */
  static readonly friends = ({ keys, page }: KeySet): People =>
    new People(
      SIDES.map((side) => ({
        keys: new HeldKeys(keys[side]),
        page: page[side],
        team: TEAM_AT[side],
      })),
    );

  /** They share one robot. */
  static crew(set: KeySet, driver: Side, team: Team): People {
    const keys = crewKeys(set, driver);
    return new People(
      SIDES.map((side) => ({
        keys: new HeldKeys(keys[side]),
        page: set.page[side],
        team,
      })),
    );
  }

  get areTwo(): boolean {
    return this.persons.length > 1;
  }

  /** True when the key drives a robot, so the page must not use it. */
  press(code: string, repeat = false): boolean {
    return this.persons.some(({ keys }) => keys.press(code, repeat));
  }

  release(code: string): void {
    for (const { keys } of this.persons) keys.release(code);
  }

  /**
   * Shift is up. Windows says nothing when one of two Shift keys goes up, and the robot would stay
   * slow.
   */
  releaseShift(): void {
    this.release('ShiftLeft');
    this.release('ShiftRight');
  }

  /** Nobody holds anything any more. */
  clear(): void {
    for (const { keys } of this.persons) keys.clear();
  }

  /** One for each robot: two people who share it are one pair of hands. */
  takeHands(): Hands[] {
    const hands = new Map<Team, Hands>();
    for (const { keys, team } of this.persons) {
      const { held, pressed } = keys.takeHands();
      const other = hands.get(team) ?? { held: [], pressed: [] };
      hands.set(team, {
        held: [...other.held, ...held],
        pressed: [...other.pressed, ...pressed],
      });
    }
    return [...hands.values()];
  }

  /** What somebody asks the page for with this key, and for which robot. */
  wish(code: string): Wish | null {
    for (const { page, team } of this.persons) {
      if (code === page.camera) return { for: 'camera', team };
      if (code === page.rescue) return { for: 'rescue', team };
    }
    return null;
  }
}
