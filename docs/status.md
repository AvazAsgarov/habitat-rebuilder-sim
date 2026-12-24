# Status

Updated: 2026-12-24. Read this first; [AGENTS.md](../AGENTS.md) says how to work here.

**Phase 2 (v0.2, choose your robot) is almost finished.** Until it is released, [the public page](https://avazasgarov.github.io/habitat-rebuilder-sim/) shows v0.1. The next phase is 3, the opponent. [The milestones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones) show the open issues of every phase.

## Still missing for v0.2

- **One test fails:** when Roller Tube comes down on the edge of a block, the robot is pushed 35 mm away. Up to 20 mm would be fine ([#1](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/1)).
- The referee is wrong or unfair in eight situations ([#19](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/19)).
- The screen to choose a robot, with a best score for each ([#3](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/3)), the measured numbers ([#4](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/4)) and the final look of the two new robots ([#2](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/2)) are being built on their own branches.

## What works

| Part | State |
|---|---|
| Field, pieces, bumper, containers | Official sizes, checked by tests |
| Three robots: Class Bot Plus, Tree Lifter, Roller Tube | The same tests run for all of them: cross the bumper with a full load, turn fast with it, build a whole tree in a container and a second one beside it |
| Referee | Every rule has a test that triggers it and one that comes close |
| Solo match, free practice | Complete, with countdown, pause, result and your best score |
| Speed | 60 pictures per second at 1920 x 1080 on an Intel Core Ultra 7 laptop with integrated graphics, measured with v0.1 |

## Known gaps

**In the physics**

- Friction and foam are estimates. They need a measurement with real pieces on a real mat.
- The current of the motors is computed, but the fuse never blows and the battery never gets weak.
- P-HIT, robots touching, is built and tested, but no second robot is on the field before phase 3. The warning after repeated hits belongs to phase 3 too.

**In the bot**

- It cannot pick up a piece that has fallen over. On its own side such a piece costs points until the end.
- A robot that pushes it all the time can hold it against a wall for more than a minute. The bot does not push back: that would be a hit of its own. It asks for a rescue at most once a minute.
- A robot that rams it at the start can shove four pieces onto its side before it has moved. That cost it 300 points in 1 of 48 tries.

**On the screen**

- In the "behind" camera the arm hides part of a container when the robot stands close to it.
- The hall around the field is plain. Its final look belongs to phase 8.
- Holding the right Shift key for 8 seconds can open a Windows question about Filter Keys. The left one does not.

**On other computers**

- Tried in Chrome only. Firefox, Safari and slower laptops are untested.
- Without a graphics card the picture is slow, and the match then runs in slow motion. The keys still react at once.
- Phones and tablets cannot play yet: there are no touch controls.

## Next: phase 3, the opponent

A full match against a bot with three levels, with animated scores and a result for both teams. What was decided and how it will be tested is in the plan in [docs/plans](plans).
