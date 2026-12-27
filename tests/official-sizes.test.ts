/**
 * The numbers in src/spec and the tables of the documents say the same. Whoever changes one of the
 * two alone sees it here. built-sizes.test.ts then measures the world that is built from them.
 */
import { describe, expect, test } from 'vitest';
import {
  BUMPER,
  CONTAINER,
  CONTAINER_SPOTS,
  CONTAINERS_PER_TEAM,
  FIELD_SIZE,
  FIELD_SIZE_IN,
  insideHalf,
  MAT_THICKNESS,
  MAT_TILE,
  PLAN,
  TAPE_WIDTH,
  WALL_HEIGHT,
  WALL_THICKNESS,
  type PlanRect,
} from '../src/spec/field';
import * as kit from '../src/spec/kit';
import { FOAM, FOAM_RESTITUTION, frictionBetween, type Material } from '../src/spec/materials';
import { BLOCK, BLOCK_COUNT, CONE, CONE_COUNT } from '../src/spec/pieces';
import { MATCH_SECONDS, TREES_PER_CONTAINER } from '../src/spec/rules';
import { degrees, INCH, inches } from '../src/spec/units';
import { isAbout, numbersIn, read, rowsOf, type Printed } from './tables';

const MATERIALS = read('competition/materials.md');
const FIELD = read('competition/field.md');
const RULES = read('competition/rules.md');
const KIT = read('robots/rev-kit.md');

/**
 * Each cell prints these sizes, for example one in inches and one in millimetres. All of them are
 * right to the last digit, and a number that somebody typed into src/spec stands there exactly.
 */
function expectPrinted(sizes: readonly number[], cells: readonly string[], isTyped = true): void {
  const [first = [], second = first] = cells
    .map((cell) => numbersIn(cell))
    .filter(({ length }) => length);
  const said = `The document says ${cells.filter(Boolean).join(', or ')}. In src/spec it is`;
  expect([first.length, second.length], said).toEqual([sizes.length, sizes.length]);
  sizes.forEach((size, i) => {
    const [one, other] = [first[i]!, second[i]!];
    // Ounces may be printed finer than the grams that are rounded from them.
    expect(isAbout(one.value, size, Math.max(one.room, other.room)), `${said} ${size}`).toBe(true);
    expect(isAbout(other.value, size, other.room), `${said} ${size}`).toBe(true);
    const isThere = isAbout(one.value, size, 0) || isAbout(other.value, size, 0);
    if (isTyped) expect(isThere, `${said} ${size}`).toBe(true);
  });
}

type Sizes = Record<string, readonly number[]>;

/** The official text. Where a real product differs, the simulator uses the product: field.md. */
const OFFICIAL = { containerDepth: inches(4.75), bumperWidth: inches(10), bumperHeight: inches(2) };

/** Typed into src/spec. */
const TYPED: Record<string, Sizes> = {
  'Game pieces': {
    'Round block, Diameter x height': [2 * BLOCK.radius, BLOCK.height],
    'Round block, Mass': [BLOCK.mass],
    'Cone, Base diameter x height': [2 * CONE.radius, CONE.height],
    'Cone, Mass': [CONE.mass],
    'Cone, Tip': [CONE.tipRadius],
  },
  Containers: {
    'Outside at the top': [CONTAINER.topLength, CONTAINER.topWidth, OFFICIAL.containerDepth],
    'Inside bottom': [CONTAINER.bottomLength, CONTAINER.bottomWidth],
    'Outside height in the listing': [CONTAINER.height],
    'Wall thickness': [CONTAINER.wall],
    'Thickness of the bottom': [CONTAINER.floor],
    'Radius of the corners': [CONTAINER.cornerRadius],
    Rim: [CONTAINER.rim],
  },
  'Rocky Terrain': {
    'Official size': [OFFICIAL.bumperWidth, OFFICIAL.bumperHeight],
    'Flat top': [BUMPER.flatTop],
    'Toe: a near-vertical lip at the foot of each slope': [BUMPER.toeHeight],
  },
  Field: {
    Inside: [FIELD_SIZE, FIELD_SIZE],
    Outside: [FIELD_SIZE + 2 * WALL_THICKNESS, FIELD_SIZE + 2 * WALL_THICKNESS],
    'Wall height from the floor': [WALL_HEIGHT + MAT_THICKNESS],
    'Tile, official plan': [MAT_THICKNESS],
    'Visible seam spacing': [MAT_TILE],
  },
};

