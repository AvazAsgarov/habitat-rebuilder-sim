# Changelog

All notable changes, newest first. Versions follow [the phases](design/simulator-design.md#phases).

## 0.4.0 Training ground, not released yet

Short drills that train one skill and show it as one number.

**New**

- Precision placement: build a tree beside a finished one in the same container. Rulers show the room to the walls and to the other tree in millimetres, before you let go and after. A touch is worth 0.
- Ramp run: take the full load over the bumper to a line in the planting area and back, as fast as you can. A lost piece, a penalty or a short cut does not count.
- One to three stars for every drill and robot. They come from runs of the automatic driver: a learner reaches one, and three need practice.

**For contributors**

- A drill is a mode with a judge. `npm run measure` plays all drills too and writes what earns the stars.
- The way of a robot can be packed into short text and shown again, for the ghost of an earlier run.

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
