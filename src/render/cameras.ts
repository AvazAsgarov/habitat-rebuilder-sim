/** Where the camera stands. Pure numbers, so that the limits can be tested without a screen. */
import { add, clamp, dot, scale, sub, type Vec3 } from '../shared/math';
import type { CameraMode } from '../progress/types';
import {
  CONTAINER,
  CONTAINER_SPOTS,
  FIELD_SIZE,
  MAT_THICKNESS,
  START_POSES,
  WALL_HEIGHT,
  WALL_THICKNESS,
  type Team,
} from '../spec/field';
import { degrees } from '../spec/units';
import { Follow, mix, smoothstep } from './follow';
import { IDLE_SPOTS } from './idle';
import type { Covered, Edges } from './types';

export type Point = [x: number, y: number, z: number];

export interface CameraPose {
  position: Point;
  /** What the camera looks at, at its true distance. */
  target: Point;
  /** Vertical field of view in radians. */
  fov: number;
  up: Vec3;
  /** Moves the picture to the right and up, in halves of its width and height. */
  shift: readonly [right: number, up: number];
}

export interface Subject {
  readonly team: Team;
  readonly robot: Vec3;
  readonly heading: number;
  readonly tool: Vec3;
  /** Width divided by height of the picture. */
  readonly aspect: number;
  /** What the match display hides of it. */
  readonly covered: Edges;
}

export interface Rig {
  /** `dt` in seconds. The first picture is already at its goal. */
  update(subject: Subject, dt: number): CameraPose;
}

const UP: Vec3 = [0, 1, 0];
const CENTRED = [0, 0] as const;
const WALL = FIELD_SIZE / 2;
/** The camera stays this far above the rail wherever it is not inside the field. */
export const RAIL_CLEARANCE = 0.14;

/** Lifts a camera that hangs over or behind the wall, so that the rail never blocks the view. */
export function clearWalls(position: Point): Point {
  const beyond = Math.max(Math.abs(position[0]), Math.abs(position[2])) - (WALL - 0.12);
  if (beyond <= 0) return position;
  const lowest = WALL_HEIGHT + RAIL_CLEARANCE;
  const lift = 0.85 * Math.min(beyond, 0.6);
  return [position[0], Math.max(position[1] + lift, lowest), position[2]];
}

/**
 * A place so far from `target` that it looks down on it by the angle `pitch`. `from` is the
 * direction along the ground in which it lies, as a heading.
 */
function standAt(target: Vec3, from: number, pitch: number, distance: number): Point {
  const flat = distance * Math.cos(pitch);
  return [
    target[0] + Math.cos(from) * flat,
    target[1] + distance * Math.sin(pitch),
    target[2] - Math.sin(from) * flat,
  ];
}

/** The score at the top and the keys at the bottom, until the match display has measured itself. */
export const USUAL_EDGES: Edges = { top: 0.13, bottom: 0.13, left: 0, right: 0 };
/** Everything that matters keeps this share of the picture away from the display. */
const MARGIN = 0.02;

/**
 * Tilt and field of view for a picture that shows everything between two directions, given as
 * angles above the horizon, in the part that the display leaves free.
 */
function fitBetween(
  low: number,
  high: number,
  least: number,
  most: number,
  { top, bottom }: Edges,
): [number, number] {
  // As shares of half the picture, above and below its middle.
  const above = 1 - 2 * (top + MARGIN);
  const below = 1 - 2 * (bottom + MARGIN);
  const spanOf = (fov: number): number =>
    Math.atan(above * Math.tan(fov / 2)) + Math.atan(below * Math.tan(fov / 2));
  let [small, large] = [least, most];
  for (let i = 0; i < 12; i++) {
    const fov = (small + large) / 2;
    if (spanOf(fov) < high - low) small = fov;
    else large = fov;
  }
  const lowest = high - Math.atan(above * Math.tan(large / 2));
  const highest = low + Math.atan(below * Math.tan(large / 2));
  // The way ahead lies in front of the containers, not behind them: keep them in the upper half.
  // When there is no room for everything, the robot comes first.
  return [Math.min(mix(lowest, highest, 0.14), highest), large];
}

/** The lowest place for a camera that the player moves: above the mat, and above the rail near it. */
function lowestAt([x, , z]: Point): number {
  const inside = WALL - Math.max(Math.abs(x), Math.abs(z));
  return 0.03 + (WALL_HEIGHT + RAIL_CLEARANCE) * (1 - smoothstep(0.1, 0.4, inside));
}

