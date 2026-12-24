# Status

Updated: 2026-12-24. Read this first; [AGENTS.md](../AGENTS.md) says how to work here.

**Phase 2 (v0.2, choose your robot) is finished** and released. [The public page](https://avazasgarov.github.io/habitat-rebuilder-sim/) shows it. Phase 3, the opponent, is being built on the branch `v0.3`. [The milestones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones) show the open issues of every phase.

## What works

| Part | State |
|---|---|
| Field, pieces, bumper, containers | Official sizes, checked by tests |
| Three robots: Class Bot Plus, Tree Lifter, Roller Tube | The same tests run for all of them: cross the bumper with a full load, turn fast with it, build a whole tree in a container and a second one beside it |
| Choosing a robot | A page for each robot, and one that compares them with numbers an automatic driver measured |
| Referee | Every rule has a test that triggers it and one that comes close. Reviewed three times by someone who did not write it |
| Solo match, free practice | Complete, with countdown, pause, result and your best score for each robot |
| Speed | On an Intel Core Ultra 7 laptop with integrated graphics, at 1920 x 1080 and high quality, one picture takes 14 to 16 ms. 60 pictures per second allow 16.7 ms, so Roller Tube is close to the limit |

## Known gaps

**In the physics**

- Friction and foam are estimates. They need a measurement with real pieces on a real mat.
- The current of the motors is computed, but the fuse never blows and the battery never gets weak.
- Foam that lies in front of a robot brakes it too hard ([#20](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/20)).
- Tree Lifter sometimes loses its load on the way, most likely at the bumper. The drive test with a full load passes, but in whole matches it still happens.
- No second robot is on the field before phase 3. The rules for it are built, three gaps are known ([#27](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/27)).

**In the rules**

- A push through one piece between two robots is seen. A push through two pieces in a row is not, so the pusher pays nothing. The pushed robot pays nothing either.
- The robot that did not start a meeting may push itself free. The referee cannot see when it is free, so it may push too far until the two were apart for half a second.

**In the bot**

- It cannot pick up a piece that has fallen over. On its own side such a piece costs points until the end.
- A robot that pushes it all the time can hold it against a wall for more than a minute. The bot does not push back: that would be a hit of its own. It asks for a rescue at most once a minute.
- A robot that rams it at the start can shove four pieces onto its side before it has moved. That cost it 300 points in 1 of 48 tries.

**On the screen**

- In the "behind" camera the arm hides part of a container when the robot stands close to it.
- The small orange gears of the servos stand still while the racks move, on all three robots. The gears of the arm and the lift turn ([#26](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/26)).
- The hall around the field is plain. Its final look belongs to phase 8.
- Holding the right Shift key for 8 seconds can open a Windows question about Filter Keys. The left one does not.

**On other computers**

- Tried in Chrome only. Firefox, Safari and slower laptops are untested.
- Without a graphics card the picture is slow, and the match then runs in slow motion. The keys still react at once.
- Phones and tablets cannot play yet: there are no touch controls.

## Next: phase 3, the opponent

A full match against a bot with three levels, with animated scores and a result for both teams. What was decided and how it will be tested is in the plan in [docs/plans](plans).