const coneVolume =
  (Math.PI / 3) *
  CONE.height *
  (CONE.radius ** 2 + CONE.radius * CONE.tipRadius + CONE.tipRadius ** 2);
const leansOut = insideHalf(CONTAINER.height).x - insideHalf(0).x;

/** Follows from the typed ones. */
const COMPUTED: Record<string, Sizes> = {
  'Game pieces': {
    'Round block, Density': [BLOCK.mass / (Math.PI * BLOCK.radius ** 2 * BLOCK.height)],
    'Cone, Density': [CONE.mass / coneVolume],
    'Cone, Centre of mass above the base': [CONE.centerOfMass],
  },
  Containers: { 'Wall slope': [Math.atan(leansOut / CONTAINER.height)] },
  'Rocky Terrain': {
    'Slope above the toe': [
      Math.atan((2 * (BUMPER.height - BUMPER.toeHeight)) / (BUMPER.width - BUMPER.flatTop)),
    ],
    'Segments across the field': [Math.ceil(FIELD_SIZE / BUMPER.segment)],
  },
};

const rows = Object.keys(TYPED).flatMap((heading) =>
  rowsOf(MATERIALS, heading).map(([name, ...cells]) => {
    const [property, inch, metric] = heading === 'Game pieces' ? cells : ['', ...cells];
    return {
      heading,
      name: property ? `${name}, ${property}` : name!,
      inch: inch!,
      metric: metric!,
    };
  }),
);

describe('materials.md', () => {
  test.each(rows)('$heading: $name', ({ heading, name, inch, metric }) => {
    const [typed, computed] = [TYPED[heading]![name], COMPUTED[heading]?.[name]];
    if (typed) expectPrinted(typed, [inch, metric]);
    if (computed) expectPrinted(computed, [inch, metric], false);
    // The columns say the same, also about things that the simulator does not use.
    const [ones, others] = [numbersIn(inch), numbersIn(metric)];
    others.slice(0, ones.length).forEach((other, i) => {
      if (name.startsWith('Tile, option B')) return; // Sold as thicker than it is.
      expect(isAbout(ones[i]!.value, other.value, ones[i]!.room + other.room), metric).toBe(true);
    });
  });

  test('has a row for every size', () => {
    const named = rows.map(({ heading, name }) => `${heading}: ${name}`);
    for (const list of [TYPED, COMPUTED]) {
      for (const [heading, sizes] of Object.entries(list)) {
        for (const name of Object.keys(sizes)) expect(named).toContain(`${heading}: ${name}`);
      }
    }
  });

  test('the bumper is one real segment after the other', () => {
    const { metric } = rows.find(({ name }) => name === 'Real segment')!;
    expectPrinted([BUMPER.segment, BUMPER.width, BUMPER.height], [metric.split(',')[0]!]);
  });

  test('the tape', () => {
    const { inch, metric } = rows.find(({ name }) => name === 'Tape')!;
    expectPrinted([TAPE_WIDTH, inches(0.014)], [inch, metric]);
  });

  test('a finished tree, and the pressure that crushes foam', () => {
    const tree = 2 * BLOCK.height + CONE.height;
    const above = CONTAINER.floor + tree - CONTAINER.height;
    const [inInches, inMillimetres] = [
      (size: number, digits: number) => (size / INCH).toFixed(digits),
      (size: number) => (1000 * size).toFixed(0),
    ];
    expect(MATERIALS).toContain(
      `A finished tree is ${inInches(tree, 2)} in (${inMillimetres(tree)} mm) tall and stands ` +
        `${inInches(above, 1)} in (${inMillimetres(above)} mm) above the container rim.`,
    );
    const offCentre = (1000 * (BLOCK.radius - CONE.radius)).toFixed(1);
    expect(MATERIALS).toContain(`it can sit ${offCentre} mm off centre`);
    const [block, cone] = [FOAM.block.strength / 1000, FOAM.cone.strength / 1000];
    expect(MATERIALS).toContain(`takes about ${block} kPa, a cone ${cone} kPa`);
  });

  test('friction and bounce', () => {
    const NAMES: Record<string, readonly [Material, Material]> = {
      'Foam on foam': ['foam', 'foam'],
      'Foam on container plastic': ['foam', 'plastic'],
      'Foam on the yellow PVC lid': ['foam', 'lid'],
      'Foam on floor tile': ['foam', 'mat'],
      'Foam on rubber': ['foam', 'rubber'],
      'Foam on aluminium': ['foam', 'aluminium'],
      'Foam on a rubber wheel': ['foam', 'wheel'],
      'Foam on the pads of a claw': ['foam', 'pad'],
      'Foam on a chain or axle': ['foam', 'chain'],
      'Rubber wheel on floor tile': ['wheel', 'mat'],
      'Rubber wheel on rubber ramp': ['wheel', 'rubber'],
      'Rubber wheel on the PVC lid': ['wheel', 'lid'],
    };
    const printed = new Map(
      rowsOf(MATERIALS, 'Friction and bounce').map(([name, cell]) => [name!, cell!.split(' / ')]),
    );
    const said = (name: string) => (printed.get(name) ?? []).map(Number);
    const all: Material[] = [...new Set(Object.values(NAMES).flat())];
    for (const [i, one] of all.entries()) {
      for (const other of all.slice(i)) {
        const isPair = ([a, b]: readonly [Material, Material]): boolean =>
          (a === one && b === other) || (a === other && b === one);
        const name = Object.keys(NAMES).find((key) => isPair(NAMES[key]!)) ?? 'Everything else';
        const { static: atRest, sliding } = frictionBetween(one, other);
        expect(said(name), `${name}, for ${one} on ${other}`).toEqual([atRest, sliding]);
      }
    }
    expect(said('Bounce (restitution) of foam')).toEqual([FOAM_RESTITUTION]);
  });
});