/** How far a camera is below its lowest place. */
export const depthOf = (position: Point): number => Math.max(0, lowestAt(position) - position[1]);

/** `spare` lets it stay that much lower, for a camera that comes from down there. */
export const liftOver = (position: Point, spare = 0): Point => [
  position[0],
  position[1] + Math.max(0, depthOf(position) - spare),
  position[2],
];

/** 0 in a usual window, about 1 in half of a wide one, and up to 1.6 where it is even narrower. */
const slimness = (aspect: number): number => clamp((1.4 - aspect) / 0.5, 0, 1.6);

/** The side on which the cameras near a robot stand: towards the middle of the field, not the wall. */
const inwardsOf = (team: Team): 1 | -1 => (team === 'blue' ? 1 : -1);

/**
 * The driver's own eyes: outside the wall, behind the Starting Plot. They follow slowly, so that the
 * picture stays calm. A robot that races towards them would sink behind the keys. So they begin to
 * look down earlier: to where it will be when they get there.
 */
class DriverRig implements Rig {
  private readonly coming = new Follow(0.45);
  private before = NaN;
  private readonly yaw = new Follow(0.6);
  private readonly pitch = new Follow(EYES_LAG, NaN, EYES_FASTEST.pitch);
  private readonly fov = new Follow(EYES_LAG, NaN, EYES_FASTEST.fov);

  update({ team, robot, tool, aspect, covered }: Subject, dt: number): CameraPose {
    const eye = driverEye(team);
    const speed = dt > 0 && !Number.isNaN(this.before) ? (robot[2] - this.before) / dt : 0;
    this.before = robot[2];
    const coming = this.coming.update(clamp(speed, 0, FASTEST), dt);
    const nearest = Math.min(robot[2] + ROBOT_REACH + coming * LOOK_AHEAD, WALL);
    // Everything that should stay in the picture: the robot, its claw and the team's containers.
    const spots = CONTAINER_SPOTS.filter((spot) => spot.team === team);
    const first = spots[0]!.position;
    const last = spots[spots.length - 1]!.position;
    const margin = CONTAINER.topLength / 2;
    const points: Vec3[] = [
      [robot[0] - ROBOT_REACH, 0, robot[2] + ROBOT_REACH],
      [robot[0] + ROBOT_REACH, 0, robot[2] + ROBOT_REACH],
      [tool[0], tool[1] + 0.12, tool[2]],
      [first[0] - margin, 0.1, first[2]],
      [last[0] + margin, 0.1, last[2]],
    ];
    const wayTo = ([x, y, z]: Vec3) => ({
      yaw: Math.atan2(x - eye[0], eye[2] - z),
      far: Math.hypot(x - eye[0], z - eye[2]),
      up: y - eye[1],
    });
    const ways = points.map(wayTo);
    const soon = [-ROBOT_REACH, ROBOT_REACH].map((side) => wayTo([robot[0] + side, 0, nearest]));
    // The trees of both teams only need room below the score, not at the sides.
    const trees = CONTAINER_SPOTS.map(({ position: [x, , z] }) => wayTo([x, TREE_TOP, z]));
    // In half a window there is no room to give away at the sides.
    const slim = slimness(aspect);
    const edge = mix(degrees(6.5), degrees(1.5), Math.min(1, slim));
    const most = degrees(67 + 14 * slim);
    const inwards = Math.atan2(-eye[0], eye[2]);
    let [aim, tilt, view, wide] = [ways[0]!.yaw, degrees(-20), degrees(40), 0];
    const fit = (seen: typeof ways) => {
      const pitches = seen.map(({ yaw, far, up }) => Math.atan2(up, far * Math.cos(yaw - aim)));
      return fitBetween(Math.min(...pitches), Math.max(...pitches), wide, most, covered);
    };
    // How high something appears depends on how far it is to the side, and the other way round.
    for (let i = 0; i < 6; i++) {
      const across = ways.map(({ yaw, far, up }) => {
        const ahead = far * Math.cos(yaw - aim) * Math.cos(tilt) + up * Math.sin(tilt);
        return (far * Math.sin(yaw - aim)) / ahead;
      });
      const [left, right] = [Math.min(...across), Math.max(...across)];
      const half = Math.atan((right - left) / 2) + edge;
      const middle = aim + Math.atan((left + right) / 2);
      // Turned to the middle of the field as far as that keeps everything in the picture.
      const room = Math.max(0, Math.atan(Math.tan(view / 2) * aspect) - half);
      aim = middle + 0.7 * clamp(inwards - middle, -room, room);
      // Without room for both, the robot comes first and the containers go out of the picture.
      const missing = Math.max(0, half - Math.atan(Math.tan(most / 2) * aspect));
      aim += 1.2 * missing * Math.sign(ways[0]!.yaw - middle);
      wide = clamp(2 * Math.atan(Math.tan(half) / aspect), degrees(25), most);
      [tilt, view] = fit([...ways, ...trees]);
    }
    [tilt, view] = fit([...ways, ...soon, ...trees]);
    const fov = this.fov.update(view, dt);
    const yaw = this.yaw.update(aim, dt);
    const pitch = this.pitch.update(tilt, dt);
    const front: Vec3 = [
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    ];
    // The point of the line of sight that is nearest to the robot.
    const target = add(eye, scale(front, dot(front, sub(robot, eye))));
    return { position: eye, target: [...target], fov, up: UP, shift: CENTRED };
  }
}

