# The three robots

Three designs a beginner team could build from the [REV kit](rev-kit.md). They exist so students can compare ideas before cutting metal. The numbers below are design inputs. **Which robot is faster or easier is a prediction until the simulator has measured it**, and robots are not tuned to make a prediction come true.

## Shared chassis

| Item | Value |
|---|---|
| Layout | Extrusion Chain Drivetrain: 4 driven wheels, frame above the axles |
| Wheels | 90 mm: two grip wheels in front, two omni wheels behind |
| Wheelbase | 273 mm |
| Underside | 53.5 mm above the floor |
| Drive | one HD Hex motor per side, 18.93:1 |
| Frame | side rails shortened to about 380 mm, so the robot with its mechanism folded starts inside the 508 mm cube |
| Mass | about 6 kg with mechanism, hub and battery (estimate) |

**Why omni wheels behind?** Four grip wheels drag each other sideways when the robot turns. In the simulator a short tap on the turn key then did nothing, and a slightly longer one turned the robot 15 degrees at once. With two omni wheels behind, the robot turns around its front axle, close to the claw, and answers small taps with small turns. Both kinds of wheel are in the kit, so a real team can try the same comparison.

On the bumper this chassis has about 11 mm to spare by a simple 2D check. Anything fixed under the frame between the wheels should stay above 50 mm.

## Class Bot Plus

| Item | Value |
|---|---|
| Idea | One arm that swings over the robot's front, a wrist that keeps the claw level, a two-finger claw |
| Arm | Core Hex motor, 45T to 125T gears: 270 deg/s free, about 8 N.m stall |
| Wrist | one servo |
| Claw | one servo, two fingers geared together |
| Motors and servos | 3 motors, 2 servos |
| Pieces per trip | 1 |
| Prediction | easiest to understand and drive, most trips |

Measured in the simulator on 2026-12-24:

| What | Result |
|---|---|
| Top speed | 1.49 m/s |
| Turning with the key held | about 195 deg/s (the program limits it to half power) |
| A 0.1 s tap in slow mode | turns about 2 deg, or drives about 1 cm |
| Best possible solo match | 4 trees, 560 points with trees worth 140: a test program that presses the same keys as a student, but never hesitates, did it in 6 matches out of 6 |

## Tree Lifter

| Item | Value |
|---|---|
| Idea | A parallel four-bar lift keeps a tall claw level. The robot sets the cone on a block, slides down, grips the block, sets both on the second block, and carries the finished tree |
| Lift | HD Hex motor, 54.83:1 gearbox, then 45T to 125T: 236 deg/s free, about 12.8 N.m stall; 300 mm links, about 300 mm of travel |
| Claw | two servos on mirrored fingers, about 180 mm tall, with curved guides and soft grip pads |
| Motors and servos | 3 motors, 2 servos |
| Pieces per trip | up to 3, stacked |
| Prediction | fewest trips and only one placement, but every pickup needs exact driving |

## Roller Tube

| Item | Value |
|---|---|
| Idea | A soft roller at the front pulls blocks into an upright tube; a gate at the bottom releases them over the container |
| Roller | Core Hex motor |
| Tube lift | HD Hex motor, 54.83:1 gearbox |
| Gate and pusher | two servos, the third is a spare |
| Motors and servos | 4 motors, 2-3 servos: all four motor ports of one Control Hub |
| Pieces per trip | up to 3 |
| Prediction | fastest to collect blocks, but it can knock cones over and the order in the tube is fixed |

## Shared limits

- Servos run at 5 V from the Control Hub: about 1.1 N.m and 0.165 s per 60 degrees (estimate).
- The claw's closing force is limited so it does not dent foam: at most about 3 N per finger.
- Everything together may draw at most 20 A for long; the fuse is simulated as a warning, then a short power loss.

Each robot gets its exact shapes and joint positions when its phase is built, and this page is updated with the measured results.
