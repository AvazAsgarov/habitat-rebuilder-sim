# Phase 2, "Choose your robot": implementation plan

Finished with v0.2 on 2026-12-24. History: the documents under [docs/design](../design) say how it is today.

**Goal:** a student swipes through three robots, drives each one, and sees measured numbers that show what each design is good and bad at.

**Architecture:** the new robots are data, like the first one. They share the chassis, and the two new ones share one lift, so a comparison shows the difference between the "hands" and nothing else. An autopilot that presses the same keys as a student plays every robot; `npm run measure` writes its results into a file that the menu and the documents read.

**Read first:** [design](../design/simulator-design.md), [the robots](../robots/robots.md), [REV kit](../robots/rev-kit.md), [physics notes](../design/physics-notes.md).

## Decisions

| Question | Decision | Why |
|---|---|---|
| Which lift? | One parallel four-bar for both new robots, level at the height where pieces are stacked | A lift on an arc moves the hand forward and back. Around the level position that is under 2 mm |
| What does Roller Tube look like? | An upright tube that comes down over a piece. Two soft rollers at its mouth pull the piece in. No roller in front, no gate | A front roller does not fit into a container next to a tree. Rollers that close under the lowest piece already are the gate |
| In which order does it collect? | Cone, block, block: what goes in first ends up on top | It follows from loading from below |
| What do the number keys do? | The same six positions for every robot, each robot says in its own words what they are for | A student who changes the robot does not learn a new keyboard |
| Who measures? | The same autopilot for all robots, once without mistakes and once as a learner who aims badly and reacts late | A perfect driver hides what matters most to beginners: how exact they must be |
| May a robot be tuned? | Only so that it works as its builders would want. Never to make a prediction come true | The comparison feeds a real decision |

## Tasks

1. **Data model** (`src/robots`): shared chassis and lift; joints that follow another joint; a bar that needs no motor; rollers that turn in a pose; key texts per robot.
2. **Tree Lifter** and 3. **Roller Tube** (`src/robots`, `src/sim`).
4. **Looks** (`src/render/robots`): one file each, from the kit's parts.
5. **Autopilot and measuring** (`src/control/autopilot`, `tools/measure.ts`).
6. **The robot screen** (`src/ui`, `src/render`): the chosen robot turns in the light, swipe with arrows, mouse or touch, numbers of all three side by side.
7. **Documents, site, release v0.2.0.**

## Tests

For every robot:

- [x] Starts inside the 0.508 m cube, keeps the kit's motor and servo limits.
- [x] Crosses the bumper both ways, at full and half speed, empty and with its full load. The frame never touches. Nothing falls out, with one exception: above calm speed Tree Lifter [can lose its cone](../robots/robots.md#over-the-bumper-with-a-load).
- [x] Holds a block and a cone, or its whole load, through three turns on the spot.
- [x] Every ready position ends within 4 mm of the height it is made for.
- [x] Builds a whole tree in a container by commands alone.
- [x] Stands still after 0:00 and keeps what it holds.
- [x] The drawing covers the colliders; the key help names only keys that do something.

For the new parts:

- [x] The lift keeps the hand level within 1 degree while it moves.
- [x] Rollers turn only while the tube is down and closed, and stop when it goes up.
- [x] Roller Tube takes a cone, a block and a block, and sets down a standing tree.
- [x] A fourth piece in the tube is counted by the referee.
- [x] The measured numbers have one entry per robot and the menu shows them.

## What could bite a player

| Situation | Expected |
|---|---|
| Lowering the tube or the tall claw onto the edge of a piece | The robot is not thrown up, the piece is not shot away |
| Letting go while the hand is high | The stack falls and may break. Nothing explodes |
| Changing the robot, then opening old results | Every result says which robot it was |
| A saved robot that no longer exists | The first robot is chosen |
| Hard level, no ready positions | Every joint and the rollers can be moved by hand |