export const EYE_HEIGHT = 1.5;
/** Height of a finished tree in its container. */
const TREE_TOP = 0.2;
/** From the middle of a robot to its edge on the driver's side. */
const ROBOT_REACH = 0.21;
/** So many seconds the eyes of the driver need to follow up and down. */
const EYES_LAG = 0.7;
/** So many seconds ahead they look. They begin slowly, so it is a little more than they need. */
const LOOK_AHEAD = 1;
/** And so fast they turn up and down, and look nearer or wider: faster than this is no calm picture. */
const EYES_FASTEST = { pitch: degrees(9), fov: degrees(27) } as const;
/** No robot drives faster, in m/s. A rescue moves it at once, and that is no speed. */
const FASTEST = 1.7;
export const driverEye = (team: Team): Point => [
  START_POSES[team].x,
  EYE_HEIGHT - MAT_THICKNESS,
  // One step back from the wall: from closer by, robot and containers do not fit into one picture.
  WALL + WALL_THICKNESS + 0.8,
];

/** Distance from a point to the middle of the nearest container, seen from above. */
const nearestContainer = (x: number, z: number): number =>
  Math.min(...CONTAINER_SPOTS.map(({ position }) => Math.hypot(position[0] - x, position[2] - z)));

/**
 * Puts what a camera looks at into the middle of what the match display leaves free. Where that is
 * less than usual, as in a small window, the camera sees more, so the robot still has room.
 */
class FreePart {
  private readonly edges = [new Follow(0.4), new Follow(0.4)] as const;

  fit(fov: number, covered: Edges, dt: number): Pick<CameraPose, 'fov' | 'shift'> {
    const top = this.edges[0].update(covered.top, dt);
    const bottom = this.edges[1].update(covered.bottom, dt);
    const usual = 1 - USUAL_EDGES.top - USUAL_EDGES.bottom;
    const wider = Math.max(1, usual / Math.max(0.3, 1 - top - bottom));
    // Moving the picture, not the camera: it still looks at the same thing from the same side.
    return { fov: 2 * Math.atan(Math.tan(fov / 2) * wider), shift: [0, bottom - top] };
  }
}

/**
 * Behind the robot. Close to a container it goes to the side and comes nearer: from there the arm
 * lies beside the container in the picture and not over it, and the distance between claw and
 * container can be judged.
 */
const BEHIND = {
  far: { distance: 1.25, pitch: degrees(34), side: 0, fov: degrees(48) },
  near: { distance: 0.95, pitch: degrees(40), side: degrees(60), fov: degrees(42) },
  /** How far the camera then looks away from the robot and towards the claw. */
  towards: 0.55,
  /** In half a window robot and container need more room, and more of the robot's side. */
  slim: { distance: 0.17, towards: -0.2 },
} as const;

class ChaseRig implements Rig {
  private readonly free = new FreePart();
  private readonly heading = new Follow(0.32);
  private readonly near = new Follow(0.55);
  private readonly target = [new Follow(0.16), new Follow(0.3), new Follow(0.16)] as const;

