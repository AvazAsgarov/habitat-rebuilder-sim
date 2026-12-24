# Changelog

All notable changes, newest first. Versions follow [the phases](design/simulator-design.md#phases).

## 0.3.0 The opponent, not released yet

**New**

- Robot speed: calm, normal or full. Easy starts with calm, Medium and Hard with normal. [What the three do](design/physics-notes.md#how-the-robot-follows-the-keys).

**Changed**

- The robot gets over the bumper in slow mode and with short taps. Before, it stood still in front of it.
- At calm and normal speed a short tap is a small step, and a turn stops when you let go of the key.

## 0.2.0 Choose your robot, not released yet

Three robots instead of one, and numbers to compare them.

**New**

- Tree Lifter: a lift that stays level and a tall claw. It stacks a whole tree in the nursery and brings it in one trip.
- Roller Tube: the same lift with an upright tube. It comes down over a cone and two blocks, two rollers pull them in, and it sets them down as a tree.
- A screen to choose the robot: it turns in the light, and the numbers of all three stand side by side.
- Measured results for every robot: points and trees in a match, seconds, trips and keys for one tree, and how exactly you have to aim. An automatic driver plays the matches, once without mistakes and once like a learner.
- A best score for each robot in every mode, and every saved result says which robot it was.

**Changed**

- The key help shows what each key does on the chosen robot, and leaves out keys that do nothing.
- On the Hard level every robot is moved by hand, joint by joint, down to the rollers of Roller Tube.
- A piece caught between two parts of a robot no longer pushes that robot across the field.

**For contributors**

- A new robot is a data file: its parts, its keys and its way to a finished tree. The tests for all robots then run by themselves.
- Forms for issues, a template for pull requests, and [one page](../.github/CONTRIBUTING.md#from-an-issue-to-a-release) about the way from an issue to a release.
- [The robots](robots/robots.md) explains sizes, motors and natural limits of each robot, with our predictions next to the results. [All documents](README.md) now have an index, and a test checks every link between them.

## 0.1.0 The field, 2026-12-24

The first playable version.

- The Habitat Rebuilder field with its official sizes: planting area, containers, bumper, Shared Nursery with 24 blocks and 12 cones.
- Real physics: motors, wheels that grip, foam pieces held by friction, stacks that can fall.
- First robot, Class Bot Plus: one arm, a wrist and a claw, built from REV kit parts.
- Solo match of 3 minutes with the full scoring, and free practice without a clock.
- A referee for all penalties of a single robot, with a reason and points for each, and a rescue that costs what it costs in the real match.
- Three levels of help, four cameras, four picture qualities.
- Results and settings are kept in the browser.