const { bluePlanting, blueTape, redTape, redPlanting, bumper, nursery, bluePlot, redPlot } = PLAN;
/** Without the noise behind the last digit of a computer. */
const inInches = (size: number): number => Number((size / INCH).toFixed(6));
const TAPE_IN = inInches(TAPE_WIDTH);
const wide = ({ x0, x1 }: PlanRect): number => x1 - x0;
const deep = ({ y0, y1 }: PlanRect): number => y1 - y0;
const LANES = [nursery.x0 - bluePlot.x1, redPlot.x0 - nursery.x1] as const;

describe('field.md', () => {
  const FIELD_IN: PlanRect = { x0: 0, x1: FIELD_SIZE_IN, y0: 0, y1: FIELD_SIZE_IN };
  const insideTape = wide(bluePlot) - TAPE_IN;
  /** The place, and the sizes in inches that the last two columns name. */
  const PLACES: Record<string, readonly [PlanRect, ...sizes: number[]]> = {
    'Playing area': [FIELD_IN, FIELD_SIZE_IN],
    'Blue planting area': [bluePlanting, wide(bluePlanting), deep(bluePlanting)],
    'Blue border tape': [blueTape, TAPE_IN],
    'Red border tape': [redTape, TAPE_IN],
    'Red planting area': [redPlanting, wide(redPlanting), deep(redPlanting)],
    'Rocky Terrain (bumper), official size': [
      bumper,
      deep(bumper),
      inInches(OFFICIAL.bumperHeight),
    ],
    'Shared Nursery, tape included': [nursery, wide(nursery)],
    'Side lane, each side': [{ ...nursery, x0: LANES[0], x1: LANES[1] }, LANES[0]],
    'Blue Starting Plot, tape included': [bluePlot, wide(bluePlot), insideTape],
    'Red Starting Plot, tape included': [redPlot, wide(redPlot), insideTape],
  };
  const lines = rowsOf(FIELD, 'Field geometry');
  /** The numbers of a cell. In "60 x 60" there is only one. */
  const different = (cell: string): Printed[] => {
    const all = numbersIn(cell);
    return all.filter((one, i) => all.findIndex(({ value }) => value === one.value) === i);
  };
  const valuesOf = (cell: string): number[] => different(cell).map(({ value }) => value);

  test.each(lines)('%s', (name, x, y, plan, inMetres) => {
    const [{ x0, x1, y0, y1 }, ...sizes] = PLACES[name!]!;
    expect(valuesOf(x!)).toEqual([...new Set([x0, x1])]);
    expect(valuesOf(y!)).toEqual([y0, y1]);
    expect(valuesOf(plan!)).toEqual(sizes);
    const metres = different(inMetres!);
    expect(metres).toHaveLength(sizes.length);
    metres.forEach(({ value, room }, i) => {
      expect(isAbout(value, inches(sizes[i]!), room), `${inMetres} for ${plan}`).toBe(true);
    });
  });

  test('has a row for every place', () => {
    expect(lines.map(([name]) => name).sort()).toEqual(Object.keys(PLACES).sort());
  });

  test('both sums', () => {
    const front = [wide(bluePlot), LANES[0], wide(nursery), LANES[1], wide(redPlot)];
    const back = [wide(bluePlanting), wide(blueTape), wide(redTape), wide(redPlanting)];
    expect(FIELD).toContain(`Check across the front: ${front.join(' + ')} = ${FIELD_SIZE_IN}.`);
    expect(FIELD).toContain(`Check across the back: ${back.join(' + ')} = ${FIELD_SIZE_IN}.`);
  });

  test('the containers and the room between them', () => {
    const [long, short] = [CONTAINER.bottomLength / INCH, CONTAINER.bottomWidth / INCH];
    const top = `${CONTAINER.topLength / INCH} x ${(CONTAINER.topWidth / INCH).toFixed(1)}`;
    expect(FIELD).toContain(`against the back wall, ${top} in at the rim, 4.75 in deep`);
    expect(FIELD).toContain(`at the inside bottom (${long} x ${short.toFixed(1)} in)`);
    const step = CONTAINER_SPOTS[1]!.position[0] - CONTAINER_SPOTS[0]!.position[0];
    const [floor, rim] = [CONTAINER.bottomLength, CONTAINER.topLength].map((size) =>
      ((step - size) / INCH).toFixed(1),
    );
    expect(FIELD).toContain(
      `(${wide(bluePlanting)} - ${CONTAINERS_PER_TEAM} x ${long}) / ${CONTAINERS_PER_TEAM + 1} = ` +
        `${floor} in at the floor and ${rim} in at the rim`,
    );
  });

  test('the sizes that come from the real products', () => {
    const USED: Record<string, readonly [official: number, used: number]> = {
      'Container depth': [OFFICIAL.containerDepth, CONTAINER.height],
      'Bumper width': [OFFICIAL.bumperWidth, BUMPER.width],
      'Bumper height': [OFFICIAL.bumperHeight, BUMPER.height],
    };
    const products = rowsOf(FIELD, 'Two sizes taken from the real products');
    expect(products.map(([name]) => name)).toEqual(Object.keys(USED));
    for (const [name, official, used] of products) {
      expectPrinted([USED[name!]![0]], official!.split('('));
      expectPrinted([USED[name!]![1]], used!.split('('));
    }
  });
});