  update({ team, robot, heading, tool, aspect, covered }: Subject, dt: number): CameraPose {
    const near = this.near.update(
      1 - smoothstep(0.24, 0.6, nearestContainer(tool[0], tool[2])),
      dt,
    );
    const slim = slimness(aspect);
    const { far, near: close, slim: more } = BEHIND;
    const yaw = this.heading.turn(heading, dt);
    const ahead = 0.27;
    const towards = (BEHIND.towards + more.towards * slim) * near;
    const goal: Vec3 = [
      mix(robot[0] + Math.cos(heading) * ahead, tool[0], towards),
      mix(robot[1] + mix(0.07, 0.12, near), tool[1] + 0.05, towards),
      mix(robot[2] - Math.sin(heading) * ahead, tool[2], towards),
    ];
    const target = this.target.map((follow, i) => follow.update(goal[i]!, dt)) as Point;
    const distance = mix(far.distance, close.distance + more.distance * slim, near);
    const pitch = mix(far.pitch, close.pitch, near);
    const side = mix(far.side, close.side, near) * inwardsOf(team);
    const from = yaw + Math.PI + side;
    const [x, y, z] = standAt(target, from, pitch, distance);
    return {
      position: clearWalls([x, Math.max(y, WALL_HEIGHT + RAIL_CLEARANCE), z]),
      target,
      ...this.free.fit(mix(far.fov, close.fov, near), covered, dt),
      up: UP,
    };
  }
}

/** Distance from the hand to the middle of the nearest container of this team, seen from above. */
export const nearestOwn = (team: Team, [x, , z]: Vec3): number =>
  Math.min(
    ...CONTAINER_SPOTS.filter((spot) => spot.team === team).map(({ position }) =>
      Math.hypot(position[0] - x, position[2] - z),
    ),
  );

/**
 * At a container, for the small picture of the hand: from the same side as the camera behind, but
 * so near that hand and container fill the picture.
 */
export class ContainerRig implements Rig {
  private readonly heading = new Follow(0.32);
  private readonly target = [new Follow(0.16), new Follow(0.16)] as const;
  private readonly above = new Follow(0.4);

  update({ team, heading, tool }: Subject, dt: number): CameraPose {
    // While the hand is still high above the container, a little of both.
    const above = this.above.update(Math.max(0, tool[1] - CONTAINER.height), dt);
    const target: Point = [
      this.target[0].update(tool[0], dt),
      CONTAINER.height + 0.4 * above,
      this.target[1].update(tool[2], dt),
    ];
    // From here the fingers, the cage and the rim of the container hide least of all.
    const [distance, pitch, side] = [0.85 + 0.6 * above, degrees(38), degrees(60)];
    const from = this.heading.turn(heading, dt) + Math.PI + side * inwardsOf(team);
    return {
      position: clearWalls(standAt(target, from, pitch, distance)),
      target,
      fov: degrees(27),
      up: UP,
      shift: CENTRED,
    };
  }
}

/** The camera from above stays under the beams of the hall, and sees the whole field from there. */
const ABOVE = { highest: 7.4, fov: degrees(38), gap: 0.012 } as const;
/** The outer edge of the rail, which is nearer to that camera than the mat. */
const RAIL = { out: WALL + WALL_THICKNESS, height: WALL_HEIGHT + 0.01 } as const;

/**
 * Straight down on the whole field, containers at the top. It is as large as the match display
 * leaves room for, and as near to the middle of the picture as that allows.
 */
class TopRig implements Rig {
  private readonly edges = [0, 1, 2, 3].map(() => new Follow(0.2));

  update({ aspect, covered }: Subject, dt: number): CameraPose {
    const goals = [covered.top, covered.bottom, covered.left, covered.right];
    const [top, bottom, left, right] = this.edges.map((edge, i) => edge.update(goals[i]!, dt)) as [
      number,
      number,
      number,
      number,
    ];
    // Everything in halves of the height of the picture.
    const half = Math.max(
      0.1,
      Math.min(1 - top - bottom, aspect * (1 - left - right)) - 2 * ABOVE.gap,
    );
    // The middle of the field, as far to the side as the display makes it go.
    const x = clamp(
      0,
      aspect * (2 * left - 1) + half + 2 * ABOVE.gap,
      aspect * (1 - 2 * right) - half - 2 * ABOVE.gap,
    );
    const tangent = Math.max(
      Math.tan(ABOVE.fov / 2),
      RAIL.out / half / (ABOVE.highest - RAIL.height),
    );
    return {
      position: [0, RAIL.height + RAIL.out / half / tangent, 0],
      target: [0, 0, 0],
      fov: 2 * Math.atan(tangent),
      up: [0, 0, -1],
      // Moving the picture, not the camera, keeps the view on all containers the same.
      shift: [x / aspect, bottom - top],
    };
  }
}

