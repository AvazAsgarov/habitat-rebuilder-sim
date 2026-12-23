# Working on this project

Instructions for AI sessions and new contributors. [STATUS.md](STATUS.md) says where the work stands; read it first.

## What this is

An unofficial 3D practice simulator for the GENIUS Olympiad 2027 robotics game, Habitat Rebuilder. Students of about 13 use it to practise driving, to learn the penalties, and to decide which robot to build. Accuracy matters more than effects: a wrong size or a wrong penalty teaches the wrong thing.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Installs the tools (Node 22 or newer) |
| `npm run dev` | Starts the simulator at a local address |
| `npm test` | Rules and physics tests, without a browser |
| `npm run test:e2e` | Plays a match in a real browser |
| `npm run build` | Type check and production build |
| `npm run format` | Formats the code |

If the folder is synced by OneDrive or a similar service, keep `node_modules` outside of it and link it in. `npm install` replaces a link with a real folder, so install next door and link again.

## Map

Each layer may use only itself and the layers above it in this table. `tests/layers.test.ts` checks that.

| Folder | Job |
|---|---|
| `src/shared` | Vector math, seeded random numbers |
| `src/spec` | Official numbers: field, pieces, points, friction, kit parts |
| `src/robots` | Robots as data |
| `src/sim` | The physical world (Jolt, 120 steps per second) |
| `src/rules` | The referee |
| `src/control` | Keyboard actions to robot commands |
| `src/replay` | Records every match |
| `src/progress` | Settings and results in the browser's storage |
| `src/modes` | Game modes and the match session |
| `src/render` | The 3D picture (three.js) |
| `src/ui` | Menus and match display |
| `src/app` | Worker, keyboard and page control |

Everything up to `src/modes` runs without a browser, so matches can be tested in Node.

## Adding things

- **A mode:** one folder in `src/modes`, one line in `src/modes/index.ts`.
- **A robot:** one file in `src/robots` and one in `src/render/robots`, one line in each `index.ts`. The robot tests run for it automatically.
- **A driver** (bot, gamepad, code): anything that returns a `RobotCommand`.
- **A rule change:** the number in `src/spec`, the text in `docs/competition`, the test in `src/rules`.

## Rules

- Official numbers live only in `src/spec` and carry their source in `docs/competition`.
- Where the official text is unclear, add a row to `docs/competition/rule-interpretations.md`.
- Where the simulation differs from reality on purpose, write it down in `docs/design/physics-notes.md`.
- Every penalty rule has a test that triggers it and one that comes close and does not.
- Count time in physics steps. No `Math.random`, no clock time in `src/sim` to `src/modes`.
- Do not weaken a test to make it pass.
- Public text is in English, in short sentences a 13-year-old can follow.
- No personal data of any kind, no GENIUS logo or poster art.
- `private/` is for team-only notes and is ignored by git. Never move anything from there into public files without being asked.

## Finishing a phase

Work goes phase by phase; the list is in [the design](docs/design/simulator-design.md). A phase is finished when all checks pass, someone has played it in a browser, STATUS.md, CHANGELOG.md and README.md match the code, the site is updated and a release is published.
