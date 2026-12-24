# Habitat Rebuilder 2027: rules reference

Our own summary of the official rules, written so that every rule has an ID the simulator, its penalty log and its tests can point to.
The official page always wins: <https://geniusolympiad.org/disciplines.html#item-1-6>. Read on 2026-12-24.

## The game in one paragraph

Two robots play at the same time for 3 minutes. Both take foam pieces from one shared area (the Shared Nursery), carry at most three at a time over a raised bumper (the Rocky Terrain), and build trees inside their own four containers. A tree is two round blocks stacked on each other with a cone on top. Each container has room for two trees, so a robot can build at most 8, but the nursery only holds pieces for 12 trees in total.

## Match facts

| ID | Fact | Value |
|---|---|---|
| M-TIME | Match length | 180 s |
| M-ROBOTS | Robots on the field | 2, one per team |
| M-BLOCKS | Round blocks in the nursery | 24 |
| M-CONES | Cones in the nursery | 12 |
| M-CONTAINERS | Containers per team | 4 |
| M-TREES | Trees per container | 2 (8 per team) |
| M-START | Starting position | inside the team's own Starting Plot, any orientation |
| M-RANDOM | Piece layout | placed randomly inside the nursery |
| M-ROUNDS | Games per robot at the finals | 4 or 5 |

## Points (counted when the round ends)

| ID | What | Points |
|---|---|---|
| S-BLOCK1 | First block correctly placed in a container | +10 |
| S-BLOCK2 | Second block correctly stacked on the first | +30 |
| S-CONE | Cone correctly placed on two blocks | +50 |
| S-TREE | Completed tree still standing (bonus) | +50 |

One finished tree is therefore 10 + 30 + 50 + 50 = **140** by the table in the official text. The official infographic says 90. See [rule-interpretations.md](rule-interpretations.md).

## Penalties

| ID | What | Points | Counted |
|---|---|---|---|
| P-WALL | A block or cone touches the container wall | -20 per contact | when the round ends |
| P-TREE | A piece touches the other tree in the same container | -20 per contact | when the round ends |
| P-LOOSE | A piece is left loose on the field | -50 per piece | when the round ends |
| P-CROSS | The robot crosses into the opponent's field | -50 each time | during play |
| P-TOUCH | The team touches the robot outside the Starting Plot | -50 each time | during play |
| P-CARRY | The robot carries more than 3 pieces | -300 each time | during play |
| P-FIELD | More than 3 loose pieces on the team's own field | -300 each time | during play |
| P-HIT | The robot interferes with the opponent's robot through lack of control | -100 each time | during play |

Interfering on purpose means disqualification.

## Details that change how you play

- The 3-inch tape line may be touched. Going past it is a crossing. Two lines lie side by side: yours, then the opponent's. We count the opponent's line as crossed, which is our strict reading ([reading 24](rule-interpretations.md)).
- Both robots may drive anywhere inside the nursery.
- Pieces may be carried in any mix: 3 blocks, or 2 blocks and a cone, and so on.
- Building order is free: one tree at a time, all first blocks first, or a mix.
- Throwing pieces into a container is allowed, but the touch penalties still apply.
- A robot stuck on the bumper that has to be lifted off by hand costs a P-TOUCH.
- Inside its own Starting Plot a robot may be turned, repaired or changed at any time during the game.

## Robot limits

| ID | Limit | Value |
|---|---|---|
| B-SIZE | Size at the start | fits in a 20 x 20 x 20 in cube; may unfold later |
| B-DC | DC motors | at most 8 |
| B-SERVO | Servos | no limit |
| B-VOLT | Voltage | at most 12 V, battery powered |
| B-ONE | Robots | one per team, may not split into several |
| B-RADIO | Driving | wireless only |
| B-DRIVERS | Controllers | up to 2 people driving the one robot |
| B-LANG | Programming language | any |

## How the whole project is judged (100 points)

| Part | Points |
|---|---|
| Master Game | 75 |
| Knowledge and engineering | 10 |
| Engineering book | 5 |
| Teamwork | 5 |
| Overall presentation | 5 |

## Official documents

- [Field plan with measurements](https://geniuscountries.s3.us-east-2.amazonaws.com/Robotics_FieldMeasures.pdf)
- [Layout poster](https://geniuscountries.s3.us-east-2.amazonaws.com/Robotics_Layout.pdf)
- [Tree building poster](https://geniuscountries.s3.us-east-2.amazonaws.com/Robotics_Game.pdf)
- [Rules and penalties poster](https://geniuscountries.s3.us-east-2.amazonaws.com/Robotics_Rules.pdf)
