# Status

Updated: 2026-12-24. Read this first; [AGENTS.md](AGENTS.md) says how to work here.

**Phase 2 (v0.2, choose your robot) is finished.** Play it at <https://avazasgarov.github.io/habitat-rebuilder-sim/>. The next phase is 3, the opponent. [The milestones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones) show the open issues of every phase.

## What works

| Part | State |
|---|---|
| Field, pieces, bumper, containers | Official sizes, checked by tests |
| Three robots: Class Bot Plus, Tree Lifter, Roller Tube | Each one crosses the bumper with its full load and builds a whole tree in a container. The same tests run for all of them |
| Choosing a robot | A screen with the measured numbers of all three. `npm run measure` writes them |
| Referee | Every rule has a test that triggers it and one that comes close |
| Solo match, free practice | Complete, with countdown, pause, result and a best score for each robot |
| Speed | 60 pictures per second at 1920 x 1080 on an Intel Core Ultra 7 laptop with integrated graphics, measured with v0.1 |

## Known gaps

**In the physics**

- Friction and foam are estimates. They need a measurement with real pieces on a real mat.
- Roller Tube often fails to set a second tree into the same container: its open rollers need more room than there is. That may be true for a real one too, see [its limits](docs/robots/robots.md#roller-tube).
- The current of the motors is computed, but the fuse never blows and the battery never gets weak.
- P-HIT, robots touching, is built and tested, but no second robot is on the field before phase 3. The warning after repeated hits belongs to phase 3 too.

**On the screen**

- In the "behind" camera the arm hides part of a container when the robot stands close to it.
- The hall around the field is plain. Its final look belongs to phase 8.
- Holding the right Shift key for 8 seconds can open a Windows question about Filter Keys. The left one does not.

**On other computers**

- Tried in Chrome only. Firefox, Safari and slower laptops are untested.
- Without a graphics card the picture is slow, and the match then runs in slow motion. The keys still react at once.
- Phones and tablets cannot play yet: there are no touch controls.

## Next: phase 3, the opponent

A full match against a bot with three levels, with animated scores and a result for both teams. What was decided and how it will be tested is in the plan in [docs/plans](docs/plans).
