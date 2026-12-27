# Working on this project

Instructions for AI sessions and new contributors. [The status page](docs/status.md) says where the work stands; read it first. [CONTRIBUTING.md](.github/CONTRIBUTING.md) describes issues, branches and releases, and [docs](docs/README.md) lists all documents.

## What this is

An unofficial 3D practice simulator for the GENIUS Olympiad 2027 robotics game, Habitat Rebuilder. Students of about 13 use it to practise driving, to learn the penalties, and to decide which robot to build. Accuracy matters more than effects: a wrong size or a wrong penalty teaches the wrong thing.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Installs the tools. Needs Node 24, 22.12 or newer 22, or 26 and newer: that is what Vitest supports |
| `npm run dev` | Starts the simulator at a local address |
| `npm test` | Rules and physics tests, without a browser. Also checks every link between our documents |
| `npm run test:e2e` | Plays a match in a real browser. Needs Google Chrome installed. For the other browsers and one whole match push a branch `browsers/<anything>`: [GitHub plays the tests](.github/workflows/browsers.yml) with `@everywhere` in the title in each of them |
| `npm run measure` | Lets an automatic driver play matches and drills with every robot and writes the results into `src/robots/measured.json`, `src/modes/measured-drills.json` and the documents. `npm run measure -- --only drills` plays only the drills, and `--only last-seconds` only this one. GitHub plays them faster: push a branch `measure-robots/<anything>` for [the matches](.github/workflows/measure-robots.yml) or `measure-drills/<anything>` for [the drills](.github/workflows/measure-drills.yml) |
| `npm run measure:bot` | Lets the bot play on every level with every robot and writes the results into `src/control/bot/measured.json` and the documents. Many matches: push a branch `measure/<anything>` and [GitHub plays them](.github/workflows/measure.yml) in about 5 minutes |
| `npm run measure:tournament` | Lets the teams of the tournament play each other and writes the results into `src/modes/tournament/match-book.json`. Many matches: push a branch `measure-tournament/<anything>` and [GitHub plays them](.github/workflows/measure-tournament.yml) |
| `npm run measure:lab` | Plays the matches of the strategy lab without a page and prints the result. `-- --robots tree-lifter --pace calm --rival regular --seeds 8` chooses which |
| `npm run measure:judged -- --seeds 1-8` | Plays the ten matches of "Be the referee" with eight seeds each, takes the best seed and writes `seeds.json` and `measured.json` in `src/modes/judging`. Run it when bots, physics or that list have changed. Many matches: push a branch `measure-judged/<anything>` and [GitHub plays them](.github/workflows/measure-judged.yml). Without `--seeds` it keeps the seeds |
| `npm run films` | Films the trailer, the tutorial and the loops of the README anew. See [films](docs/design/films.md) |
| `npm run build` | Type check and production build |
| `npm run format` | Formats the code |

One test file: `npx vitest run src/sim/tree.test.ts`.

## Map

Each layer may use only itself and the layers above it in this table. `tests/layers.test.ts` checks that.

| Folder | Job |
|---|---|
| `src/shared` | Vector math, seeded random numbers |
| `src/spec` | Official numbers: field, pieces, points, friction, kit parts |
| `src/robots` | Robots as data |
| `src/sim` | The physical world (Jolt, 120 steps per second) |
| `src/rules` | The referee |
| `src/control` | What drives a robot: keys, the bot, and the programs that help a driver |
| `src/replay` | Records every match |
| `src/progress` | Settings, results and the learning path, in the browser's storage |
| `src/modes` | Game modes and the match session |
| `src/render` | The 3D picture (three.js) |
| `src/sound` | Everything that can be heard, made in the page without sound files |
| `src/ui` | Menus and match display. `logic` finds the words and needs no page, `parts` has pieces for several pages, `screens` the pages, `styles` their look |
| `src/app` | The page: connects keys, physics worker, picture, sound and menus. It begins in `game.ts` |

Everything up to `src/modes` runs without a browser, so matches can be tested in Node.

Most files say in their first line what they are for.

### The way of a key press

Whoever follows one key through the code has seen the middle of it. `src/main.ts` starts `Game` in `src/app/game.ts`, and from there it goes round like this:

1. **The page hears the key.** `src/app/page-keys.ts` knows what a key does on each page. In a match a key for the robot goes on to `people.ts`: who sits at the keyboard, whose key it is, and which keys are held.
2. **The page asks the physics.** Once for every picture `Game` sends what is held to `src/app/worker.ts`. The physics runs there, beside the page, so that it never holds up the picture. `protocol.ts` has every message between the two.
3. **The match goes on.** The worker takes as many steps as time has passed. One step is `Session.step` in `src/modes/session.ts`: `drivers.ts` turns the keys into a command for the robot, `src/sim` moves the world, and `scoreboard.ts` lets the referee in `src/rules` look at it. In a drill its judge looks as well.
4. **The answer comes back.** `src/app/match-room.ts` gives it to the picture (`src/render`), the sound (`src/sound`) and the match display (`src/ui/screens/match.ts`).

`Game` keeps one room for each thing that can go on: the match, the replay (`replay-room.ts`) and a match to judge (`judge-room.ts`). The strategy lab plays its matches in workers of its own (`laboratory.ts`).

### Words that are easy to mix up

