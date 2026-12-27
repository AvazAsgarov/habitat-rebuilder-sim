# Physics notes

How the physics works today, and every place where it differs from reality on purpose. [How we found it out](#how-we-found-it-out) stands below: you need that part only when you want to check or change something.

- **Real pushes.** Motors turn wheels, wheels grip the floor, and friction alone holds a piece in a claw.
- **Always the same step.** The physics takes 120 steps a second, however fast the pictures come.
- **Light foam needs help.** A robot weighs over a thousand times as much as a piece, and that is too much for the engine. So [a piece at a robot counts as heavier](#how-heavy-is-a-piece-at-a-robot).
- **A program drives with you.** It stands [between your keys and the motors](#how-the-robot-follows-the-keys), as on a real robot.
- **What we do not know,** we say. Friction, foam and [the limits of a crash](#what-a-hard-hit-breaks) are estimates until somebody measures the real parts.

## Engine: Jolt

[jolt-physics](https://www.npmjs.com/package/jolt-physics) 1.1.2, MIT licence, single-threaded WebAssembly, running in a Web Worker.

[Of three engines](#three-engines) it was the only one that passed every test, and the only one that lets us correct single contacts, which the very light foam pieces need. It sits behind one adapter, `src/sim/jolt`, so it can be exchanged.

**The bumper, with its measured profile and a 6 kg robot on real turning wheels:** with the frame 53.5 mm above the floor the robot always crosses and never touches. At 35 mm it scrapes, and at quarter speed it gets stuck on its belly. Nobody programmed that; it follows from the shapes.

## Settings that work

| Setting | Value |
|---|---|
| Step | 120 per second; 240 as a quality option. Never tied to the frame rate |
| Solver iterations | 20 velocity, 4 position; 80 velocity for everything connected with a piece in a claw, and 255 with a hand or an arm at something hard. [Why so many](#the-bars-of-a-lift) |
| Penetration slop, convex radius | 0.5 mm, 1 mm (the defaults, 20 mm and 50 mm, are for metre-sized objects) |
| Motor | straight torque curve: torque limit = stall / free speed x speed error, capped at stall |
| Wheels | one motor for each side, with a chain to each of its two wheels. So they always turn alike, and the wheel with the better grip gets what the other one cannot use. [A hard hit](#what-a-hard-hit-breaks) can take a chain off |
| Rotor of a drive motor | 0.000005 kg.m2 in the motor. Behind the gears it counts 358 times as much, so the robot starts and stops as if it was 1.8 kg heavier. The maker does not publish it: this is an estimate from the size and weight of the motor. Without it a wheel jumps between standing and spinning when it slips, and that shook pieces out of the claw |
| Claw | position motors. All fingers are steered to their shared middle like a geared pair, and each one presses with its own limited force |
| Lift | the two bars and the hand are three joints. Only the lower bar has a motor. A spring without a motor keeps the upper bar beside it, and another one keeps the hand level. They stand in for the closed frame of a real four-bar. [Why no motor](#the-bars-of-a-lift) |
| Lift going down | the program presses with 0.3 N.m at most, plus the weight of the lift. Upwards it has its full strength |
| Rollers | motors without an end position. The program limits each one to 0.1 N.m, which is 8 N at its edge |

### Why a held piece stays where it is

A foam block weighs 2 g, the parts that hold it 40 g and more. Three things made such a piece creep, turn or fall out, and each has its own cure:

| Cause | Cure |
|---|---|
| With 20 rounds the solver stops a little early in every step. That adds up to 1 mm per second | 80 rounds for a piece in a claw |
| The engine keeps contact points from step to step. On a round piece they turn along and push it | New contact points in every step for held pieces |
| For friction the engine compares two points, one on each body, a few millimetres apart. When both bodies turn, their speeds differ although nothing slides | The difference is worked out and handed to the engine |

### The bars of a lift

A robot at a wall must not get back more energy than it brought. The motors of the wheels and of the lift may add something. Everything else can only take.

So the upper bar and the hand have no motor that makes them follow. They hang on springs. A spring gives back what somebody put in, and part of it is lost. A real bar has no motor either. [A test](../../src/sim/energy.test.ts) keeps this book for every robot: none gets back more than 0.01 J at a wall or a container, and 0.09 J at the bumper.

**A light hand has to stop a heavy robot** when it meets the bumper. The engine solves such a push in rounds, and with too few of them the robot goes back three times as fast as it should. Two things cure it:

- Everything connected with a hand at something hard is solved in 255 rounds. The engine allows no more.
- The hand of a lift gets 0.001 kg.m2 on top, against tipping. **This is a help for the solver and nothing that a real hand has.** You cannot see it: the hand tips only together with the frame, and that has about sixty times as much.

**What is an estimate here.** Nobody has measured any of it on a real lift:

- How far the bars bend: 200 N.m for a whole radian, so 100 N at the lowest point of the hand turn it by 6 degrees. That is for thin aluminium and plastic brackets.
- How soon they stop swinging: a bar that bends at 1 radian a second is held back as much as one that is bent by 0.05 radians.
- **The rotor of the lift motor is missing.** Behind the gears it would count about as much as 0.12 kg.m2 on the lower bar. The lift would start 0.02 s later, and against a blow from below a real hand would hold as if it were 1.6 kg heavier.

## Differences from reality, on purpose

| What | Why | Effect |
|---|---|---|
| A foam piece at a robot counts as heavier than it is: 0.25 kg where the robot stands on it, 0.013 kg where the robot pushes it sideways, and 2 kg where it pushes the piece against a wall, the side of the bumper or another robot. [How we count](#how-heavy-is-a-piece-at-a-robot) | A robot thousands of times heavier would otherwise push it through the mat or the wall. Nothing sinks into the mat from a push sideways, so a smaller number is enough there | Driving over a block lifts the robot, as it should. A piece in the claw keeps its real mass. On the floor a piece presses with its own weight only |
| When several parts of one robot touch a piece, it counts alike for all of them | With two numbers for one piece the forces no longer fit together, and the robot pushes itself | None that a player can see |
| Standing cones sometimes brake a robot too much, because of the row above | With their real mass, pieces sank into the mat or shot away | One cone takes 0.1 to 0.2 % of the speed. Twelve in one block take 4 to 5 % on average, where real ones would take about 1 %. When a cone falls under the frame, the wheels lose grip: in the worst try five cones took 55 % |
| The frame is open between its bars, as on the real robot. Above the bars everything is one box | The parts up there have many small gaps, and a shape for each would cost too much computing time | A cone can stand between two bars, but only as deep as the bars are thick |
| Only the frame and the wheels dent foam | A claw presses with little force and would leave a mark of a few tenths of a millimetre | See [Foam gives way](#foam-gives-way) |
| An omni wheel is two bodies: a tread that only meets the floor and slides along its axle, and a hub that meets pieces and walls | The engine knows friction in all directions only | The tread is put back on its axle after every step. Its rollers drag with 4 % of the weight (estimate). The hub has a second motor that makes it follow the tread. It is always one step late and brakes a little: robots reach 1.43 m/s instead of the 1.49 m/s of the free motor |
| Each wheel has a guard of almost the same size that belongs to the frame. Only walls, containers and other robots touch it | Wheels weigh a fiftieth of the robot. A wall that stops only the wheel cannot stop the robot within one step | A tail that swings against a wall goes 3 mm into it at most |
| A turning robot and what it holds are shifted along their curved path | The engine moves everything straight ahead for one step | Without it a held cone creeps out of the claw after a few turns |
| Lying pieces roll with a resistance of 20 rad/s2 | The engine has no rolling resistance | A fallen cone stops instead of rolling around for the whole match |
| Walls, mat and containers are thicker on the side nobody sees | A fast piece could jump through a thin wall within one step | None that a player can see |
| No part of a robot moves faster than 5 m/s, and only wheels and rollers turn faster than 40 rad/s | A last net, for the moments in which the engine gets a push wrong | None in normal play: [robots drive](#how-fast-the-robots-are) at up to 1.7 m/s |
| Pieces are never faster than 8 m/s | Foam this light cannot fall faster through air | None in normal play |
| Each wheel has 1 mm of springy travel | Stands in for soft tyres and the foam mat | Without it the robot turns at less than half the right speed |
| Chains, gears, motors and servos are simple boxes and discs | Their real shapes would cost too much computing time | A box can stop a piece up to 1 cm before it reaches the drawn part, and a loose wire can still touch one |
| Chains and bearings below the frame pass through the bumper | They hang 3 cm above the mat, and the bumper is 5 cm high. When they could touch it, Class Bot Plus got stuck in 10 of 24 slow tries | On a slanted way over the bumper the picture shows a chain up to 15 mm inside it. **A real robot like this needs a guard for its chains, or it can hang on the bumper** |
| Chains and axles are nearly smooth for foam | They run along with the wheels and carry a piece on. Our shapes for them stand still and would brake on it | With three to five loose pieces at the foot of the bumper, robots stopped for a second or more in 129 of 1,776 tries |
| Containers are 4.9 in high and the bumper is 245 x 50 mm; the official text says 4.75 in and 10 x 2 in | These are the sizes of the products that the official page links to | The container rim is 4 mm higher, the bumper 9 mm narrower and 1 mm lower than in the text |
| The mat gives way by 1 mm under a wheel, and not at all under a piece | Too costly to simulate | A cone under a robot stands a little too high, by less than a millimetre |
| No other air drag | Small at these speeds | Falling and thrown pieces behave slightly too lively |
| A contact that would push a piece or a robot through the thing it touches is left out for one step | About once in 100,000 contacts the engine takes the opposite direction, and a cone that fell over went through the mat | None that a player can see. [More](#when-the-engine-goes-wrong) |
| The mat can only push up | The same fault could push the claw of a fallen robot down into the mat | None that a player can see |
| A piece that gets out of the field is put back at the nearest free place. A fallen cone stays fallen | Nobody can fetch it during a match | Rare. The simulator counts how often it happens |
| No fuse, no weak battery, no drag in chain and axles | Their values are not known for this kit | A real robot is a little slower, and long pushing can blow its fuse |

## How heavy is a piece at a robot?

The engine solves all pushes of a step in rounds. It gets lost when a robot of 6 kg stands on a cone of 4 g: the cone sinks into the mat. So a piece at a robot counts as heavier. Six rules keep that honest:

1. **One mass for everything.** The piece counts the same against the robot, the floor and other pieces. Otherwise the robot feels the friction of the foam many times too strong, and twelve standing cones stop it.
2. **On the floor only its own weight.** The heavy piece is pulled down with its real 2 to 4 g, so its friction stays as small as it is.
3. **Heavy only with something behind it.** A piece counts 2 kg when it cannot give way: between the robot and a wall, or between two robots. When it only slides along the wall, it counts as anywhere else. In between, the share of the push that the wall takes decides. Without this rule, one cone at the wall takes half the speed of a robot at full power.
4. **A row counts as one.** When a piece leans on another one and that one on a wall, each of them has to carry the whole push. The same goes for a stack under a robot and for a row between two robots. There all pieces count the same. Other pieces that only touch it count a tenth.
5. **Light again in small steps.** A piece gets lighter by half at most in one step. The engine starts each step from the pushes of the last one. A cone that goes from 2 kg back to 4 g at once keeps the big pushes and throws the robot away.
6. **Heavier at once only at the first touch.** A claw that lands on a block needs the bigger number in the same step, or it sinks in. So in that one contact the piece counts more. A piece that the robot touches already waits for the next step. Otherwise a block between claw, frame, bumper and mat counts 2 g on one side and 0.25 kg on the other, and the robot flies off.

[Tests](../../src/sim/mass.test.ts) check all of them.

### When the engine goes wrong

The engine sometimes gets a push wrong. In [600 clumsy matches](#clumsy-matches) no robot flew off or jumped, because three things stand in the way:

- **A net.** No part of a robot gets faster than 5 m/s, and only wheels and rollers turn faster than 40 rad/s. In those matches the net was needed twice, for one step each.
- **A contact on the wrong side is left out.** When two robots touch, the engine now and then takes the wrong direction and pushes one of them out through the far side of the other. Such a contact contradicts itself: one of its points lies 13 mm or more deeper than the contact itself. In a healthy one that is 6 mm at most. So a contact with more than 10 mm does not count, for one step.
- **The mat can only push up.**

What is left: when several parts of a hand touch a block for the first time in the same step, the block has two weights in this step, and the hand can jump. [What we tried, and what to try next](https://github.com/AvazAsgarov/habitat-rebuilder-sim/issues/171).

## Foam gives way

The pieces are expanded polystyrene, the white foam of packaging. Where the frame or a wheel presses on it, it gives way. Then most of the dent comes back.

| | Block | Cone | Where the number comes from |
|---|---|---|---|
| Density | 17 kg/m3 | 24 kg/m3 | size and weight in [Materials](../competition/materials.md) |
| Pressure at which it gives way | 90 kPa | 150 kPa | A slow press by a tenth of the height needs 83 to 96 kPa and 135 to 158 kPa at these densities, between the rows of [ASTM D6817](https://cdn.standards.iteh.ai/samples/84005/37b04f0a98ec4941a9ffda5db473055e/ASTM-D6817-13.pdf) and of [Syracuse University](https://geofoam.syr.edu/members/standards-table.html) |
| Part of a dent that stays | 30 % | 40 % | 25 to 37 % and 35 to 50 %, worked out from [tests of 2022](https://www.mdpi.com/1996-1944/15/21/7548) |

**How it works.** After every step the simulator compares each force with what the foam can carry at that depth: the pressure times the area that touches. The edge of a cone is a wedge, so the area grows with the depth. Where the force is too big, the robot may go a little deeper into the piece. A fallen cone under a level frame gives way by 1 mm for each 9 N, and the whole robot weighs 57 N.

**The size of a piece never changes.** Only the robot reaches deeper into it. The referee and the drills measure the unpressed piece, and pieces on each other stand as before.

What is an estimate:

- The touching strip is 20 mm wide. A wheel is 25 mm wide, and the edge of a cone is round.
- Foam springs back within 0.05 s, and nothing presses deeper than 12 mm.
- A fast hit makes this foam [up to 40 % stiffer](https://www.frontiersin.org/journals/mechanical-engineering/articles/10.3389/fmech.2025.1718011/full). We leave that out.
- Friction between foam and aluminium: 0.42 at rest, 0.35 when it slides. We found no test of this pair. Tests of polystyrene [on two plastics](https://geofoam.syr.edu/members/friction.html) and on steel gave 0.29 to 0.70 at rest and 0.23 to 0.40 when it slides. We took a value near the middle.

### What a fallen cone does to a robot

![Class Bot Plus, Tree Lifter and Roller Tube from below, each with cones and blocks under its frame](../media/under-the-robots.jpg)

The pictures show three robots that drove without care, seen through the mat. They are among the moments in which a piece was pressed hardest. No piece sits inside a motor, a chain or the battery plate.

A fallen cone is 62 mm high at its thick end. The gap under the frame is 53.5 mm. So a cone that lies in the way is 8.5 mm too high, and foam gives way by only 2 to 4 mm of it. The forces say what happens next:

- **A wheel at the thick end** meets the cone so high up that it pushes it along.
- **A wheel at the thinner part** climbs over it, or it slips in front of it. Then a run-up or another way helps.
- **A bar of the frame** rolls the cone in and climbs on it. Some weight of the robot now rests on the cone, and the wheels have less grip.
- **Three or more fallen cones under the frame** can carry the whole robot. Then no wheel has grip, and no key helps. A real team would have to lift the robot. In the game it is a rescue.

[A modelled player who drives without care](#stops-among-loose-pieces) stops 3 to 4 times in 90 seconds, and hardly ever so that no key helps.

**The display says how to get free.** It knows four reasons: the bumper, a fallen cone under the frame, a hand that is still down in a container, and a robot that has fallen over. When none fits, but `W` or `S` is down for three seconds and pieces stop the robot, it says "Something holds the robot" and names the key for the other way. It stays silent while the robot leans on a container, a wall or the other robot, because there a driver may hold the key on purpose. A robot counts as fallen when it leans by more than 60 degrees for a whole second. On the bumper none gets there: it leans by 19 degrees at most.

## How fast the robots are

Measured in the simulator, the same test for all three:

| | Class Bot Plus | Tree Lifter | Roller Tube |
|---|---|---|---|
| Mass | 5.8 kg | 6.0 kg | 6.3 kg |
| Top speed on the mat | 1.43 m/s | 1.43 m/s | 1.43 m/s |
| For a moment, down from the bumper | 1.65 m/s | 1.65 m/s | 1.65 m/s |
| Turning on the spot at full power | 5.6 rad/s | 5.2 rad/s | 5.5 rad/s |
| For a moment, early in that turn | 6.0 rad/s | 5.7 rad/s | 5.8 rad/s |

The keys never ask for full power in a turn: the table of the three paces below has those speeds. A robot that comes down askew reached 1.67 m/s. [A test](../../tests/speeds.test.ts) measures both tables again.

## How the robot follows the keys

A key is only on or off. The driver of a real robot has a stick, and a program between the stick and the motors. Ours does what teams program, in [src/control](../../src/control). The motors and the floor stay the same.

**It keeps the speed.** The program compares the speed of the robot with the speed that the flat mat would give, and adds power where it is missing. Without that, slow mode has about 15 N of push, too little for the foot of the bumper. Real motors count their turns for this, and the setting is called `RUN_USING_ENCODER`. It keeps the turning speed in the same way, so a robot that stands along the bumper can turn on the spot until it looks across. Where the foot of the bumper stops the turn, the program turns back for a moment and comes again with full power, as you rock a car out of snow.

**It gives up at a wall.** On the bumper the program may go up to 55 % of the motor, everywhere else up to 30 %. When the robot needs the added power for longer than 0.7 s and stands level, the program takes it back until the key is up. A real program sees the same: the motors use much current, and the wheels do not turn.

**It turns square on the bumper.** The bumper pushes the front of a slanted robot aside, until the robot stands along it. So at calm and normal pace the robot turns by itself until it looks across, but only on the bumper, only while it drives, and never while the player holds a turn key. More than 50 degrees off, it does not drive until it has turned. **The key of the player wins:** when the robot has not turned by at least 3 degrees within half a second, `W` and `S` count again. A real robot can do this too: it knows its place from the turns of its wheels, and its heading from the gyro in the Control Hub. At full pace the player does this alone. [How much it helps](#slanted-over-the-bumper-and-up-a-wall).

**It does not fall over at a wall.** A raised hand leans on the wall while the wheels push on. The front lifts, and then the back wheels do all the pushing, because a chain links the wheels of a side. The robot climbs the wall and falls on its back, also when the key is up by then. So the program watches the tilt. Above 25 degrees it drives the wheels back under the robot, until the robot is below 8 degrees again. Some teams in other robot games write such a program and call it "anti-tip". It also works at full pace, and it never acts on the bumper, where a robot tilts by 19 degrees at most. With it [no robot fell](#slanted-over-the-bumper-and-up-a-wall) in 1,296 tries.

**For a real team:** a robot with linked wheels and a hand high in front can climb a wall and fall. Carry low, brake before the wall, or program the anti-tip.

**It does not climb the same wall twice.** After such a rescue the motors get at most 35 % of their power, until you let go of the key or the robot is somewhere else. With that hardly any robot rises at the wall again, and it is still enough for the bumper, which needs 30 %.

**It stops pushing when something throws it back.** A robot can bounce at a wall while the key is down. Thrown back twice in the same place, the motors get 25 % of their power, and after the third time none. Letting go of the key gives all of it back, and so does another place. It never acts on the bumper or right in front of it. A real drive hub does something like it: it turns down the current of a motor that cannot turn. It hardly ever has to.

| Number | Value | Reason |
|---|---|---|
| Time to follow on the flat mat | 0.15 s | measured. The rotors of the motors have to get faster too, so it is longer than the mass of the robot alone would say. With it the program adds nothing on the flat mat |
| Lag that is normal | 15 % | a full load makes the robot start later |
| Power added for each missing metre | 7 times the motor in full. For turning half as much | the robot is on the bumper after about half a second of slow driving. Much more, and it would swing |
| Power that only beats the friction in a turn | 5.4 % | measured: with less, the wheels do not slide sideways |
| Most power with the added part | 55 % on the bumper, 30 % elsewhere | the bumper needs up to 52 % in slow mode. At a wall the same push would lift the front |
| Patience of turning square | 0.5 s without 3 degrees of turning | a turn that works is faster than that |
| Patience at a wall | 0.7 s | with 0.4 s a robot 30 degrees askew no longer gets onto the bumper at full pace. Tree Lifter leans on the wall by 3.4 degrees in that time and then stands again |
| Power for turning square | 35 % at most | as much as the turn key gives at normal pace |
| Most power after a rescue at a wall | 35 %, until the key is let go or the robot is 0.5 m away | less than 30 % does not get a robot over the bumper, more lifts it at the wall again. The rescue itself moves a robot by less than 0.3 m |
| Power for a robot that is thrown back | 25 % after the second time, none after the third, within 25 cm | one time is a normal crash. With 25 % it can still line up with the wall. With its hand high up, a lift swings even at 15 % |
| Memory between two taps | 1.5 s | without it a player who only taps never gets onto the bumper |

**The three paces**

| | Calm | Normal | Full | Reason |
|---|---|---|---|---|
| Driving power | 60 % | 100 % | 100 % | on normal, 2.5 m take 2.18 s instead of 2.01 s, less than a tenth more |
| Turning power | 22 % | 33 % | 50 % | sets how far a turn goes on while the player reacts |
| Start | 9 % for driving, 22 % for turning, then growing to the most in 0.5 s | the same | even, in 0.25 s | a tap of 0.1 s moves 2 cm or 3 degrees. With less than 22 % the turn hardly beats the friction |
| Stop of driving | 0.12 s | 0.15 s | 0.25 s | short, but a full load stays in the hand |
| Stop of turning | at once, motors against the turn | the same | 0.25 s | on full the robot rolls on for 42 degrees |

| Class Bot Plus | Calm | Normal | Full |
|---|---|---|---|
| Tap of 0.1 s, forward | 18 mm | 19 mm | 60 mm |
| Tap of 0.1 s, turn | 3.1 degrees | 3.3 degrees | 2.8 degrees |
| Tap of 0.1 s in slow mode, forward | 7 mm | 7 mm | 7 mm |
| Tap of 0.1 s in slow mode, turn | 0.8 degrees | 0.7 degrees | 1.6 degrees |
| Top speed | 0.90 m/s | 1.43 m/s | 1.43 m/s |
| Way to a stop | 18 cm | 31 cm | 38 cm |
| Turning speed | 74 degrees/s | 124 degrees/s | 194 degrees/s |
| Too far in a turn of 90 degrees, letting go 0.2 s late | 18 degrees | 31 degrees | 82 degrees |

The other two robots are within about a tenth of these numbers. Slow mode has the same speeds at every pace. Only the end of a turn differs, because calm and normal brake it. The automatic driver plays at full pace.

## What a hard hit breaks

Real robots from this kit break: a servo strips its gears, a chain jumps off. With the setting "Breakdowns" ours do too. The numbers are in [src/spec/strength.ts](../../src/spec/strength.ts), the counting is in [src/sim/robot/hits.ts](../../src/sim/robot/hits.ts).

**How hard is a hit?** The engine knows every push on the robot from outside. Divided by the mass of the robot, a push is a sudden change of its speed. We add up what comes within 0.025 s. So driving at full power against something counts little, and a stop at a wall counts a lot. The joint that carries the arm or the lift tells how much of the push came through the hand, and how much through the drive base. For the drive base only pushes along the floor count: its wheels are made for landings.

| Where the hit lands | "That was hard." | Something breaks | What breaks |
|---|---|---|---|
| Drive base | 0.75 m/s | 1.0 m/s | the chain nearest to the blow. Its wheel no longer pulls |
| Hand, arm or lift | 0.5 m/s | 1.4 m/s | the servo of the hand. The hand no longer holds |

**Which chain?** Every wheel has a chain of its own to the motor of its side. From the direction of the push and from how it turns the robot we know the corner that was hit, and the chain of the wheel there jumps off.

**What is lost with it?** That wheel only rolls along, and the other wheel of the side gets the whole motor. At calm speed you do not notice it. At full speed the robot pulls to this side. A robot that starts leans on its wheels behind, so those carry most of its push. When one of them has no chain, the wheel ahead of it cannot bring the whole motor to the floor and slips. So you feel a missing rear chain when you drive ahead, and a missing front chain when you drive backwards. Without both chains of a side the robot only turns.

The help of Easy steers against the pull, but only near the lines of the field. Turning on the spot works as before. [How far each robot turns](#what-a-robot-feels-in-a-crash).

**Is a repair worth it?** It costs 50 points and 5 seconds. One chain is not worth it, both chains of a side are, and so is a hand. The display says so, and the bot does the same. In the last 25 seconds nothing is repaired any more.

**When does something break?** At calm speed nothing broke in 504 tries. At full speed the lifts lose their hand as soon as it is out. So pull it in with the key for `carry` before you come near a wall. The hardest crossing of the bumper stays more than a quarter below the first warning, as long as the robot does not hit the wall beside it. [All measured hits](#what-a-robot-feels-in-a-crash).

**Where the limits come from.** They are estimates. Nobody has published at which blow these parts fail.

- **The servo.** It holds 1.1 N.m, about 120 N at the edge of its small gear. During 0.025 s that stops a robot of 6 kg by 0.5 m/s. Below this the motor can hold on, above it the teeth take the blow. We chose 1.4 m/s for one rule: the teeth break in a crash at full speed, and in a calm one they hold. REV says that a shock load can damage the gears of [this servo](https://docs.revrobotics.com/rev-crossover-products/servo/srs), and sells [new ones](https://docs.revrobotics.com/rev-crossover-products/servo/srs/srs-v1-gear-replacement).
- **The chain.** It does not tear. A chain of this size holds [about 3500 N](https://catalog.tsubaki.ca/viewitems/rs25-through-rs240-chains/rs25-roller-chains), and the wheels slide long before, at about 95 N. But a hard stop can move a motor or an axle in its slot. Then the chain is loose, and [a loose chain jumps over the teeth or falls off](https://game-manual-0.readthedocs.io/en/stable/docs/power-transmission/chain.html). The limit lies between a calm hit at a wall, which a robot should survive, and one at full speed.

**What is simpler than in reality**

- A loose chain only hangs down. A real one can also get caught in a wheel and stop it.
- A wheel without its chain keeps its half of the turning mass of the motor, so it is a little lazy.
- One hit takes one chain at most. What follows within a second belongs to the same hit.
- A hand with two servos loses both at once. The picture shows one of them hanging.
- The broken hand falls open slowly, so that everybody sees it. Roller Tube is different: its rubber band closes the arms, so the load stays inside and cannot get out.
- A repair takes the 5 seconds of a rescue. A real team needs minutes.
- Nothing bends, and nothing wears out from many small hits.

## Looks odd, but is right

- **A robot can end up along the bumper.** Who turns on it, or drives at it very slanted, gets the wheels of one side behind it. A real one would do this too. The way out is to turn on the spot until the robot looks across, and then to drive. After 2 seconds of standing still the display says so. With the hand down the robot often cannot turn there, because the hand lies against the bumper. Then the display says to lift the hand first.
- **Roller Tube walks.** When a turning roller stands on top of a block, it is a driven wheel. It pulls the tube up to 6 cm along until the block is inside. Then the robot stops.
- **A robot rears up at the wall and backs off,** or it stops pushing although `W` is down. Both are [programs that protect it](#how-the-robot-follows-the-keys). Let go of `W` and drive back.
- **An arm pushes its robot away.** A hand that is pressed against something keeps trying to reach its position, so the robot can move slowly without a driving key.

## Drawing

Plain [three.js](https://threejs.org) with its WebGL renderer. On our laptop every match runs with 60 pictures a second, at 1920 x 1080 and high quality, with one player or two and with a full hall. A picture may take 16.7 ms for that. [What we measured](#the-speed-of-the-picture).

- **The full hall** may take 1.5 ms of the graphics chip at most. It takes up to 0.8 ms from the cameras of a match and up to 1.3 ms with all of it in view.
- **Two halves** cost hardly more than one picture. Both are drawn into the same window, one after the other, and the shadows are drawn only once for both.
- **The small picture** of the hand costs about 1.5 ms more, and it is drawn only while a hand is at its container.
- **The marks and the ghost** of a drill cost 0 to 2 ms.
- **When pictures come late,** the automatic quality empties the hall first and then makes the picture coarser.

GitHub Pages cannot send the headers that multi-threaded WebAssembly needs, so nothing here depends on threads.

## How we found it out

You can understand the rest without this part. We measured in December 2026, and where nothing else is said on a laptop with an Intel Core Ultra 7 255U and integrated graphics.

### Three engines

| Test | Jolt | MuJoCo 4.2.0 | Rapier 0.21.0 |
|---|---|---|---|
| Block + block + cone still standing after 10 s, 60 random stacks | 60/60 | 60/60 | 60/60, but 0/60 with convex hulls |
| Pick up, carry and stack by friction alone, 40 random trials with a sensible claw | 40/40 | 40/40 | 37/40 at best |
| Turning on the spot, theory 181 deg/s | 180 | 135-157 | 185 |
| Two robots and 36 pieces at 240 steps/s, computing time per simulated second | 290 ms | 223 ms | 145-231 ms |
| Same inputs give the same result, in Node, Chrome and Edge | yes | yes | yes |

### Measured in the finished simulator

| What | Result |
|---|---|
| Trees with the exact pieces (2.0 g block, 4.2 g cone with a rounded tip) | 10 of 10 stand for 10 s |
| Bumper, both directions, full and half speed, empty and with the full load, all robots | always crosses, and the frame stays at least 9 mm clear. Only Tree Lifter [can lose its cone](../robots/robots.md#over-the-bumper-with-a-load), above calm speed |
| Random full-power driving among the pieces of a nursery, 96 games of 60 s | no robot and no piece leaves the field |
| Robots that lie on their back, nose or side and move their hand, half of them with a rescue, 300 tries | nothing gets faster than 2.3 m/s, about as fast as a fall from 27 cm |
| Drawn parts of a robot inside a piece, 8 games of 40 s with each robot | 7.6 mm at most. The deepest places are at the bars, the chains and the wheels, where they press a dent into the foam |
| Slip of a held piece in ten seconds of spinning at full power | 0.7 mm with Class Bot Plus, 1.7 mm with Tree Lifter, 2.8 mm with Roller Tube |
| Full load through three fast turns, 20 trips with different directions and small errors in aiming | Tree Lifter and Roller Tube keep it in 20 of 20 |
| Second tree next to a finished one, aimed up to 10 mm off | Roller Tube: 14 of 14 stand, and nothing touches a wall |
| Tilt of the hand while the arm or lift moves | below 0.5 degrees |
| Robots put down in the middle of standing pieces, 720 tries | none gets faster than 1 m/s |
| A block at 341 places under the hand of each robot | no robot is pushed away. They move by 2.4 cm at most, at 5 cm a second or slower |
| Cones ahead of a robot at full power | in the middle of 12 tries one takes 0.1 to 0.2 % of the speed, and five take 0.5 to 2.7 %. Twelve in one block take 2 % in the middle of 96 tries, 4 to 5 % on average and 44 % at worst |
| Computing time per simulated second, two robots that push 48 pieces around, on a computer of GitHub | 178 ms with Class Bot Plus, 222 ms with Tree Lifter, 278 ms with Roller Tube |
| Saving the memory of the referee, on a busy computer | 7 to 8 KB as text, 0.3 ms to save and 0.2 ms to restore. Once a second that is about 1.4 MB in a match |

### A crash with a lift

We let every robot drive at the bumper at full power 244 times, at 61 heights of its hand. Straight or up to 7 degrees askew, none came back faster than 0.35 m/s. At 15 degrees four of 183 did, with 0.5 to 0.7 m/s, half of the speed that they brought.

**How far does a crash throw a robot back?** All at full speed into a wall, with the key held down. Each number stands for 12 tries, straight and slanted: how fast the robot goes back, how far, and how far it tips.

| | Hand low | Hand high | Hand at `carry` |
|---|---|---|---|
| Tree Lifter | 0.1 to 0.2 m/s, 1 to 2 cm, 4 degrees | 0.1 to 0.2 m/s, 1 to 2 cm, 4 degrees | less than 0.1 m/s, less than 1 cm, 1 degree |
| Roller Tube | 0.1 to 0.2 m/s, 1 to 2 cm, 5 degrees | 0.1 m/s, 1 to 2 cm, 4 degrees | less than 0.1 m/s, less than 1 cm, 6 degrees |
| Class Bot Plus | 0.1 m/s, 2 to 3 cm, 6 degrees | up to 0.2 m/s and 6 cm, 13 degrees | not measured |

When the bars still had motors, a robot at a wall got back up to 6.8 J, lifted itself and fell on its back.

The 255 rounds cost time: when two robots with a lift push a heap of 36 pieces against a wall, the middle step takes 3.2 ms instead of 2.0, and the longest 4.4 ms. There are 8.3 ms for each step.

### Clumsy matches

Two robots drive for 90 seconds without care, press on pieces, and drive into each other. In 600 such matches:

| What happened | In how many of them |
|---|---|
| A robot gets faster than 3 m/s and flies off | 0 |
| A robot jumps more than 5 cm, or tips by more than 17 degrees, within one step | 0 |
| A robot stands more than 10 cm above the mat for a while | 8 |
| A robot tips over by more than 90 degrees | 1 |
| A part of a robot reaches the net | 2, for one step each |
| A part of a robot gets faster than 2.6 m/s | 137 |
| A contact on the wrong side is left out | 70, together 111 times |

- **Why does a robot stand so high?** Each time that we looked, the hand of the other robot was under it and lifted one side.
- **What came before.** In version 0.5.0, without the net, a robot flew off in 2 of 200 matches, once at 520 m/s. In version 0.6.0, which still counted contacts on the wrong side, a robot jumped by 4 to 13 cm in 4 of these 600.
- **The two moments of the net.** A hand met a block at 1.3 to 1.4 m/s, and three or four of its parts touched the block for the first time in the same step. For the parts above it the block counted 0.25 kg, for the ones beside it 2 g. The hand jumped, and two steps later it had 2.8 and 3.6 m/s. The frame of the robot did not jump.
- **Does rule 6 help?** These matches do not show it: with the net and without the rule, 200 of them had one jump, as many as with it. One moment does. In the match in which a robot flew off we went on from one step before. With the rule nothing happens, without it the robot is gone.
- **Set down on pieces.** Under a robot on a stack of three blocks the blocks can sink into the mat for a moment, up to 1 cm. That hardly ever happens in a match, because a rescue looks for a free place first. With ten loose pieces on one half of the side it found one in all 200 tries, with 15 in the lane of the driver in 190 of 200.

### Stops among loose pieces

A modelled player drove without care through a full nursery, 90 seconds in each of 216 runs: 24 nurseries, 3 robots, 3 paces. After 2 seconds without moving it tried eight ways out, one after the other. In brackets is the range in which the true number lies with 95 % certainty.

| In 90 seconds | |
|---|---|
| Stops of 2 seconds or longer | 3.4 (3.1 to 3.7) |
| Time lost in them | 10.4 s (9.3 to 11.5) |
| Traps: none of the eight ways helped | 0.05 (0.02 to 0.07) |

In 107 stops of three seconds the display had a hint for 103.

### Slanted over the bumper, and up a wall

Modelled players came 40 to 75 degrees askew. The first two rows are Class Bot Plus. Who comes straight gets over nearly always.

| Not over the bumper within 6 s | Calm | Normal | Full, no help |
|---|---|---|---|
| Players who hold `W` and never steer, without this program | 7 of 24 | 6 of 24 | 6 of 24 |
| The same players with it | 0 of 24 | 0 of 24 | 6 of 24 |
| Players who steer, but late and sometimes the wrong way, each robot | 0 of 48 | 0 of 48 | 2 of 48 |
| The same with `Shift`, all robots together | 6 of 144 | 5 of 144 | 8 of 144 |

Robots that fell on their backs at full pace, of 72 for each start, in all six ready positions:

| | With a run-up of half a metre | From standing at the wall |
|---|---|---|
| Class Bot Plus, without the program | 26 | 17 |
| Tree Lifter, without the program | 16 | 15 |
| Roller Tube, without the program | 9 | 10 |
| With the program, 144 tries for each robot and each of the three paces | 0 | 0 |

The counts without the program are from version 0.5. Since then [the bars of the lifts](#the-bars-of-a-lift) have no motors, and a crash tips the two robots with a lift by 6 degrees at most.

### What a robot feels in a crash

All three robots, in m/s. The first warning comes at 0.75 for the drive base and at 0.5 for the hand:

| | Drive base | Hand |
|---|---|---|
| Four whole matches of the automatic drivers, alone on the field | up to 0.42 | up to 0.08 |
| Over the bumper with a full load, straight or slanted, calm or full, both directions | up to 0.51 | 0 |
| The same, but so slanted that the robot hits the side wall | up to 0.89 | up to 0.58 |
| Backwards into the wall at calm speed | 0.85 to 0.90 | 0 |
| Backwards into the wall at full speed | 1.35 to 1.42 | 0 |
| Ahead into the wall, calm | up to 0.92 | the next table |
| Ahead into the wall, full speed | up to 1.47 for Class Bot Plus, 1.18 for Tree Lifter, 0.56 for Roller Tube | the next table |
| Back to back into another robot, both at full speed | 1.28 to 1.50 | 0 |

At a wall the position of the hand decides. This is what it feels, in 24 tries for each position, driven with the keys:

| Hand | Class Bot Plus | Tree Lifter | Roller Tube |
|---|---|---|---|
| Pulled in (`carry`), calm | 0.11 | 0.44 to 0.51 | 0.51 to 0.65 |
| Low (`pickup-block`, `place-1`), calm | 0.60 to 0.65 | 1.02 to 1.17 | 1.02 to 1.11 |
| High (`place-2`, `pickup-cone`, `place-cone`), calm | 0.62 to 0.76 | 1.10 to 1.38 | 1.02 to 1.26 |
| Pulled in, full speed | 0.12 to 0.15 | 0.69 to 0.81 | 0.96 to 1.10 |
| Low, full speed | 0.89 to 1.54, **broken in 24 of 48** | 1.64 to 1.81, **always broken** | 1.57 to 1.65, **always broken** |
| High, full speed | 0.90 to 1.07, never broken | 1.74 to 2.22, **always broken** | 1.57 to 1.89, **always broken** |

**With a chain off** a robot turns by itself. This is how far when `W` or `S` is down for 1.2 seconds, for all robots and all help levels, along the field and 25 degrees askew:

| Off | Calm | Normal | Full |
|---|---|---|---|
| A rear chain, driving ahead | 0 degrees | up to 4 | up to 19 |
| A front chain, driving backwards | 0 degrees | up to 9 | up to 25 |
| Both chains of a side, driving ahead | 31 to 58 degrees | 135 to 162 | more than 200 |

**What a repair brings.** The bot lost something after 40 seconds of a match, once with a repair and once without, on all three levels and with all robots. With one chain off, driving on was better in 66 of 72 matches, by 50 points on average, the price of the repair. Without both chains of a side it was worse in all 36 matches, by 560 points on average.

### The speed of the picture

All on the laptop with integrated graphics, plugged in, in a visible Chrome window.

**In the real page** at 1920 x 1080 and high quality, which draws 2688 x 1512 pixels, with a full hall, one run each:

| | Pictures per second | GPU for a picture |
|---|---|---|
| Against the bot | 60 | 11.3 ms |
| Two players | 60 | 11.5 ms |
| A replay | 60 | 8.5 ms |

The slowest picture took 17.0 ms. At balanced quality a match against the bot needed 8.0 ms. Two players also had 60 pictures a second at 1366 x 768 and at the lowest quality. A whole race against the ghost ran at 60, and its slowest picture took 33 ms.

**The parts of the hall,** in turn from picture to picture, at 1920 x 1080 and high quality. The numbers are medians in milliseconds, and each row adds one part to the ones above it.

| In the picture | Driver | Behind | Above | Claw | From the side, all in view | From high up, all in view | Low at the field, all in view |
|---|---|---|---|---|---|---|---|
| Empty hall | 6.44 | 6.46 | 5.46 | 5.77 | 6.94 | 5.85 | 7.08 |
| Barriers, referee's table, scoreboard | 6.50 | 6.43 | 5.68 | 5.75 | 7.10 | 5.93 | 7.16 |
| People at the barriers | 6.70 | 6.50 | 5.80 | 5.76 | 7.37 | 6.21 | 7.66 |
| Tables of the teams | 6.73 | 6.57 | 5.88 | 5.80 | 7.41 | 6.45 | 7.76 |
| The teams | 6.78 | 6.62 | 5.86 | 5.77 | 7.62 | 6.64 | 7.84 |
| Steps at the wall | 6.80 | 6.70 | 5.93 | 5.80 | 7.83 | 6.78 | 8.07 |
| People on the steps | 6.79 | 6.73 | 5.89 | 5.78 | 7.91 | 6.88 | 8.14 |

Single numbers differ by up to 0.1 ms from one try to the next. `src/render/world/venue/parts.ts` has for each part the most that it cost from any camera. Later the scoreboard moved to the barrier, and children came to sit in front of it. Then the full hall cost up to 0.8 ms from the cameras of a match and up to 1.3 ms with all of it in view. That day an empty hall took longer, too, 9.2 to 9.4 ms from the place of a driver. Our changes are not the reason: we let versions 0.6.0, 0.7.0 and 0.8 draw the same two seconds of a match in turn. With standing robots the newer two differed from 0.6.0 by 0.3 ms at most. With moving ones, in 600 pictures each, they needed 0.2 to 0.5 ms less.

**One number alone says little.** Version 0.6.0 needed 7.3 to 9.9 ms for the same picture within one minute. Processor and graphics share one chip and one memory. With six more threads at work a picture took 0.3 to 2.0 ms longer in 9 of 10 tries, and as long as before in one. We did not see 6.4 ms again that day, and other programs were running all the time. So compare two versions only in turn, within the same minute.

A full hall needs about 6 MB of memory more, and it is built once for all matches. The menu builds it last, in blocks of 0.05 s at most, so it answers a click as fast as without a hall.

**The first visit,** in a new Chrome at 1366 x 768. The processor was slowed down four times, and everything came with 10 million bits a second:

| | Time |
|---|---|
| The menu can be used | 1.1 to 1.6 s |
| The field is there | 4.0 to 4.4 s |
| From Start in the first moment to the match | 3.5 to 3.8 s |
| From Start five seconds later to the match | 0.4 to 0.6 s |
| The same with 2 million bits a second | 0.8 to 1.0 s |

There were six visits for the menu, and two or three for each other row. The menu needs 250 kB. The 3D view has 234 kB, the code of the match 220 kB and the physics engine 754 kB. That is 1.5 MB until the first match runs, zipped as it is sent.

**What we left out.** Shadows between close things and a glow around bright ones took a test scene from 7 to 9 ms to 14 to 15 ms, and the newer WebGPU renderer took 21 ms. So extra effects are a setting.

### A whole evening

After twenty matches the page holds about as much as after the second one. It also draws as many pictures, but that we measured only with short matches in between. A class can stay in the same tab.

On 27 December 2026 a machine of GitHub played twenty whole matches against a bot in one page, each with its result and ten seconds of its replay. The clock ran up to four times as fast, and nothing was drawn. We counted after the browser had cleaned up:

| After match | 1 | 2 | 10 | 20 |
|---|---|---|---|---|
| Memory of the page, in MB | 16.7 | 17.0 | 17.5 | 17.8 |
| Memory of the match beside the page, in MB | 15.1 | 16.6 | 16.8 | 17.2 |
| Memory of the physics engine, in MB | 134 | 134 | 134 | 134 |
| Elements of the page | 7075 | 7137 | 7121 | 7168 |
| Listeners | 474 | 494 | 485 | 505 |
| Buffers on the graphics card | 312 | 312 | 316 | 320 |

- **The match beside the page** holds the recording until the next start. One match has more to record than another, so its memory went up and down between 15.1 and 19.3 MB, in no order.
- **Nothing of a match stays behind.** We played the same half minute again and again without a page and compared the whole memory after 4 and after 14 matches. Of our own objects there were 2 KB more. The other 0.5 MB belong to the browser's engine, which keeps faster versions of code that runs often.
- **Each match adds about 260 letters** to the list of results in the browser's storage. The list keeps 200 matches and 100 drills.
- **Pictures a second:** on the notebook, with nothing else running, 60.0 in match 2 and 60.0 in match 20. The slowest picture took 17.0 and 17.1 milliseconds. The matches between them were only about a second long.
- **Whole matches on the notebook:** twelve in one page. The memory of the whole page went from 401 to 418 MB and that of the graphics from 487 to 520 MB, up and down. In the thirteenth match somebody closed the browser.

`src/sim/memory.test.ts` and `tests/e2e/all-evening.spec.ts` fail when something of a match stays behind again.

### A slow computer

**Which laptop plays what?** We have no old laptop, so we made our notebook as slow as one:

| Like a laptop with | Alone | Against Champion |
|---|---|---|
| Intel N100, about 2023 | at full speed | at 83 % of the speed |
| Celeron N4020 or N4500, about 2020 | at 98 % | at 60 to 84 % |

So an N100 should play everything. A laptop with two weak cores should play alone, and against Champion in slow motion. Nobody has tried it on a real one, and the graphics of these laptops are much weaker than ours.

**What the page does.** A step of the physics must never get longer, or the pieces would behave differently. So a computer that is too slow plays the same match in slow motion. The clock counts steps, so nobody loses a second, and the display says so. To keep up better, the match goes on by itself while the page still draws. It takes the keys that are held, and every step and every decision is the same as before. The price is that a key sometimes waits until a few steps are done.

**What a player can do:**

- Close other programs. In one run, while others worked, the clock fell to 29 %. The display asks for this as well.
- Play alone. That needs less than playing against a bot, as the table shows.

**Tried and taken out: every second picture.** The idea was to draw less, so that more is left for the match. We drove against Champion like on a Celeron and changed between all pictures and half of them every 3 seconds, nine times each in a match:

| | All pictures | Every second one | Better with every second one |
|---|---|---|---|
| First match | 76 % of the speed | 83 % | 5 of 9 times |
| Second match | 76 % | 88 % | 5 of 9 times |

So there may be a small gain, but we could not show it: with all pictures alone the speed was between 25 and 102 % from one turn to the next. A turn is only 3 seconds long. The 60 to 84 % in the first table are whole runs. And 30 pictures a second are less smooth than 60. So the page draws all of them. A simpler picture did not help the clock either, in one match with two turns each: 59 % with it and 57 % without.

**How we copied these laptops.** Our notebook has an Intel Core Ultra 7 255U. In [PassMark's test of a single core](https://www.cpubenchmark.net/compare/3683vs4227vs5157/Intel-Celeron-N4020-vs-Intel-Celeron-N4500-vs-Intel-N100) it has 3634 points, an N100 1879, an N4500 1253 and an N4020 1122. An N100 has four cores, the others have two. They have to do for page, match, sound and everything else. One small core of our notebook has 50 to 68 % of the speed of a big one. So for an N100 Chrome could use only four small cores. For the others it could use two, and we made page and match 1.7 times as slow. A player drove for about 20 seconds, with sound, in a window of 1366 x 768 at automatic quality. These are single runs, only the Celeron against Champion has three. On the two slowest cores of all, where Windows does its own work, the clock ran at 40 % alone and at 23 % against Champion.

**At a quarter of the speed.** Before that we slowed everything down on all cores: Chrome ran the page at a quarter of its speed, and the worker with the match waited three times as long as it had worked. Five runs each against Champion on 27 December 2026:

| | The worker waits for the page | It goes on by itself |
|---|---|---|
| Share of the time in which it works | 58 to 71 % | 90 to 100 % |
| Speed of the clock | 42 to 71 % | 68 to 92 % |
| Pictures per second | 35 to 51 | 38 to 47 |
| From a key to its picture, in the middle | 0.10 to 0.14 s | 0.12 to 0.15 s |
| From a key to its picture, at worst | 0.26 to 0.54 s | 0.32 to 0.75 s |

All runs but the first two of the old way had the same field. The first two of the new way came before a last small repair. The numbers differ so much because the notebook itself was not equally fast in all runs: for one step it needed 2.0 to 3.1 ms. In the pair in which both runs paid almost the same for a step, the clock ran at 42 % before and at 68 % now. The clock runs at full speed when a step takes at most 8.3 ms. One more run of the old way reached only 29 %, because something else kept the notebook busy.

One run each with the new way:

| Speed of the computer | Match | Speed of the clock | Pictures per second | From a key to its picture, in the middle |
|---|---|---|---|---|
| Half | against Champion | 96 % | 58 | 0.09 s |
| A quarter | alone | 89 % | 37 | 0.15 s |
| An eighth | alone | 59 % | 18 | 0.29 s |
| An eighth | against Champion | 33 % | 12 | 0.39 s |

**The memory of the strategy lab.** Every worker there has an engine of its own, and three of them stay so that their matches can be watched. Since they go when you leave the lab or start a match, a match after a comparison needs 421 MB and not 945 MB. That is one run each.

**The first seconds of a comparison.** Up to nine matches begin at once. Alone on the notebook the longest break between two pictures in the first ten seconds was 0.05 to 0.07 seconds, in five tries. That was right after the click. Also with eight of its 14 processors kept busy it stayed below 0.1 seconds. While other programs used the notebook, the longest break was 0.08 seconds in the middle of 15 tries, longer than 0.1 seconds in 7 of them, and 0.8, 3.1 and 5.0 seconds in the worst three. We do not know what stopped it. In the runs where we looked, the page itself never worked for longer than 0.05 seconds at a time.

We tried to let each match begin when the one before had loaded its engine. In 15 more tries the longest break was 0.2 seconds in the middle, longer than 0.1 seconds in 8, and 0.5 seconds at worst. But the first results of all three plans came after 52 to 61 seconds and not after 44 to 52, in three tries each. So all of them still begin at once.
