# Habitat Rebuilder 2027: rules reference

Our own summary of the official rules, written so that every rule has an ID the simulator, its penalty log and its tests can point to.
The official page always wins: <https://geniusolympiad.org/disciplines.html#item-1-6>. Read on 2026-12-24, and again on 2026-12-26.

## The game in one paragraph

Two robots play at the same time for 3 minutes. Both take foam pieces from one shared area (the Shared Nursery), carry at most three at a time over a raised bumper (the Rocky Terrain), and build trees inside their own four containers. A tree is two round blocks stacked on each other with a cone on top. Each container has room for two trees, so a robot can build at most 8, but the nursery only holds pieces for 12 trees in total.

## Match facts

| ID | Fact | Value |
|---|---|---|
| M-TIME | Match length | 180 s |
| M-ROBOTS | Robots on the field | 2, one per team |
| M-BLOCKS | Round blocks in the nursery | 24 |
| M-CONES | Cones in the nursery | 12 |
| M-CONTAINERS | Containers per team | 4 |
| M-TREES | Trees per container | 2 (8 per team) |
| M-START | Starting position | inside the team's own Starting Plot, any orientation |
| M-RANDOM | Piece layout | placed randomly inside the nursery |
| M-ROUNDS | Games per robot at the finals | 4 or 5 |

## Points (counted when the round ends)

| ID | What | Points |
|---|---|---|
| S-BLOCK1 | First block correctly placed in a container | +10 |
| S-BLOCK2 | Second block correctly stacked on the first | +30 |
| S-CONE | Cone correctly placed on two blocks | +50 |
| S-TREE | Completed tree still standing (bonus) | +50 |

One finished tree is therefore 10 + 30 + 50 + 50 = **140** by the table in the official text. The official infographic says 90. See [rule-interpretations.md](rule-interpretations.md).

## Penalties

| ID | What | Points | Counted |
|---|---|---|---|
| P-WALL | A block or cone touches the container wall | -20 per contact | when the round ends |
| P-TREE | A piece touches the other tree in the same container | -20 per contact | when the round ends |
| P-LOOSE | A piece is left loose on the field | -50 per piece | when the round ends |
| P-HELD | The robot still holds a piece, outside the nursery. Our reading: the official text of 2027 does not say it ([reading 13](rule-interpretations.md)) | -50 per piece | when the round ends |
| P-CROSS | The robot crosses into the opponent's field | -50 each time | during play |
| P-TOUCH | The team touches the robot outside the Starting Plot | -50 each time | during play |
| P-CARRY | The robot carries more than 3 pieces | -300 each time | during play |
| P-FIELD | More than 3 loose pieces on the team's own field | -300 each time | during play; when the round ends, too, if it was not charged yet |
| P-HIT | The robot interferes with the opponent's robot through lack of control | -100 each time | during play |

Interfering on purpose means disqualification.

## Details that change how you play

- Two tapes of 3 inches lie side by side between the teams: yours, then the opponent's. A robot may touch both. It has crossed when it is over the mat behind them ([reading 24](rule-interpretations.md)).
- Both robots may drive anywhere inside the nursery.
- Half of the bumper belongs to each team, although no tape shows it. You cross when a wheel stands on the other half ([reading 40](rule-interpretations.md)).
- Put every piece into a container before the clock ends, or drive all the way back into the nursery: what your robot still holds may cost as much as a loose piece ([reading 13](rule-interpretations.md)).
- Every ram costs 100, also two within one second ([reading 38](rule-interpretations.md)).
- Pieces may be carried in any mix: 3 blocks, or 2 blocks and a cone, and so on.
- Building order is free: one tree at a time, all first blocks first, or a mix.
- Throwing pieces into a container is allowed, but the touch penalties still apply.
- A robot stuck on the bumper that has to be lifted off by hand costs a P-TOUCH.
- Inside its own Starting Plot a robot may be turned, repaired or changed at any time during the game.

## Robot limits

| ID | Limit | Value |
|---|---|---|
| B-SIZE | Size at the start | fits in a 20 x 20 x 20 in cube; may unfold later |
| B-DC | DC motors | at most 8 |
| B-SERVO | Servos | no limit |
| B-VOLT | Voltage | at most 12 V, battery powered |
| B-ONE | Robots | one per team, may not split into several |
| B-RADIO | Driving | wireless only |
| B-DRIVERS | Controllers | up to 2 people driving the one robot |
| B-LANG | Programming language | any |

## How the whole project is judged (100 points)

| Part | Points |
|---|---|
| Master Game | 75 |
| Knowledge and engineering | 10 |
| Engineering book | 5 |
| Teamwork | 5 |
| Overall presentation | 5 |

## Before and at the finals

What the page asks for besides the game, in our own words. Read on 2026-12-26. Rules like these can change every year, so read the page again before you apply. It names no last day for the application in the part about robotics.

### Before you build