| Word in the code | What it means |
|---|---|
| referee | `src/rules`. It sees every penalty and counts the points, in every mode |
| judge | Measures one drill and ends it: `DrillJudge` |
| judging | The mode "Be the referee", in which the student makes the calls. `Truth` is what there was to call |
| moment | Something in a match that is worth showing: points won or lost, a penalty, a new leader |
| clip | A few seconds of the recording around one or more moments. On the screen and in most comments it is called a scene |
| `SceneFrame` | Where everything is in one picture. It has nothing to do with a clip |
| situation | One of the starts of a drill about deciding |
| friend, crew | A friend drives the other robot. A crew is two people who share one robot |
| bot, pilot, autopilot | A bot plays whole matches. A pilot plays one drill, for measuring and tests. Both steer with the autopilot in `src/control` |
| skill | Of a bot its level, of the autopilot how exactly it aims. In `src/progress/path.ts` a step of the learning path |
| room | In `src/app` a part of `Game`, see above. In the Precision drill it is the air around a piece |

## Adding things

- **A mode:** one folder in `src/modes`, one line in `src/modes/list.ts`. Its `group` says where the home screen shows it. What has a page of its own instead gets a line in `pages`, in `src/ui/screens/home/index.ts`.
- **A drill:** a mode with a judge, see `src/modes/drill.ts`. It also needs an automatic driver in `src/modes/testing/pilots.ts`, and `npm run measure -- --only drills` for its stars. On GitHub a branch named `measure-drills/anything` does it.
- **A situation for the last 30 seconds:** one entry in `src/modes/last-seconds/situations.ts`, the best choice first, and `npm run measure -- --only last-seconds/<its id>`. The tests then check that the best choice is the best with every robot.
- **A step of the learning path:** one entry in `SKILLS`, in `src/progress/path.ts`.
- **A robot:** see below.
- **A setting:** its type in `src/progress/types.ts`, its answers in `choices.ts` and its first value in `settings.ts` beside it. The question is in `src/ui/parts/settings.ts`, and the home screen asks it. The pause menu asks it too if it can change during a match. What happens when it changes is in `Game.changeSettings`, in `src/app/game.ts`.
- **A driver** (bot, gamepad, code): anything that returns a `RobotCommand`.
- **A rule change:** the number in `src/spec`, the text in `docs/competition`, the test in `src/rules`.

### A new robot

1. Describe it in `src/robots/<name>.ts` and add one line to `src/robots/index.ts`. `chassis.ts`, `lift.ts` and `claw.ts` have parts you can use again. Besides parts, joints and ready positions a robot says three things in words:
   - `keys`: what each key does on this robot. The key help shows it.
   - `recipe`: the stops on the way to a finished tree, and the keys at each stop. The tests and the automatic driver follow it.
   - `catch`: what speaks against it, in one or two honest sentences. A robot that stacks in the nursery also sets `stacksInNursery`, so that the comparison never calls it the best without a condition.
2. Run `npx vitest run src/robots src/sim`. The robot tests find it by themselves: kit limits, start size, ready positions, a full load in fast turns, the bumper in both directions, a whole tree by its recipe.
3. Start the simulator and drive it. Without a look of its own it is drawn as the plain shapes that the physics sees.
4. Draw it in `src/render/robots/<name>.ts` and add one line to the `index.ts` there. Take the big sizes from the definition.
5. Run `npm run measure`. Never tune the robot to get a better number: change it only so that it works as its builders would want.
6. Add a section to [the robots](docs/robots/robots.md): sizes, how it builds a tree, natural limits and why.

## Rules

- Official numbers live only in `src/spec` and carry their source in `docs/competition`.
- Where the official text is unclear, add a row to `docs/competition/rule-interpretations.md`.
- Where the simulation differs from reality on purpose, write it down in `docs/design/physics-notes.md`.
- Every penalty rule has a test that triggers it and one that comes close and does not.
- Count time in physics steps. No `Math.random`, no clock time in `src/sim` to `src/modes`.
- Do not weaken a test to make it pass.
- Tune the bot on one set of seeds, and judge it on seeds that nobody has used yet. On the seeds of the tuning it always looks better than it is.
- A change is finished only when the documents that describe it changed in the same pull request. Before an area is merged, somebody who did not build it reviews it and tries to break it. Every finding is fixed or written down as a [known gap](docs/status.md#known-gaps).
- Public text is in English, in short sentences a 13-year-old can follow.
- No personal data of any kind, no GENIUS logo or poster art.
- The root folder holds only what has to be there: README, licence, notes for AI sessions and tool settings. Other documents live in `docs`.
- `private/` is for team-only notes and is ignored by git. Never move anything from there into public files without being asked.

## Working side by side

Several people or sessions can work at once, each in a folder and on a branch of its own:

```bash
git fetch
git worktree add --no-track -b v0.3-bot ../hrs-bot origin/v0.3
cd ../hrs-bot
```

Do not install the packages again: link them in. And give every folder its own port for the browser tests, or they play the other folder's copy.

| | macOS, Linux | Windows PowerShell |
|---|---|---|
| Link | `ln -s ../habitat-rebuilder-sim/node_modules node_modules` | `New-Item -ItemType Junction -Path node_modules -Target ../habitat-rebuilder-sim/node_modules` |
| Port | `PORT=4185 npm run test:e2e` | `$env:PORT = 4185; npm run test:e2e` |

- In Git Bash on Windows `ln -s` makes a copy, so use the PowerShell line there.
- `npm install` replaces a link with a real folder, so install in one place only. The same link keeps `node_modules` out of a folder that OneDrive or a similar service syncs.
- When others test at the same time, use fewer processor cores: `npx vitest run --maxWorkers=2`.
- Stay in your area. A small change in somebody else's area gets a commit of its own.

## Finishing a phase

Work goes [phase by phase](docs/design/simulator-design.md#phases), and each phase starts with a plan in [docs/plans](docs/plans). It is finished when its release is published. [CONTRIBUTING.md](.github/CONTRIBUTING.md#from-an-issue-to-a-release) has the steps for that.
