import { describe, expect, test } from 'vitest';
import { getRobot } from '../robots';
import { scene } from '../rules/testing/scene';
import { rotate, scale } from '../shared/math';
import type { RobotCommand, RobotState } from '../sim/types';
import { DRIVE_MOTOR, WHEEL } from '../spec/kit';
import { ArmDriver, KEYS } from './index';
import type { Action, AssistLevel } from './types';

const DT = 1 / 120;
const TOP_SPEED = DRIVE_MOTOR.freeSpeed * WHEEL.radius;
/** Each side rolls around the middle of the robot. */
const TOP_TURN = TOP_SPEED / Math.abs(getRobot('class-bot-plus').wheels[0]!.at[2]);
const facing = (heading: number): RobotState =>
  scene().robot('blue', 60, 100, { heading }).state().robots[0]!;

/** A driver at the keyboard: hold keys for a while, tap others, and look at the last command. */
function keyboard(level: AssistLevel, heading = 45) {
  const driver = new ArmDriver(getRobot('class-bot-plus'), level);
  /** On the flat mat the robot drives and turns as fast as its program tells it. */
  let [speed, yawRate] = [0, 0];
  const send = (held: readonly Action[], pressed: readonly Action[] = []): RobotCommand => {
    const input = { held: new Set(held), pressed: new Set(pressed) };
    const robot = facing(heading);
    const velocity = scale(rotate(robot.rotation, [1, 0, 0]), speed);
    const command = driver.update(input, { ...robot, velocity, yawRate }, DT);
    speed = command.forward * TOP_SPEED;
    yawRate = command.turn * TOP_TURN;
    return command;
  };
  return {
    send,
    hold(seconds: number, ...held: Action[]): RobotCommand {
      let command = send(held);
      for (let i = 1; i < Math.round(seconds / DT); i++) command = send(held);
      return command;
    },
  };
}

test('every key of the layout does what the plan says', () => {
  expect(KEYS).toMatchObject({
    KeyW: 'forward',
    ArrowUp: 'forward',
    KeyS: 'back',
    ArrowDown: 'back',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
    ShiftLeft: 'slow',
    ShiftRight: 'slow',
    Space: 'grip',
    Digit1: 'pose:pickup-block',
    Digit2: 'pose:pickup-cone',
    Digit3: 'pose:carry',
    Digit4: 'pose:place-1',
    Digit5: 'pose:place-2',
    Digit6: 'pose:place-cone',
    KeyE: 'arm-up',
    KeyQ: 'arm-down',
    KeyR: 'tool-up',
    KeyF: 'tool-down',
  });
  // Camera, rescue and pause belong to the page.
  for (const code of ['KeyC', 'KeyT', 'Escape']) expect(KEYS[code]).toBeUndefined();
});

describe('driving', () => {
  test('full speed is reached softly, in about a quarter of a second', () => {
    const player = keyboard('medium');
    expect(player.hold(0.125, 'forward').forward).toBeCloseTo(0.5, 1);
    expect(player.hold(0.125, 'forward').forward).toBeCloseTo(1, 5);
    expect(player.hold(0.125).forward).toBeCloseTo(0.5, 1);
    expect(player.hold(0.2).forward).toBe(0);
  });

  test('left turns left, back drives back, opposite keys cancel out', () => {
    expect(keyboard('medium').hold(1, 'left')).toMatchObject({ forward: 0, turn: 0.5 });
    expect(keyboard('medium').hold(1, 'back', 'right')).toMatchObject({ forward: -1, turn: -0.5 });
    expect(keyboard('medium').hold(1, 'forward', 'back')).toMatchObject({ forward: 0 });
  });

  test('slow drives at a fifth of the speed and turns gently', () => {
    const command = keyboard('medium').hold(1, 'forward', 'left', 'slow');
    expect(command.forward).toBeCloseTo(0.2, 5);
    expect(command.turn).toBeCloseTo(0.15, 5);
  });
});

describe('steering help', () => {
  test('easy turns gently to the nearest quarter turn while driving', () => {
    const toTheLeft = keyboard('easy', 85).hold(1, 'forward').turn;
    expect(toTheLeft).toBeGreaterThan(0);
    expect(toTheLeft).toBeLessThanOrEqual(0.5);
    expect(keyboard('easy', 5).hold(1, 'back').turn).toBeLessThan(0);
    expect(keyboard('easy', -177).hold(1, 'forward').turn).toBeLessThan(0);
    expect(keyboard('easy', 178).hold(1, 'forward').turn).toBeGreaterThan(0);
  });

  test('it lets go beyond 8 degrees and when the robot is straight', () => {
    expect(keyboard('easy', 81).hold(1, 'forward').turn).toBe(0);
    expect(keyboard('easy', 90).hold(1, 'forward').turn).toBeCloseTo(0, 6);
  });

  test('the player always wins', () => {
    expect(keyboard('easy', 85).hold(1, 'forward', 'right').turn).toBe(-0.5);
    expect(keyboard('easy', 85).hold(1, 'forward', 'right', 'left').turn).toBe(0);
  });

  test('a standing robot keeps the direction the player aimed at', () => {
    expect(keyboard('easy', 85).hold(1).turn).toBe(0);
  });

  test('the other levels do not help', () => {
    expect(keyboard('medium', 85).hold(1, 'forward').turn).toBe(0);
    expect(keyboard('hard', 85).hold(1, 'forward').turn).toBe(0);
  });
});

describe('arm and claw', () => {
  test('a ready position is asked for once', () => {
    const player = keyboard('easy');
    expect(player.send([], ['pose:place-2']).pose).toBe('place-2');
    expect(player.send([]).pose).toBeNull();
    expect(keyboard('medium').send([], ['pose:carry']).pose).toBe('carry');
  });

  test('on hard there are no ready positions, the joints move by hand', () => {
    const player = keyboard('hard');
    expect(player.send(['pose:carry'], ['pose:carry']).pose).toBeNull();
    expect(player.hold(1, 'arm-up', 'tool-down').jog).toEqual({ arm: 1, wrist: -1 });
    expect(player.hold(1, 'arm-down', 'slow').jog.arm).toBeCloseTo(-0.35, 5);
    expect(player.hold(1).jog).toEqual({});
  });

  test('on easy and medium the arm height can be corrected slowly, the wrist stays level', () => {
    for (const level of ['easy', 'medium'] as const) {
      const { jog } = keyboard(level).hold(1, 'arm-up', 'tool-up');
      expect(jog.arm).toBeCloseTo(0.35, 5);
      expect(jog.wrist).toBeUndefined();
    }
  });

  test('one press closes the claw, the next one opens it', () => {
    const player = keyboard('hard');
    expect(player.send([]).grip).toBe(false);
    expect(player.send(['grip'], ['grip']).grip).toBe(true);
    expect(player.hold(1, 'grip').grip).toBe(true);
    expect(player.send([], ['grip']).grip).toBe(false);
  });
});
