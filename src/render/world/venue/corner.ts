/** Collects things, people and the shade under them for one part of the hall. */
import { fromAxisAngle, rotate, type Vec3 } from '../../../shared/math';
import type { Sculpt } from '../../shade/sculpt';
import type { Casting, Person } from './crowd';
import type { Spot } from './ground-shade';
import { isOnFloor, type PoseId } from './poses';
import { MODELS } from './wardrobe';

/** A thing with a place in the hall. `facing` is 0 towards the drivers. */
export interface Thing {
  readonly draw: (sculpt: Sculpt) => void;
  /** Things that look the same are drawn once. */
  readonly name: string;
  readonly at: Vec3;
  readonly facing: number;
  /**
   * The place on the floor of the group that it belongs to: a laptop leaves with its table. Without
   * one every point goes on its own.
   */
  readonly home: readonly [x: number, z: number] | null;
}

export interface Scene {
  readonly things: readonly Thing[];
  readonly people: readonly Person[];
  readonly spots: readonly Spot[];
}

export class Corner implements Scene {
  readonly things: Thing[] = [];
  readonly people: Person[] = [];
  readonly spots: Spot[] = [];
  private frame = { at: [0, 0, 0] as Vec3, facing: 0, isGroup: false };

  constructor(readonly cast: Casting) {}

  /** Puts a group round this place: what `fill` says is seen from there. */
  group(at: Vec3, facing: number, fill: () => void): this {
    const before = this.frame;
    this.frame = { at, facing, isGroup: true };
    fill();
    this.frame = before;
    return this;
  }

  thing(name: string, draw: Thing['draw'], at: Vec3 = [0, 0, 0], turn = 0): this {
    const { at: home, facing } = this.frame;
    this.things.push({
      name,
      draw,
      at: this.place(at),
      facing: facing + turn,
      home: [home[0], home[2]],
    });
    return this;
  }

  /** Something long. Of this only the part in front of the camera goes away. */
  line(name: string, draw: Thing['draw']): this {
    const { at, facing } = this.frame;
    this.things.push({ name, draw, at, facing, home: null });
    return this;
  }

  shade(
    at: readonly [number, number],
    size: readonly [number, number],
    blur: number,
    strength: number,
    turn = 0,
  ): this {
    const [x, , z] = this.place([at[0], 0, at[1]]);
    const [width, depth] = size;
    const { at: home, facing } = this.frame;
    this.spots.push({
      x,
      z,
      width,
      depth,
      turn: facing + turn,
      blur,
      strength,
      home: [home[0], home[2]],
    });
    return this;
  }

  /** Somebody in one of these poses who looks this way, seen from the place of the group. */
  person(
    at: Vec3,
    turn: number,
    poses: readonly PoseId[],
    { isChild, ...more }: Pick<Person, 'isStaff' | 'team'> & { readonly isChild?: true } = {},
  ): this {
    const { cast } = this;
    const [place, facing] = [this.place(at), this.frame.facing + turn];
    // Who belongs to a table goes with it, or somebody would sit there without a chair.
    const [x, , z] = this.frame.isGroup ? this.frame.at : place;
    const home = [x, z] as const;
    const model = cast.find(poses);
    const height = isChild ? cast.between(1.3, 1.48) : cast.between(1.52, 1.84);
    this.people.push({ at: place, facing, model, height, home, ...more });
    if (at[1] > 0) return this;
    const [width, depth] = isOnFloor(MODELS[model]!.pose) ? [0.26, 0.34] : [0.16, 0.1];
    this.spots.push({
      x: place[0],
      z: place[2],
      width,
      depth,
      turn: facing,
      blur: 0.3,
      strength: 0.5,
      home,
      ...(more.team ? { team: more.team } : {}),
    });
    return this;
  }

  private place(at: Vec3): Vec3 {
    const { at: home, facing } = this.frame;
    const [x, y, z] = rotate(fromAxisAngle([0, 1, 0], facing), at);
    return [home[0] + x, home[1] + y, home[2] + z];
  }
}
