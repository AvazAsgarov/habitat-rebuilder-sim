# Phase 1, "The field": implementation plan

Finished on 2026-12-24 and released as v0.1.0. What was measured is in [the physics notes](../design/physics-notes.md), what is still open in [the status page](../status.md).

**Goal:** a student opens a link, drives the Class Bot Plus on the exact field, builds trees, and plays a 3-minute solo match with full scoring and a penalty log.

**Architecture:** the physical world, the referee and the match clock run without graphics in a Web Worker at 120 steps per second. The page sends key actions and receives positions, status and penalties about 60 times a second. Layers and their order are in [the design](../design/simulator-design.md); `tests/layers.test.ts` enforces them.

**Tools:** TypeScript 7.1.2, Vite 8.4.5, Vitest 5.1.2, Playwright 1.66.1, three.js 0.187.0, jolt-physics 1.1.2.

**Read first:** [design](../design/simulator-design.md), [physics notes](../design/physics-notes.md), [rules](../competition/rules.md), [rule interpretations](../competition/rule-interpretations.md), [materials](../competition/materials.md).

## Rules for every task

- Official numbers come from `src/spec`; never repeat one in another file.
- The `types.ts` file of each layer is the contract. Change it only when the task cannot be done otherwise, and say so in the report.
- A new robot, mode or driver must be possible as a new file plus one line in a list.
- `src/shared` to `src/modes` run in Node and in a worker: no DOM, no three.js (`progress` may use `localStorage`).
- Time is counted in physics steps, never in clock time. No `Math.random`.
- Everything a player or reader sees is in English, short, and understandable for a 13-year-old. The words "GENIUS Olympiad" appear only to say that this is an unofficial practice tool. No logos.
- TypeScript strict, no `any`, Prettier formatting. Tests sit next to the code as `*.test.ts`; one test file runs in under a minute.

## Task 1: Foundation

Files: configuration, `src/shared`, `src/spec`, `src/robots`, every `types.ts`, `tests/layers.test.ts`.

Done when `npm test`, `npm run typecheck` and `npm run format:check` pass.

## Task 2: Physics

Files: `src/sim/**`. Produces `createWorld(setup: WorldSetup, options?: WorldOptions): Promise<World>` and `fillNursery(random: Random): PieceStart[]` from `src/sim/index.ts`; `WorldOptions = { rate?: 120 | 240; wasmUrl?: string }`.

Jolt stays behind one folder, `src/sim/jolt/`. Any `RobotDefinition` can be built without robot-specific code.

Tests:

- [ ] A tree (block, block, cone) dropped 2 mm in a container stands for 10 s, for 10 random offsets.
- [ ] The Class Bot Plus picks up a block from the mat, lifts it, turns once on the spot, and still holds it; the same for a cone.
- [ ] It builds a whole tree in a container by commands alone, starting from pieces placed in front of it.
- [ ] It crosses the bumper from both sides, empty and with a held cone, at full and half speed; the frame never touches the bumper.
- [ ] Top speed is within 5 % of theory; with the turn key held it turns on the spot at 120 to 260 deg/s.
- [ ] In every pose the pads settle within 4 mm of the height the pose asks for.
- [ ] Standing on a block lifts the robot instead of sinking through it.
- [ ] At the start every part is inside the 0.508 m cube.
- [ ] `contacts` reports a piece 1 mm from a wall as not touching, and a leaning piece as touching.
- [ ] A rescue takes 5 s, costs no held piece, and never puts the robot on the far side of the bumper from where it was.
- [ ] Same setup and commands give the same final state; `restore` gives the same future as the first time.
- [ ] `fillNursery` gives 24 flat blocks and 12 upright cones, inside the tape, at least 2 cm apart, for 200 seeds.
- [ ] One robot and 36 pieces: 1 simulated second costs under 300 ms in Node.

## Task 3: Referee, match and controls

Files: `src/rules/**`, `src/control/**`, `src/replay/**`, `src/progress/**`, `src/modes/**`. Uses only the `World` interface, so most tests run on hand-written `WorldState` objects.

Produces:

- `class Referee { constructor(options: RefereeOptions); update(state: WorldState): RuleEvent[]; score(state: WorldState, team: Team): TeamScore; heldPieces(state: WorldState, team: Team): Set<number>; loosePieces(state: WorldState, team: Team): number[] }`
- `class ArmDriver implements Driver { constructor(robot: RobotDefinition, level: AssistLevel) }` and `KEYS: Record<string, Action>` keyed by `KeyboardEvent.code`
- `class Recorder` that keeps every position at 60 Hz, all events, and a `SavedWorld` every 5 s
- `loadSettings`, `saveSettings`, `loadResults`, `saveResult`, `clearResults`, `bestResult`
- `MODES`, `getMode(id)`: `free-practice` (no clock) and `solo-match` (180 s)
- `class Session { static create(options: SessionOptions, makeWorld: typeof createWorld): Promise<Session>; setInput(input: PlayerInput): void; rescue(): void; finish(): void; step(): void; update(): SessionUpdate; dispose(): void }`; `step` advances one physics step

Tests: for every row of the referee table one state that triggers it, one that comes close and does not, and, where it can repeat, one that shows when it counts again. Also: 140 and 90 points per tree; at most two trees per container; a full match clock; damaged local storage gives defaults, not a crash.

Assist levels: `easy` adds a gentle turn to the nearest quarter turn when no turn key is down and the heading is within 8 degrees of it; `easy` and `medium` have ready positions; `hard` has none, the arm and wrist are moved by hand.

Keys: W A S D or the arrow keys drive, Shift slows down, Space grips and releases, 1 pick up block, 2 pick up cone, 3 carry, 4 first block, 5 second block, 6 cone, E and Q arm up and down, R and F wrist up and down. The page itself handles C camera, T rescue, Escape pause.

## Task 4: The 3D picture

Files: `src/render/**`. Produces `createGameView(canvas: HTMLCanvasElement, options: ViewOptions): GameView`.

The field, pieces, containers, bumper and robot look like the real products described in [materials](../competition/materials.md). Everything is built in code; no downloaded models or pictures.

- [ ] Every size comes from `src/spec`; robot parts follow the colliders of the definition and add detail.
- [ ] Four cameras: driver's spot outside the field, behind the robot, above, claw.
- [ ] A ring under the claw shows where a piece will land.
- [ ] 1920 x 1080 on the integrated GPU: under 10 ms per picture in `balanced`; `auto` steps down when pictures take too long.
- [ ] `dispose` and `load` leave no geometry or texture behind.

## Task 5: Menus and match display

Files: `src/ui/**`, `index.html`. Produces `createGameUi(root: HTMLElement, data: UiData, actions: UiActions): GameUi`.

Home (modes, robot, help level, settings, own results), match display (time, score if it ended now, penalties so far, carried and loose pieces), penalty card with rule, reason and points, penalty log, key help, pause, result with every single item and a tip for each penalty.

- [ ] Works with the keyboard alone and at 1280 x 720; text contrast at least 4.5 : 1.

## Task 6: Putting it together

Files: `src/app/**`, `src/main.ts`, `tests/e2e/**`.

- [ ] The worker keeps real time: it never runs more than 0.1 s behind, and slows the clock instead of jumping.
- [ ] Leaving the tab or the window pauses the match and releases all keys.
- [ ] In the browser: start, drive, pause, resume, finish, see the result, find it in the list after a reload.
- [ ] A physics or graphics start that fails shows a message that says what to do.
- [ ] 60 pictures per second in a solo match at 1920 x 1080 on this laptop.

## Task 7: Publishing

README with banner, badges, short video and quick start; `LICENSE`, `CHANGELOG.md`, `CONTRIBUTING.md`, `CLAUDE.md`, `AGENTS.md`, `STATUS.md`; checks and Pages deployment in GitHub Actions; topics, description, release v0.1.0.

## What could bite a player

| Situation | Expected | Where it is tested |
|---|---|---|
| Key held while the window loses focus | The robot stops, the match pauses | Task 6 |
| Robot stuck on the bumper or tipped over | T rescues it, the log says what it cost | Tasks 2, 3 |
| Block jammed under the robot or in the claw | The robot can still drive or be rescued, nothing explodes | Task 2 |
| A piece balances on a container's rim or lies upside down | It earns nothing and counts once at most | Task 3 |
| Two matches in a row, or restart during the countdown | A clean new match, no leftover state or memory growth | Task 6 |
