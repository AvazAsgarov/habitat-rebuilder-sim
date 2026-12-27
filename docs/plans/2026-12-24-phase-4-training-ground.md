# Phase 4, "Training ground": implementation plan

Finished with v0.4 on 2026-12-25. History: the documents under [docs/design](../design) say how it is today.

**Goal:** a student practises one skill at a time in short drills, sees an exact measure of it, beats the own best, and follows a learning path from the first drive to a full match.

**Architecture:** a drill is a mode with a judge. The judge watches the same world state as the referee, tells the display what is measured now, and ends the drill with a value and one to three stars. The learning path is data: a list of skills, each with the drill or match that proves it and the target to reach.

**Read first:** [design](../design/simulator-design.md), [rules](../competition/rules.md), [phase 3 plan](2026-12-24-phase-3-the-opponent.md).

## What came of it

- **Three drills** came with version 0.4: Precision, Ramp run and Nursery rush ([#69](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/69)). A fourth one, Last 30 seconds, came with 0.7. [How they work today](../design/simulator-design.md#drills).
- **Two reviews.** Separate AI sessions, which had not built the drills, looked for faults. They found that the course of the ramp run led beginners over the border, that the first step of the path told somebody who had done it right that it was wrong, and that "Let go" came while the hand was still 19 cm up. It is repaired in [#89](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/89), [#91](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/91), [#105](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/105) and [#108](https://github.com/AvazAsgarov/habitat-rebuilder-sim/pull/108).
- **Still missing:** [a real beginner](../status.md#not-tried-yet) who tries them.

After every change of the physics or of the way a robot drives, push a branch named `measure-drills/anything` and copy the finished numbers into `src/modes/measured-drills.json`. The stars follow by themselves. Each of them comes from 48 runs of the learner and one run of the exact driver from every different start: 2 starts in the ramp run, 4 in Precision and 48 in the nursery rush. With 16 runs a few lucky ones could move a star in Precision. The exact driver makes no mistakes of its own, so a second run from the same start would give the same number again.

**How hard is the rival?** Measured in the nursery rush on 24 December, with the same robot on both sides. The first three columns are the seconds that the bot needs for its set when nobody else drives, in six matches.

| Robot | Rookie | Regular | Champion | Our learner at calm speed |
|---|---|---|---|---|
| Class Bot Plus | 107 to 126 | 43 to 48 | 31 to 34 | 57 to 69 |
| Tree Lifter | 51 to 94 | 23 to 51 | 15 to 18 | 29 to 38 |
| Roller Tube | 46 to 77 | 24 to 40 | 18 to 29 | 28 to 46 |

The learner beat a Rookie in 47 of 48 runs, and a Regular in 2 of 18. Against a Champion it has no chance, and even the exact driver at full speed won only 10 of 18 times. So the level decides how fast a student has to be, and it means about the same for every robot.

## Decisions

| Question | Decision | Why |
|---|---|---|
| How long is a drill? | One to two minutes, restart with one key | Short loops teach fastest |
| What does precision placement measure? | The room left to the wall and to the other tree, in millimetres, for every piece | A touch costs 20 points, and a millimetre can be trained |
| How many trees in precision placement? | One, beside a tree that stands there already | More than three loose pieces on the own side cost points, and one tree is a loop of half a minute |
| Does the room get tighter from round to round? | No. The same room every time, on changing ends of the container | The number itself gets harder to beat, and results stay comparable |
| Which camera does Precision start in? | Behind the robot, in every run | From the driver's spot nobody can read a ruler. The camera for the matches stays as chosen |
| Where does the ramp run turn? | Straight behind the bumper | Along the containers every line is a trap: a beginner stops up to 70 cm behind it, over the border |
| When is the ramp run over? | At home, with the hand towards the nursery | Only then the next piece can be taken. Otherwise driving home backwards would win every time |
| Does the ramp run come back empty? | No, with the whole load | Turning and braking with a load is the skill. Placing has its own drill |
| Where does the ghost come from? | The student's own best run with the same robot, stored in the browser | Racing yourself is fair on any level |
| Who is the rival in the nursery rush? | The bot of phase 3 with the chosen level | One brain for all modes |
| What is a full set? | Two blocks and a cone, the pieces of one tree | Every robot can bring them, and a match is decided by how fast trees begin. Four pieces would cost points as soon as they lie at home |
| Where is home? | The planting area behind the bumper | Only there a tree can be built. Beside the nursery a robot could drop pieces that help nobody |
| Does the bot play the nursery rush in a special way? | No, it plays its match | Its first tree is the same task, and what beats it here beats it in a match |
| Do the pieces lie the same way every time? | No, randomly as in a match | Choosing the next piece is half of the skill |
| Why does the nursery rush have no ghost? | The other robot is there already | Three robots in one nursery are too many to look at |
| Which best runs are compared? | The same drill, robot and robot speed, whatever the level of help or the rival | These three change the time. The rival only decides how long a student has |
| What happens to best runs of an older version? | They stay the ones to beat. Only when the physics or a course has changed, the first new run that counts takes their place | Another physics is another race, a new menu is not |
| How are stars given? | From fixed targets per drill, robot and robot speed, set with the autopilot: a learner is sure of one star, and two need practice | Targets that nobody measured are guesses |
| At which speed are the stars measured? | At all three, and each has its own targets | With targets for Calm only, changing to Full turned one star into three without driving better |
| How does a player know that a step is done? | It follows from the saved results and best runs. A block or a tree also counts at the moment it stands, in a match that was started for it: the match says so, and the browser keeps it. The result compares the path before and after | Whoever played before there was a path finds what was already reached. And what the game has called done may not be undone by a block that falls later |
| Is anything locked? | No. The path recommends the next step, every mode stays open | Students come with different experience |

## The learning path

Twelve steps, four in a row on the map. Each row has its own theme: what every robot has to do, a match with somebody in it, and the best that is possible.

| Step | Where | Done with | Why it stands here |
|---|---|---|---|
| Get over the bumper | Free practice | A piece in the hand comes across, in any mode | Every piece has to come across. The first step has no clock |
| Place a block | Free practice | 1 block that stands in a container for a moment, in any mode | A quick success |
| Finish a tree | Solo match | 1 tree, in any mode | The first three steps in one |
| Two trees in one container | Precision | 1 star, or 5 trees in a match without a penalty | A touch costs 20 points, and there are only four containers |
| Play without a penalty | Solo match | A whole match with a tree and no penalty, also none for what lies loose at the end | One of the worst penalties costs more than two trees |
| Collect before a rival | Nursery rush, against Rookie | 1 star, that is any win, or a win against a bot in a full match | The first meeting is short |
| Beat Rookie | Full match | More points in a whole match | The same bot for three minutes |
| Two stars in every drill | The drill where one is missing | 2 stars | The next bot makes few mistakes |
| Three trees in one match | Solo match | 3 trees in the time of a match, counted the same way | Now the plan of the trips counts |
| Beat Regular | Full match | More points in a whole match | |
| Three stars in every drill | The drill where one is missing | 3 stars | Champion is fast and exact |
| Beat Champion | Full match | More points in a whole match | The hardest opponent comes last |

- Version 0.6 changed the first four steps. Before, the path could ask a student who had built four trees to carry a piece over the bumper.
- What is harder also counts for what is easier: a win against Champion is a win against Rookie. Every tree in a match proves a block and the way over the bumper.
- Any robot counts, at any speed and with any help. The path asks what the driver can do, not the robot.
- A star never goes away, also when a new version starts the best runs afresh.
- After the last step the home screen offers the drill whose record has stood longest with the chosen robot.

## Contracts

Fixed before the work is split, in `src/modes/drill.ts`, `src/modes/types.ts`, `src/replay/track.ts` and `src/progress/types.ts`:

- `ModeDefinition.drill?: DrillDefinition` with `measure` (label, unit, which way is better), `targets({ robotId, pace })` for the three stars, and `createJudge(options)`.
- `DrillJudge`: `update(state, events)` after every step, `status` for the display and the picture, `outcome` as soon as the drill is over, `finish(state)` when the clock or the player ends it.
- `DrillStatus.marks`: what the picture draws, as data: a goal on the floor, a line, or the room between a piece and the nearest wall in millimetres.
- `SessionStatus.drill?`, `MatchResult.drill?` with the stars, `SavedResult.drill?: { value; stars }`.
- `DrillStatus.rival`: the steps of the bot, in a drill against it. `DrillResult.steps`: when each step was done, for drills that take the time.
- `src/progress/best-runs.ts`: the best run for each drill, robot and robot speed. How to use it stands at its top.
- `Track`: the way one robot drove, packed small enough for the browser's storage. The result of a drill with a ghost carries it, the storage keeps the best one for each drill, robot and robot speed, and the page hands it to the picture with `GameView.setGhost`. The physics never sees a ghost.
- `SKILLS` in `src/progress/path.ts`: id, title, why it matters, the modes that prove it, the target, and the bot to begin with. `pathOf` says what is done, `nextStep` where to go on.

## Tasks

1. **Precision placement**, on the screen "Precision" (`src/modes/precision`), done: pieces wait next to the containers, every placement is measured, a second tree in the container makes it tight.
2. **Ramp run and ghost** (`src/modes/ramp-run`), done: the full load over the bumper and back against the clock and the own best run.
3. **Nursery rush** (`src/modes/nursery-rush`), done: a full set of pieces before the rival has one.
4. **Learning path** (`src/progress/path.ts`, `src/ui`), done: the skills in order, stars, the next step, drill displays and drill results.
5. **The picture** (`src/render/marks`, `src/render/ghost.ts`), done: rulers in millimetres at the container, start and finish on the mat, the ghost, marks that show the goal. [How it is drawn](../design/simulator-design.md#what-the-field-shows-in-a-drill).
6. **Breakdowns** ([#53](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/53)), done: a setting with which a hard crash breaks something, for both robots. [How it works](../design/physics-notes.md#what-a-hard-hit-breaks).
7. **Documents, site, release v0.4.0.**

## Tests

- [x] Every drill can be finished with every robot by the autopilot, and can be failed.
- [x] The measured room matches the geometry to a tenth of a millimetre, for blocks, cones and leaning pieces.
- [x] A run that cuts the course, drops a piece or needs a rescue does not count as a best run.
- [x] The ghost follows exactly the run that was recorded ([test](../../src/replay/track.test.ts)), the picture shows it at the right moment ([test](../../src/render/view.test.ts)), and the browser keeps it ([test](../../src/progress/best-runs.test.ts)).
- [x] The path moves on only when a target is reached, and shows the right next step for old and new players.
- [x] For each of the twelve steps, a match that ends without it says what was missing, exactly when it does not count.
- [x] Stars: the learner autopilot gets at least one, the expert three, for every robot, or the reason is written down.
- [x] A full browser storage or a broken entry never stops the game.

## What could bite a player

| Situation | Expected |
|---|---|
| Restarting quickly many times | The drill starts again and nothing is left over. After a run that counts, the key waits until the stars are counted |
| Changing the robot | Best value, ghost and targets belong to that robot |
| Dropping the last piece of a drill | The drill says so and offers a restart instead of waiting forever |
| Taking a cone for the first block | The display says at once that a block comes first, and how to put the cone back |
| Ending the match as soon as the tree stands | The step "Play without a penalty" says to play until 0:00, and the result says how much was missing |
| A new version changes the physics | Old best runs say which version they come from |
| A new version changes only the menus | All best runs and ghosts stay |
