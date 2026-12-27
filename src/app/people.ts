/** The people in front of the keyboard during a match, and which key belongs to whom. */
import {
  crewKeys,
  KEYS,
  PAGE_KEYS,
  SIDES,
  TEAM_AT,
  type KeyMap,
  type KeySet,
  type Side,
} from '../control';
import type { Team } from '../spec/field';
import { HeldKeys } from './held-keys';
import type { Hands } from './protocol';

type PageKeys = KeySet['page'][Side];

interface Person {
  /** For the robot. */
  readonly keys: HeldKeys;
  /** For the page. */
  readonly page: Partial<PageKeys>;
  /** Whose robot it is. */
  readonly team: Team;
}

export interface Wish {
  readonly for: keyof PageKeys;
  readonly team: Team;
}

/** One of two: a rescue costs points, so its key is held like one for the robot. */
const oneOfTwo = (keys: KeyMap, { camera, rescue }: PageKeys, team: Team): Person => ({
  keys: new HeldKeys({ ...keys, [rescue]: 'rescue' }),
  page: { camera },
  team,
});

export class People {
  private constructor(private readonly persons: readonly Person[]) {}

  static readonly alone = (team: Team): People =>
    new People([{ keys: new HeldKeys(KEYS), page: PAGE_KEYS, team }]);

  /** Each of them drives a robot. */
  static readonly friends = ({ keys, page }: KeySet): People =>
    new People(SIDES.map((side) => oneOfTwo(keys[side], page[side], TEAM_AT[side])));

  /** They share one robot. */
  static crew(set: KeySet, driver: Side, team: Team): People {
    const keys = crewKeys(set, driver);
    return new People(SIDES.map((side) => oneOfTwo(keys[side], set.page[side], team)));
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
