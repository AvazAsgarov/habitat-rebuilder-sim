# The REV kit: numbers behind the simulated robots

The robots in the simulator are built only from parts of the **REV DUO FTC Starter Kit V3.1** ([REV-45-3529](https://www.revrobotics.com/rev-45-3529/)), plus the control system REV sells separately ([DUO Control Bundle](https://www.revrobotics.com/rev-35-2709/): Control Hub, Driver Hub, gamepad, switch). Collected on 2026-12-24.

Labels: `REV` = REV product page, docs or drawing. `computed` = arithmetic from REV values. `estimate` = engineering judgement, to be replaced by weighing or measuring.

## Motors and servos

| Part | In the kit | Free speed | Stall torque | Stall current | Encoder | Mass | Source |
|---|---|---|---|---|---|---|---|
| HD Hex motor (bare) | 3 | 6000 rpm | 0.105 N.m | 8.5 A | 28 counts/rev | 234 g | [REV](https://www.revrobotics.com/rev-41-1291/) |
| HD Hex with "20:1" gearbox (18.93) | | 317 rpm | 1.98 N.m | 8.5 A | 530 counts/rev | 405 g | REV |
| HD Hex with "60:1" gearbox (54.83) | | 109.5 rpm | 5.75 N.m | 8.5 A | 1535 counts/rev | 442 g | REV |
| Core Hex motor | 1 | 125 rpm | 3.2 N.m | 4.4 A | 288 counts/rev | 198 g | [REV](https://www.revrobotics.com/rev-41-1300/) |
| Smart Robot Servo | 3 | 0.13-0.14 s per 60 deg | 1.32 N.m | 2 A | | 58-62 g | [REV](https://docs.revrobotics.com/rev-crossover-products/servo/srs), at 6 V |

**What is a newton metre (N.m)?** The unit of turning force, which engineers call torque. With 1 N.m a motor can hold about 1 kg at the end of a bar that is 10 cm long. *Free speed* is how fast a motor turns when nothing holds it back. *Stall torque* is its turning force when it is held still. In between, the faster it turns, the less force is left.

The Control Hub feeds servos 5 V, so the simulator uses 1.1 N.m and 0.165 s per 60 deg (estimate, linear scaling).

UltraPlanetary cartridges, nominal and real ratio: 3:1 = 2.89, 4:1 = 3.61, 5:1 = 5.23 ([REV](https://docs.revrobotics.com/rev-crossover-products/ultraplanetary/cartridge-details)). Each HD Hex set has one of each.

## Wheels

| Wheel | In the kit | Diameter | Width | Mass |
|---|---|---|---|---|
| Grip | 4 | 90 mm | 25 mm | 88 g |
| Traction | 2 | 90 mm | 15 mm | 53.5 g |
| Omni | 2 | 90 mm | 15 mm | 65.5 g |

REV publishes no friction figures. The simulator uses 0.9 on foam tile (estimate, range 0.6-1.1).

## Power and control

| Item | Value |
|---|---|
| Slim battery | 12 V, 3 Ah, 567 g, 20 A fuse ([REV](https://www.revrobotics.com/rev-31-1302/)) |
| Control Hub | 143 x 103 x 29.5 mm, 4 motor ports, 6 servo ports ([REV](https://www.revrobotics.com/rev-31-1595/)) |

Two stalled drive motors draw 17 A and a third brings it to 25.5 A, enough to blow the 20 A fuse in a long stall.

## What a robot from this kit can do

Two HD Hex drive motors at 20:1 on 90 mm wheels, robot mass about 6 kg (estimate, range 5-8).

| Quantity | Value | Basis |
|---|---|---|
| Top speed if nothing slowed the robot down | 1.49 m/s | computed |
| Top speed in the simulator, reached after about 1 second | 1.43 m/s | simulated |
| Top speed of a real robot | 1.2-1.3 m/s | estimate: chain and axles drag, and the simulator leaves that out |
| Acceleration for a beginner | 3-4 m/s2 | estimate |
| Turn rate in place, grip wheels in front and omni wheels behind | [5.2 to 5.6 rad/s](../design/physics-notes.md#how-fast-the-robots-are) at full power | simulated |
| Speed up a 30 deg slope at 6 kg | 0.9 m/s | computed |
| Wheel friction needed for a 30 deg slope | 0.58 | computed; the 13 mm toe needs more for a moment |

## What drives the arms, lifts and rollers

| Mechanism | Drive | Free speed | Most torque | What the program allows |
|---|---|---|---|---|
| Arm of Class Bot Plus | Core Hex motor, 45T to 125T gears | 45 rpm | 8.0 N.m | 17 rpm with full strength |
| Lift of Tree Lifter and Roller Tube | HD Hex motor, 3:1, 4:1 and 5:1 cartridges, 45T to 125T gears | 39 rpm | 12.8 N.m | 17 rpm; downwards 0.3 N.m, so that it does not push the robot off its front wheels |
| Each roller of Roller Tube | one Core Hex motor for both | 125 rpm | 1.6 N.m | 95 rpm and 0.1 N.m, which is 8 N at the edge |
| Claw of Tree Lifter | one servo per side | | 1.1 N.m | 3 N per side, shared by two fingers |
| Roller arms | a rubber band closes, a servo opens | | 1.1 N.m | 1.5 N per roller |

Computed from the values above. Gears rub, so a part of the force gets lost: 10 % behind the motor of the arm, 14 % behind the motors of the wheels and 20 % behind the motor of the lift. These three numbers are estimates, until somebody measures them.

## What a crash can break

| Part | What is known | What the simulator does with it |
|---|---|---|
| Smart Robot Servo | Its gears are made of brass. A shock load can damage them, and [REV sells new ones](https://docs.revrobotics.com/rev-crossover-products/servo/srs/srs-v1-gear-replacement). The kit has 3 servos and our robots use 2, so there is one to spare | strips after a hard hit on the hand |
| #25 chain | A steel chain of this size may pull 0.62 kN all the time and tears at 3.5 kN or more ([Tsubaki](https://catalog.tsubaki.ca/viewitems/rs25-through-rs240-chains/rs25-roller-chains)). It has to go [half round a sprocket](https://docs.revrobotics.com/duo-build/motion/sprockets-and-chain) and must be tight | jumps off after a hard hit on the drive base |

At which blow they fail is an estimate. [The physics notes](../design/physics-notes.md#what-a-hard-hit-breaks) say how we came to it.

## Shapes of the parts

The robots are drawn with the real sizes of these parts, so a team can compare them with the ones in its box.

| Part | Size | Source |
|---|---|---|
| [Extrusion](https://docs.revrobotics.com/duo-build/structure/intro/15mm-extrusion) | 15 x 15 mm, a slot for M3 screws in each side, five holes of 2.5 mm in the end. The kit has no caps for it | REV |
| Plastic gears | Module 0.75: a gear with 125 teeth is 93.75 mm wide where the teeth meet, one with 45 teeth 33.75 mm. All are 15 mm thick | REV |
| Bearings and shaft collars | Black plastic bearings with a 5 mm hexagon, bare steel collars | REV |
| Distance between the shafts of a 45 and a 125 tooth gear | 63.75 mm | computed |

## The bumper decides the chassis

With the bumper's profile measured from the product photo (13 mm toe, 30 deg slope, 114 mm flat top, see [materials.md](../competition/materials.md)), a simple 2D check gives:

| Chassis | Underside above the floor | Clearance over the bumper |
|---|---|---|
| [Channel Drivetrain](https://docs.revrobotics.com/duo-build/channel-drivetrain-build-guide), 6 wheels, as REV builds it | 22.5 mm | **-6 mm: it hits** |
| Channel Drivetrain, rails cut to 360 mm | 22.5 mm | +5 mm: it passes |
| [Extrusion Chain Drivetrain](https://docs.revrobotics.com/duo-build/ftc-starter-kit-chain-drivetrain), 4 wheels, frame above the axles | 53.5 mm | **+11 mm: it passes** |

For the high chassis, anything between the wheels has to stay above about 42 mm to pass at all; 50 mm leaves a sensible margin.

## Reference robots by REV

- [Class Bot V2](https://docs.revrobotics.com/duo-build/ftc-starter-kit-class-bot): 4 wheels, one arm, one claw. The simplest arm robot.
- [2024-25 Starter Bot](https://revrobotics.com/content/docs/2024-25_REV_DUO_FTC_Starter_Bot-Build_Guide.pdf): 6 wheels, arm, wrist and claw. The closest to picking up and placing.

## Programming, for the later code mode

FTC SDK 12.0 was [released on 2026-09-12](https://github.com/FIRST-Tech-Challenge/FtcRobotController/releases/tag/v12.0). The usual names to mirror: `LinearOpMode`, `waitForStart()`, `opModeIsActive()`, `hardwareMap.get(DcMotor.class, "left_drive")`, `setPower()`, `setTargetPosition()`, `Servo.setPosition()`, `telemetry.addData()`. The common driving scheme is left stick for drive and right stick for turn.