- **Team.** One to three students. Nobody can be in two teams. Each of you is 13 to 18 years old and has not started at a university when the finals begin.
- **One robot for each team.** Two teams cannot share one.
- **Several teams of one school.** Their robots must be clearly different: in design, in construction, in what they can do or in how the problem is solved. Another colour or another program is not enough. Each team shows the difference in its application and in its video.
- **Kits.** The page names REV, TETRIX, VEX and goBilda. Self-built robots with motors of a similar power are allowed too, up to 12 V. Write to the organisers before you build with any other kit, with its name and the data of its motors. One answer on the page names only REV, TETRIX and VEX as free, so ask about goBilda as well.

### The application

- One application for each robot.
- **A video** of up to 3 minutes, in English, on YouTube. Everybody who has the link must be able to watch it. It presents the team and says what each of you did, and it shows the robot at work on the task.
- The robot does not have to be finished on that day. But you need one that can be filmed: an early version that shows your plan for the game.

### At the finals

- The **project number** stands on two sides of the robot.
- One half of the day is for the games, the other one for the judges. Be at your desk 30 minutes before each half begins. Then the doors close, and a team that comes later is out of the competition.
- You play 4 or 5 games, about one every 20 to 30 minutes. There is no fixed time to set up the robot in between.
- **A game that you miss counts zero.** Nobody repeats it. Stay at your desk when you do not play.
- Each judge listens for up to 5 minutes. Then you answer questions for 3 or 4 minutes. Only the students who present are in the room. Posters are not allowed.
- Plan to bring your own batteries, with some to spare. Each one has 12 V at most.
- **The engineering book** shows how you got there: why you chose this design, drawings, experiments, photos of each stage, the plan of the program and its code, how the parts are connected, and a list of all parts.

The page does not say whether teams change sides between two games.

## When a rule changes

The organisers may change a number or answer an open question. This is the way of such a change through the simulator, with P-LOOSE as the example.

1. **The number.** The points of a rule stand in `src/spec/rules.ts`, together with its title, its reason and its tip. `COUNTED` in the same file says what is charged: each time, each piece or each touch. The limits, such as `MAX_LOOSE` and `MAX_CARRIED`, stand on top of the file.
2. **The text.** Change the row in [the table above](#penalties), and the date at the top of this page. `tests/penalties.test.ts` compares the table with the code.
3. **The reading.** Does the change answer one of [our open questions](rule-interpretations.md), or ask a new one? Then change the row there. The questions that a player sees in the simulator are in `src/spec/readings.ts`.
4. **The referee.** When the rule counts at another moment, and not only costs something else, change `src/rules`. One test triggers the penalty. Another one comes close and does not.
5. **Everything that shows or counts it.** `git grep P-LOOSE` finds the places with the ID. Some sentences only say the number. `git grep -nE "costs 50|50 points"` finds most of them. Search for the name of a limit, too: `git grep MAX_LOOSE` finds the counters on the display, and `git grep P-FIELD` does not.
6. **The tests.** Run `npm test`. Take the new number for a test from the official text, and not from what the code says now.
7. **Measure again.** Matches are counted in points, and the bot plans with them. So measure the robots, the bot, the matches to judge and the tournament. The drills differ. Last 30 seconds counts points. In Ramp run and Nursery rush a penalty ends the run, so they change only with the moment of a penalty. Precision looks at no penalty. It asks `src/rules` which pieces stand, which are held and which touch a wall, and it changes when one of these answers does. [Publishing a release](../../.github/CONTRIBUTING.md#from-an-issue-to-a-release) has the order, and says when the best runs of the players start again.
8. **Tell it.** Write it into [the changelog](../changelog.md), and look at [the design](../design/simulator-design.md) and the README.

A rule has one price for every piece. If a cone ever costs more than a block, the simulator has no place for that yet: it would change `RuleInfo` in `src/spec/rules.ts`, the referee (`src/rules/event.ts`), the plan of the bot (`src/control/bot/plan.ts`), the signs and values of Last 30 seconds (`stakes.ts`, `seeded.ts` and `judge.ts`), every place in `src/ui` that shows a price, and the table above with its test.

## Official documents

- [Field plan with measurements](https://geniuscountries.s3.us-east-2.amazonaws.com/Robotics_FieldMeasures.pdf)
- [Layout poster](https://geniuscountries.s3.us-east-2.amazonaws.com/Robotics_Layout.pdf)
- [Tree building poster](https://geniuscountries.s3.us-east-2.amazonaws.com/Robotics_Game.pdf)
- [Rules and penalties poster](https://geniuscountries.s3.us-east-2.amazonaws.com/Robotics_Rules.pdf)
- [Finalist Guide](https://geniuscountries.s3.us-east-2.amazonaws.com/GENIUS_FINALIST_Guide.pdf), for all disciplines. For robotics it says two things that the page does not: the sockets have 110 V only, so check your chargers, and there are two practice fields, which you use in turns of 15 minutes. It can change every year, so read it again before you travel.
