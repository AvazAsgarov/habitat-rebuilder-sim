# Field geometry

Places and distances come from the official [field plan](https://geniuscountries.s3.us-east-2.amazonaws.com/Robotics_FieldMeasures.pdf), which is more exact than the "12 ft x 12 ft" posters. The simulator reads these numbers from one place, so a rule update means changing one file.

Origin: the left end of the container wall, seen from above with the containers at the top. `x` grows to the right, `y` grows from the container wall towards the starting plots. Everything is measured inside the perimeter.

| Element | x (in) | y (in) | Size (in) | Size (m) |
|---|---|---|---|---|
| Playing area | 0 to 141 | 0 to 141 | 141 x 141 | 3.581 x 3.581 |
| Blue planting area | 0 to 67.5 | 0 to 71 | 67.5 x 71 | 1.715 x 1.803 |
| Blue border tape | 67.5 to 70.5 | 0 to 71 | 3 wide | 0.076 |
| Red border tape | 70.5 to 73.5 | 0 to 71 | 3 wide | 0.076 |
| Red planting area | 73.5 to 141 | 0 to 71 | 67.5 x 71 | 1.715 x 1.803 |
| Rocky Terrain (bumper), official size | 0 to 141 | 71 to 81 | 10 wide, 2 high | 0.254, 0.051 |
| Shared Nursery, tape included | 40.5 to 100.5 | 81 to 141 | 60 x 60 | 1.524 x 1.524 |
| Side lane, each side | 16.5 wide between plot and nursery | 81 to 141 | 16.5 | 0.419 |
| Blue Starting Plot, tape included | 0 to 24 | 117 to 141 | 24 x 24 (21 x 21 inside the tape) | 0.610 (0.533) |
| Red Starting Plot, tape included | 117 to 141 | 117 to 141 | 24 x 24 (21 x 21 inside the tape) | 0.610 (0.533) |

- Perimeter: 12 in high; the mat is 0.5 in thick, so 11.5 in stands above the mat. The real AndyMark kit is 12.3 in high, see [materials.md](materials.md).
- All tape is 3 in wide. The nursery has tape on its two sides and along the bumper.
- Check across the front: 24 + 16.5 + 60 + 16.5 + 24 = 141. Check across the back: 67.5 + 3 + 3 + 67.5 = 141.

## Containers

Four per side against the back wall, 11.5 x 7.6 in at the rim, 4.75 in deep, and 2 in smaller at the inside bottom (9.5 x 5.6 in). The plan says "equally distributed, about 6 inches in between on the floor". Spreading the four bases evenly over 67.5 in gives gaps of (67.5 - 4 x 9.5) / 5 = 5.9 in at the floor and 3.9 in at the rim, which matches the note. The simulator uses that.

What this means for building: two 3 in blocks need 6 in of the 9.5 in floor length. Shared evenly, that leaves about 1.2 in (3 cm) between the trees and at each end, and 1.3 in in front and behind. That is the whole margin before a -20.

## Two sizes taken from the real products

The official page gives round numbers and links to the products. Where they differ, the simulator uses the product, because that is what will stand on the field ([reading 34](rule-interpretations.md)).

| Size | Official text | Real product, used here |
|---|---|---|
| Container depth | 4.75 in (120.7 mm) | 4.9 in (124.5 mm) |
| Bumper width | 10 in (254 mm) | 245 mm |
| Bumper height | 2 in (50.8 mm) | 50 mm |

The bumper keeps its official 10 in of floor in the plan, so nothing else moves: it lies in the middle of that strip.

## One number in the plan that does not add up

The plan labels the distance from the container wall to the bumper "47.5 inch". With a 141 in field, a 10 in bumper and a 60 in nursery it has to be 141 - 60 - 10 = **71 in**. The layout poster agrees with 71: it shows about 5 ft (60 in) between the containers and the bumper, and with 7.6 in containers 71 in leaves 63.4 in. We use 71 and list this in [rule-interpretations.md](rule-interpretations.md).
