# Working on this project

Instructions for AI sessions and new contributors. [The status page](docs/status.md) says where the work stands; read it first. [CONTRIBUTING.md](.github/CONTRIBUTING.md) describes issues, branches and releases, and [docs](docs/README.md) lists all documents.

## What this is

An unofficial 3D practice simulator for the GENIUS Olympiad 2027 robotics game, Habitat Rebuilder. Students of about 13 use it to practise driving, to learn the penalties, and to decide which robot to build. Accuracy matters more than effects: a wrong size or a wrong penalty teaches the wrong thing.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Installs the tools. Needs Node 24, 22.12 or newer 22, or 26 and newer: that is what Vitest supports. When PowerShell says that running scripts is disabled, write `npm.cmd` and `npx.cmd` there, or use the Command Prompt |
| `npm run dev` | Starts the simulator at a local address |
| `npm test` | Rules and physics tests, without a browser. Also checks every link between our documents. All of them take about a quarter of an hour on a computer with four cores |
| `npm run test:e2e` | Plays the game in a real browser, in about 200 tests. Needs Google Chrome installed. `npm run test:e2e -- menu` plays only the files with this word in their name. For the other browsers and one whole match push a branch `browsers/<anything>`: [GitHub plays the tests](.github/workflows/browsers.yml) with `@everywhere` in the title in each of them |
| `npm run measure` | Lets an automatic driver play matches and drills with every robot and writes the results into `src/robots/measured.json`, `src/modes/measured-drills.json` and the documents. `npm run measure -- --only drills` plays only the drills, `--only last-seconds` only this one, and `--robots tree-lifter` only one robot. All of it takes over an hour and a half on a computer with four cores. [GitHub plays it faster](#measuring-on-github): push a branch `measure-robots/<anything>` for [the matches](.github/workflows/measure-robots.yml) or `measure-drills/<anything>` for [the drills](.github/workflows/measure-drills.yml) |
| `npm run measure:bot` | Lets the bot play on every level with every robot and writes the results into `src/control/bot/measured.json` and the documents. Many matches: push a branch `measure/<anything>` and [GitHub plays them](.github/workflows/measure.yml) in about 5 minutes |
| `npm run measure:tournament` | Lets the teams of the tournament play each other and writes the results into `src/modes/tournament/match-book.json`. Many matches: push a branch `measure-tournament/<anything>` and [GitHub plays them](.github/workflows/measure-tournament.yml) |
| `npm run measure:lab` | Plays the matches of the strategy lab without a page and prints the result. `-- --robots tree-lifter --pace calm --rival regular --seeds 8` chooses which |
| `npm run measure:judged -- --seeds 1-8` | Plays the ten matches of "Be the referee" with eight seeds each, takes the best seed and writes `seeds.json`, `measured.json` and `fingerprints.json` in `src/modes/judging`. Run it when bots, physics or that list have changed. Many matches: push a branch `measure-judged/<anything>` and [GitHub plays them](.github/workflows/measure-judged.yml). Without `--seeds` it keeps the seeds |
| `npm run films` | Films the trailer, the tutorial and the loops of the README anew. See [films](docs/design/films.md) |
| `npm run build` | Type check and production build |
| `npm run format` | Formats the code |

One test file: `npx vitest run src/sim/tree.test.ts`.

### Measuring on GitHub

Push a branch with the name that stands in the table above, such as `measure-drills/first-try`. Many machines then share the work. The numbers do not come back by themselves. When all machines are done, fetch their parts with the [GitHub command line](https://cli.github.com), and let the measuring tool put them together:

```bash
gh run list --branch measure-drills/first-try
gh run download 123 -p "part-*" -D ../run-123
npm run measure -- --only drills --join ../run-123
```

The first command shows the number of the run. Write it instead of 123. The last command plays nothing. It writes the numbers into the files and documents of your folder, and it stops when a part is missing. It needs the same options as the machines had:

| Branch | Last command |
|---|---|
| `measure-robots/...` | `npm run measure -- --only matches --join ../run-123` |
| `measure-drills/...` | `npm run measure -- --only drills --join ../run-123` |
| `measure/...` | `npm run measure:bot -- --join ../run-123` |
| `measure-judged/...` | `npm run measure:judged -- --seeds 1-8 --join ../run-123` |
| `measure-tournament/...` | `npm run measure:tournament -- --matches 6 --join ../run-123` |

In your own copy of the project GitHub plays nothing until you allow it once, on the page Actions there.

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
| `src/ui` | Menus and match display. `logic` puts the words together and needs no page, `parts` has pieces for several pages, `screens` the pages, `styles` their look |
| `src/app` | The page: connects keys, physics worker, picture, sound and menus. It begins in `game.ts` |

Everything up to `src/modes` runs without a browser, so matches can be tested in Node.

Most files say in their first line what they are for.

### The way of a key press

Whoever follows one key through the code has seen the middle of it. `src/main.ts` starts `Game` in `src/app/game.ts`, and from there it goes round like this:

1. **The page hears the key.** `src/app/page-keys.ts` knows what a key does on each page. In a match a key for the robot goes on to `people.ts`: who sits at the keyboard, whose key it is, and which keys are held.
2. **The page asks the physics.** For every picture `Game.ask` sends what is held to `src/app/worker.ts`, but only when the last answer has come. On a slow computer the match then runs late, and the keys never do. The physics runs there, beside the page, so that it never holds up the picture. `protocol.ts` has every message between the two.
3. **The match goes on.** The worker takes as many steps as time has passed. One step is `Session.step` in `src/modes/session.ts`: `drivers.ts` turns the keys into a command for the robot, `src/sim` moves the world, and `scoreboard.ts` lets the referee in `src/rules` look at it. In a drill its judge looks as well.
4. **The answer comes back.** `src/app/match-room.ts` gives it to the picture (`src/render`), the sound (`src/sound`) and the match display (`src/ui/screens/match.ts`). The picture shows a moment a little before the newest one: `src/render/frames.ts` blends the steps, so that everything moves evenly on every screen.

`Game` keeps one room for each thing that can go on: the match, the replay (`replay-room.ts`) and a match to judge (`judge-room.ts`). The strategy lab plays its matches in workers of its own (`laboratory.ts`).

### Words that are easy to mix up

| Word in the code | What it means |
|---|---|
| referee | `src/rules`. It sees every penalty and counts the points, in every mode |
| judge | Measures one drill and ends it: `DrillJudge` |
| judging | The mode "Be the referee", in which the student makes the calls. `Truth` is what there was to call |
| moment | Something in a match that is worth showing: points won or lost, a penalty, a new leader |
| clip | A few seconds of the recording around one or more moments. On the screen it is called a scene |
| scene | What stands where: in one picture (`SceneFrame`), at the start of a drill, or in a test. It has nothing to do with a clip |
| situation | One of the starts of a drill about deciding |
| friend, crew | A friend drives the other robot. A crew is two people who share one robot |
| bot, pilot, autopilot | A bot plays whole matches. A pilot plays one drill, for measuring and tests. Both steer with the autopilot in `src/control` |
| skill | What a step of the learning path trains: `SKILLS`. A `BotSkill` is the level of a bot: rookie, regular or champion |
| room, gap | A room is a part of `Game`, see above. A gap is the air beside a piece in the Precision drill. On the screen it is called room |

## Adding things

- **A mode:** one folder in `src/modes`, one line in `src/modes/list.ts`. Its `group` says where the home screen shows it. What has a page of its own instead gets a line in `pages`, in `src/ui/screens/home/index.ts`.
- **A drill:** a mode with a judge. [Step by step](#a-new-drill).
- **A situation for the last 30 seconds:** one entry in `src/modes/last-seconds/situations.ts`, the best choice first. To play it, end any run of the drill: the result has a list "All situations". Its tests say "not measured yet" until you run `npm run measure -- --only last-seconds/<its id>`, which takes about 5 minutes for two choices on four free cores. [The first lines of the tool](tools/measure/main.ts) say how to play fewer runs or only a part of them. Then the tests check that the best choice is the best with every robot.
- **A step of the learning path:** one entry in `SKILLS`, in `src/progress/path.ts`.
- **A robot:** see below.
- **A setting:** its type in `src/progress/types.ts`, its answers in `choices.ts` and its first value in `settings.ts` beside it. Its question is one entry in the list of `src/ui/logic/questions.ts`: the settings page asks the whole list. The pause menu asks it too if it can change during a match. What happens when it changes is in `Game.changeSettings`, in `src/app/game.ts`.
- **A driver** (bot, gamepad, code): anything that returns a `RobotCommand`.
- **A rule change:** the number in `src/spec`, the text in `docs/competition`, the test in `src/rules`, and what was measured with the old rule. [Step by step](docs/competition/rules.md#when-a-rule-changes).
- **A sentence:** search for its words first, because a test or a document may repeat them. What is said about one thing stands beside it: a penalty in `src/spec/rules.ts`, an open question in `src/spec/readings.ts`, a robot in `src/robots`, a mode in its `index.ts`, a step of the learning path in `src/progress/path.ts`, a rival in `src/modes/tournament/rivals.ts`. What a drill says is beside its judge, mostly in `words.ts`, and in `foul.ts` and `out-of-play.ts` in `src/modes`. Nearly all other words are in `src/ui`: whole sentences mostly in `logic`, titles and buttons in `parts` and `screens`.

### A new drill

The ramp run in `src/modes/ramp-run` is a good example. `<id>` stands for the short name of your drill.

1. Make a folder `src/modes/<id>` with three files:
   - `index.ts` describes the drill: its title, its clock and its number. Its stars are `starTargets('<id>', ...)`.
   - `judge.ts` watches a run and says what to do now, what the number is and when the run is over. `src/modes/drill.ts` explains every word of it.
   - `pilot.ts` is an automatic driver that plays the drill, with the same keys as a student.
2. Tell four files about it: `src/modes/list.ts`, `PILOTS` in `src/modes/testing/pilots.ts`, the learning path in `src/progress/path.ts` and the list of all modes in `src/modes/session.test.ts`. In the path a drill against the clock belongs into `DRIVING_DRILLS`. Any other one needs a step of its own.
3. Start the simulator and play it. Instead of stars it says "not measured yet".
4. Run `npm run measure -- --only <id>`. A short drill takes about 6 minutes on four cores. The stars come from these numbers. Never write one by hand.
5. Test the judge: what counts, and what comes close and does not. Then run `npm test`. Before step 4 the tests of the stars fail, and that is right.
6. Describe it where the other drills are: in [the design](docs/design/simulator-design.md#drills), [the status page](docs/status.md), the README and [the changelog](docs/changelog.md).

### A new robot

1. Describe it in `src/robots/<name>.ts` and add one line to `src/robots/index.ts`. `chassis.ts`, `lift.ts` and `claw.ts` have parts you can use again. Besides parts, joints and ready positions a robot says three things in words:
   - `keys`: what each key does on this robot. The key help shows it.
   - `recipe`: the stops on the way to a finished tree, and the keys at each stop. The tests and the automatic driver follow it.
   - `catch`: what speaks against it, in one or two honest sentences. A robot that stacks in the nursery also sets `stacksInNursery`, so that the comparison never calls it the best without a condition.
2. Run `npx vitest run src/robots src/sim`. The robot tests find it by themselves: kit limits, start size, ready positions, whether the hand reaches into a container, a full load in fast turns, the bumper in both directions, a whole tree by its recipe. Their limits fit the robots that we have. A new one may miss a limit by a little, although it works as it should. Then give it a limit of its own in that test and say why, as Tree Lifter has one in `bumper.test.ts`. Never make a limit wider for all robots. When you are not sure, leave the test red and ask in your pull request.
3. Start the simulator and drive it. Without a look of its own it is drawn as the plain shapes that the physics sees, and in the drills it says "not measured yet" instead of stars.
4. Draw it in `src/render/robots/<name>.ts` and add one line to the `index.ts` there. Take the big sizes from the definition. You can also do this last. As soon as it has a look, the tests in `src/render/robots` check that too. `gearing.test.ts` has a list of the gears, and a part that looks exactly like one of another robot needs the same `key`, so that it is drawn only once.
5. Measure it with `npm run measure -- --robots <id>`, which takes about half an hour on four cores, and with `npm run measure:bot`, which always plays all robots. [GitHub does both faster](#measuring-on-github). Never tune the robot to get a better number: change it only so that it works as its builders would want. Then run `npm test`. Before this step the tests that need these numbers fail, and that is right.
6. Add it to [the robots](docs/robots/robots.md): a column in the first table, and a section with its sizes, how it builds a tree, its natural limits and why. Read "What came out" there again. A sentence such as "no other robot" may be wrong now, and `tools/measure/claims.test.ts` tells you which one. Change the sentence and its test together. Then look at the README, [the status page](docs/status.md) and [the changelog](docs/changelog.md).

## Rules

- Official numbers live only in `src/spec` and carry their source in `docs/competition`.
- Where the official text is unclear, add a row to `docs/competition/rule-interpretations.md`.
- Where the simulation differs from reality on purpose, write it down in `docs/design/physics-notes.md`.
- Every penalty rule has a test that triggers it and one that comes close and does not.
- Count time in physics steps. No `Math.random`, no clock time in `src/sim` to `src/modes`.
- Do not weaken a test to make it pass.
- Tune the bot on one set of seeds, and judge it on seeds that nobody has used yet. On the seeds of the tuning it always looks better than it is.
- A change is finished only when the documents that describe it changed in the same pull request. Before an area is merged, somebody who did not build it reviews it and tries to break it: a person, or a separate AI session. The pull request says which of the two it was, and what came of it. Every finding is fixed or written down as a [known gap](docs/status.md#known-gaps).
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
| Port | `PORT=4185 npm run test:e2e` | `$env:PORT = 4185; npm.cmd run test:e2e` |

- In Git Bash on Windows `ln -s` makes a copy, so use the PowerShell line there.
- `npm install` replaces a link with a real folder, so install in one place only. The same link keeps `node_modules` out of a folder that OneDrive or a similar service syncs.
- When others test at the same time, use fewer processor cores: `npx vitest run --maxWorkers=2`.
- Stay in your area. A small change in somebody else's area gets a commit of its own.

## Finishing a phase

Work goes [phase by phase](docs/design/simulator-design.md#phases), and each phase starts with a plan in [docs/plans](docs/plans). It is finished when its release is published. [CONTRIBUTING.md](.github/CONTRIBUTING.md#from-an-issue-to-a-release) has the steps for that.
