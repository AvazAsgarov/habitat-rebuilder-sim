# Status

Updated: 2026-12-24. Read this first; [AGENTS.md](../AGENTS.md) says how to work here.

**Phase 3 (v0.3, the opponent) is built and in its last review.** All parts are joined on the branch `integrate/v0.3`; it goes to `v0.3` and `main` when every check is green and somebody has played it with all three robots. [The public page](https://avazasgarov.github.io/habitat-rebuilder-sim/) still shows version 0.2. [What is left for 0.3](#left-for-version-03) is below, and [the milestones](https://github.com/AvazAsgarov/habitat-rebuilder-sim/milestones) show the open issues of every phase.

## What works

| Part | State |
|---|---|
| Field, pieces, bumper, containers | Official sizes, checked by tests |
| Three robots: Class Bot Plus, Tree Lifter, Roller Tube | The same tests run for all of them: cross the bumper with a full load, turn fast with it, build a whole tree in a container and a second one beside it |
| Choosing a robot | A page for each robot, and one that compares them with numbers an automatic driver measured |
| Referee | Every rule has a test that triggers it and one that comes close. It judges two robots and who started a meeting. Reviewed four times by someone who did not write it |
| Solo match, free practice | Complete, with countdown, pause, result and your best score for each robot |
| Full match against a bot | Three levels, any of the three robots, a result for both teams and your record against each level |
| How the robot drives | Three speeds. The robot keeps its speed on the bumper, and a hint helps when it does not get across. [Reasons and numbers](design/physics-notes.md#how-the-robot-follows-the-keys) |
| Cameras | Four, with a calm walk from one to the next, and a free one in your hand |
| Speed | On an Intel Core Ultra 7 laptop with integrated graphics, at 1920 x 1080 and high quality, one picture takes 14 to 16 ms. 60 pictures per second allow 16.7 ms, so Roller Tube is close to the limit |

## Known gaps

**In the physics**

- Friction and foam are estimates. They need a measurement with real pieces on a real mat.
- The chains hang lower than the bumper is high, and the simulator lets them pass through it. [A real robot needs a guard there](robots/robots.md#the-shared-chassis).
- The current of the motors is computed, but the fuse never blows and the battery never gets weak.
- Foam does not dent. A robot that drives onto a fallen cone climbs it as if it was stone ([#52](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/52)).
- Standing cones still brake a robot a little too much ([#20](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/20)).
- Tree Lifter sometimes loses its load on the way, most likely at the bumper. The drive test with a full load passes, but in whole matches it still happens.
- Nothing on a robot breaks in a crash yet ([#53](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/53)).

**In the rules**

- A push through one piece between two robots is seen. A push through two pieces in a row is not, so the pusher pays nothing. The pushed robot pays nothing either.
- The robot that did not start a meeting may push itself free. The referee cannot see when it is free, so it may push too far until the two were apart for half a second.

**In the drills**

- The match display still shows points, the field shows no lines and no rulers, and the best run is not kept. [The plan](plans/2026-12-24-phase-4-training-ground.md#where-it-stands) has the list.
- Tree Lifter and Roller Tube set down a whole tree at once, so a lucky try can come close to three stars in Precision. The learner never got them in 8 runs with each robot, but was only 1 mm away with these two.
- The stars are measured at the calm speed. At Normal or Full the stars of the ramp run are easier to get.
- The stars come from an automatic learner, and no real beginner has tried them yet. In the ramp run it drives straighter than a beginner does, so the first star may be too hard.

**On the screen**

- In the "behind" camera the arm hides part of a container when the robot stands close to it.
- The small orange gears of the servos stand still while the racks move, on all three robots. The gears of the arm and the lift turn ([#26](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/26)).
- The hall around the field is empty: no people, no tables, no other teams. Its final look belongs to phase 8.
- Holding the right Shift key for 8 seconds can open a Windows question about Filter Keys. The left one does not.

**On other computers**

- Tried in Chrome only. Firefox, Safari and slower laptops are untested.
- Without a graphics card the picture is slow, and the match then runs in slow motion. The keys still react at once.
- Phones and tablets cannot play yet: there are no touch controls.

## Left for version 0.3

1. The findings of the last review: menu, match display, result page and the way the robot drives.
2. New measurements for all robots and for the three levels of the bot, because the physics changed (`npm run measure`, `npm run measure:bot`).
3. A whole match in a browser with every robot.
4. The films and pictures of the README with the new look.
5. Merge into `v0.3` and `main`, release, public page.

## Next: phase 4, the training ground

Short drills with stars, and foam that dents. Two drills, Precision and Ramp run, can be played on the branch `v0.4-drills`. [The plan](plans/2026-12-24-phase-4-training-ground.md#where-it-stands) says what works, what is missing and in which order to go on.