test('rules.md: the match and the largest robot at the start', () => {
  const facts = new Map(
    [...rowsOf(RULES, 'Match facts'), ...rowsOf(RULES, 'Robot limits')].map(([id, , value]) => [
      id!,
      numbersIn(value!).map(({ value }) => value),
    ]),
  );
  expect(facts.get('M-TIME')).toEqual([MATCH_SECONDS]);
  expect(facts.get('M-BLOCKS')).toEqual([BLOCK_COUNT]);
  expect(facts.get('M-CONES')).toEqual([CONE_COUNT]);
  expect(facts.get('M-CONTAINERS')).toEqual([CONTAINERS_PER_TEAM]);
  const treesPerTeam = TREES_PER_CONTAINER * CONTAINERS_PER_TEAM;
  expect(facts.get('M-TREES')).toEqual([TREES_PER_CONTAINER, treesPerTeam]);
  expect(facts.get('B-SIZE')).toEqual([kit.START_CUBE, kit.START_CUBE, kit.START_CUBE]);
});

describe('rev-kit.md', () => {
  const valuesOf = (heading: string, name: string): string[] =>
    rowsOf(KIT, heading).find(([first]) => first!.startsWith(name))!;

  test('motors and servos', () => {
    const drive = valuesOf('Motors and servos', 'HD Hex with "20:1"');
    const core = valuesOf('Motors and servos', 'Core Hex motor');
    const [bare] = numbersIn(valuesOf('Motors and servos', 'HD Hex motor')[2]!);
    const ratioOf = (name: string): number => numbersIn(name).at(-1)!.value;
    const lift = valuesOf('Motors and servos', 'HD Hex with "60:1"');
    const gears = kit.ARM_GEARS.large / kit.ARM_GEARS.small;
    expect(kit.DRIVE_MOTOR.freeSpeed * ratioOf(drive[0]!)).toBeCloseTo(bare!.value, 6);
    expect(kit.LIFT_MOTOR.freeSpeed * ratioOf(lift[0]!) * gears).toBeCloseTo(bare!.value, 6);
    expectPrinted([kit.DRIVE_MOTOR.freeSpeed], [drive[2]!], false);
    expectPrinted([kit.DRIVE_MOTOR.stallCurrent], [drive[4]!]);
    expectPrinted([kit.ROLLER_MOTOR.freeSpeed], [core[2]!]);
    expectPrinted([kit.ARM_MOTOR.stallCurrent], [core[4]!]);
    expect(KIT).toContain(
      `the simulator uses ${kit.SERVO.stallTorque} N.m and ${degrees(60) / kit.SERVO.speed} s per 60 deg`,
    );
    const TURN = 'What drives the arms, lifts and rollers';
    for (const [name, motor] of [
      ['Arm of Class Bot Plus', kit.ARM_MOTOR],
      ['Lift of Tree Lifter', kit.LIFT_MOTOR],
    ] as const) {
      const [, , speed, torque] = valuesOf(TURN, name);
      expectPrinted([motor.freeSpeed], [speed!], false);
      expectPrinted([motor.stallTorque], [torque!], false);
    }
    const torqueOf = (row: string[]): number => numbersIn(row[3]!)[0]!.value;
    const bareTorque = torqueOf(valuesOf('Motors and servos', 'HD Hex motor'));
    const lost = (motor: kit.MotorSpec, torque: number, ratio: number): string =>
      `${(100 * (1 - motor.stallTorque / (torque * ratio))).toFixed(1).replace('.0', '')} %`;
    const wheels = lost(kit.DRIVE_MOTOR, bareTorque, ratioOf(drive[0]!));
    const arm = lost(kit.ARM_MOTOR, torqueOf(core), gears);
    const bars = lost(kit.LIFT_MOTOR, bareTorque, ratioOf(lift[0]!) * gears);
    expect(KIT).toContain(
      `${arm} behind the motor of the arm, ${wheels} behind the motors of the wheels and ` +
        `${bars} behind the motor of the lift`,
    );
  });

  test('wheels and bars', () => {
    for (const [name, { width, mass }] of [
      ['Grip', kit.WHEEL.grip],
      ['Omni', kit.WHEEL.omni],
    ] as const) {
      const [, , ...sizes] = valuesOf('Wheels', name);
      expectPrinted([2 * kit.WHEEL.radius, width, mass], [sizes.join(' ')]);
    }
    expect(read('robots/robots.md')).toContain(
      `| Rollers | ${inInches(2 * kit.ROLLER_RADIUS)} inch soft grip wheels`,
    );
    const [, bar] = valuesOf('Shapes of the parts', '[Extrusion]');
    expectPrinted([kit.EXTRUSION, kit.EXTRUSION], [bar!.split(',')[0]!]);
  });
});