/** Over the robot's shoulder at the claw, from the side, so that both directions can be judged. */
class ClawRig implements Rig {
  private readonly free = new FreePart();
  private readonly heading = new Follow(0.22);
  private readonly near = new Follow(0.5);
  private readonly target = [new Follow(0.1), new Follow(0.18), new Follow(0.1)] as const;

  update({ team, heading, tool, covered }: Subject, dt: number): CameraPose {
    const yaw = this.heading.turn(heading, dt);
    const goal: Vec3 = [tool[0], tool[1] + 0.012, tool[2]];
    const target = this.target.map((follow, i) => follow.update(goal[i]!, dt)) as Point;
    // Over a container the camera looks down more steeply, or the rim would hide the piece.
    const near = this.near.update(
      1 - smoothstep(0.12, 0.3, nearestContainer(tool[0], tool[2])),
      dt,
    );
    const distance = 0.5;
    const pitch = mix(degrees(40), degrees(55), near);
    const from = yaw + Math.PI + mix(degrees(52), degrees(46), near) * inwardsOf(team);
    return {
      position: clearWalls(standAt(target, from, pitch, distance)),
      target,
      ...this.free.fit(degrees(36), covered, dt),
      up: UP,
    };
  }
}

const IDLE_PERIOD = 80;
const IDLE_FOV = degrees(32);
/** Looking down on the robot behind the menu. */
const IDLE_PITCH = degrees(15);
/** A drum around everything that the largest robot reaches while it turns and lifts. */
export const DRUM = { radius: 0.385, height: 0.475 } as const;
/** No robot fills the edges of the drum, so the picture may cut them off a little. */
const DRUM_FILLS = 1.13;

/** What the menu usually covers: a panel at the left and a name plate with arrows below the robot. */
export const MENU: Covered = { left: 0.46, bottom: 0.14 };
/** In a narrow window, up to this many pixels, the panel is nearly as wide and has no plate. */
export const NARROW_MENU: Covered & { readonly width: number } = {
  width: 860,
  left: 0.79,
  bottom: 0,
};

/** From how far away a drum fills what a page leaves free, for a camera that looks down on it. */
export function distanceTo(
  drum: { readonly radius: number; readonly height: number },
  view: { readonly fov: number; readonly pitch: number; readonly aspect: number },
  { left, bottom }: Covered,
): number {
  const { radius, height } = drum;
  // At a distance of one metre the picture is this large.
  const tall = 2 * Math.tan(view.fov / 2);
  const wide = tall * view.aspect;
  const [cos, sin] = [Math.cos(view.pitch), Math.sin(view.pitch)];
  const across = (2 * radius) / (wide * (1 - left));
  const upright = (height * cos + 2 * radius * sin) / (tall * (1 - bottom));
  return Math.max(across, upright) / DRUM_FILLS + radius * cos;
}

/** Puts the robot behind the menu into the middle of what the menu leaves free, and sways a little. */
export function idlePose(
  seconds: number,
  aspect: number,
  { left, bottom }: Covered,
  team: Team = 'blue',
): CameraPose {
  const phase = (seconds / IDLE_PERIOD) * 2 * Math.PI;
  const angle = degrees(-4) + degrees(6) * Math.sin(phase);
  const view = { fov: IDLE_FOV, pitch: IDLE_PITCH, aspect };
  const distance = distanceTo(DRUM, view, { left, bottom });
  const [cos, sin] = [Math.cos(IDLE_PITCH), Math.sin(IDLE_PITCH)];
  const { x, z } = IDLE_SPOTS[team];
  const target: Point = [x, DRUM.height / 2, z];
  return {
    position: [
      target[0] + Math.sin(angle) * cos * distance,
      target[1] + sin * distance,
      target[2] + Math.cos(angle) * cos * distance,
    ],
    target,
    fov: IDLE_FOV,
    up: UP,
    shift: [left, bottom],
  };
}

export const createRig = (mode: CameraMode): Rig => {
  switch (mode) {
    case 'driver':
      return new DriverRig();
    case 'chase':
      return new ChaseRig();
    case 'top':
      return new TopRig();
    case 'claw':
      return new ClawRig();
  }
};
