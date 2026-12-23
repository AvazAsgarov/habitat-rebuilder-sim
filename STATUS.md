# Status

Updated: 2026-12-24. Read this first; [AGENTS.md](AGENTS.md) says how to work here.

**Phase 1 (v0.1, the field) is finished.** Play it at <https://avazasgarov.github.io/habitat-rebuilder-sim/>. The next phase is 2, choose your robot; nothing of it has been started.

## What works

| Part | State |
|---|---|
| Field, pieces, bumper, containers | Official sizes, checked by tests |
| Physics | All checks of the phase plan pass; about 60 ms of computing per simulated second |
| Class Bot Plus | Picks up, carries, crosses the bumper, builds trees |
| Referee | Every rule has a test that triggers it and one that comes close |
| Solo match, free practice | Complete, with countdown, pause, result and best score |
| Speed | 60 pictures per second at 1920 x 1080 on an Intel Core Ultra 7 laptop with integrated graphics |

## Known gaps

- Friction and foam are estimates. They need a measurement with real pieces on a real mat.
- P-HIT, robots touching, is built and tested, but no second robot is on the field before phase 3. The warning after repeated hits belongs to phase 3 too.
- In the "behind" camera the arm hides part of a container when the robot stands close to it.
- The hall around the field is plain. Its final look belongs to phase 8.
- Tried in Chrome only. Firefox, Safari and slower laptops are untested.
- Without a graphics card the picture is slow, and the match then runs in slow motion. The keys still react at once.
- Holding the right Shift key for 8 seconds can open a Windows question about Filter Keys. The left one does not.
- Phones and tablets cannot play yet: there are no touch controls.

## Next: phase 2, choose your robot

1. Build Tree Lifter and Roller Tube from [the robot descriptions](docs/robots/robots.md): one file in `src/robots`, one in `src/render/robots` each. The robot tests then run for them automatically.
2. A screen to swipe through the robots, with their measured numbers.
3. Measure trips and points for each, and replace the predictions in the documents.

The physics already runs straight lifts and rollers; `src/sim/any-robot.test.ts` has two made-up examples.
