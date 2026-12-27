# Materials: size, mass, friction, look

The physical data the simulator uses for every game element, with where each value comes from. Collected on 2026-12-24.

**How sure we are:** `official` = GENIUS page or field plan. `maker` = the manufacturer's or shop's own page. `listing` = the product page linked from the official site. `similar` = a comparable product, used where the listing has not been read yet. `computed` = arithmetic from the row's other values. `estimate` = engineering judgement; replace it with a measurement when real pieces are in hand.

## Game pieces

| Piece | Property | Value | SI | Source |
|---|---|---|---|---|
| Round block | Diameter x height | 3 x 1 in | 76.2 x 25.4 mm | official, [listing](https://www.amazon.com/dp/B0H2938GH3) (its text rounds to 75 x 25 mm) |
| | Mass | 3.32 oz per 48-pack | **2.0 g** | listing, computed; an upper limit if the weight includes packaging |
| | Density | | 17 kg/m3 | computed |
| Cone | Base diameter x height | 2.44 x 5.86 in | 62.0 x 148.8 mm | official, [listing](https://www.amazon.com/dp/B0D9MP24GD) |
| | Mass | 3.52 oz per 24-pack | **4.2 g** | listing, computed; an upper limit if the weight includes packaging |
| | Density | | 24 kg/m3 | computed, with the rounded tip |
| | Centre of mass above the base | 1.73 in | 43.9 mm | computed, with the rounded tip. So it tips over when it leans more than 35 degrees |
| | Tip | rounded | radius about 5 mm | estimate from the listing photo |

The blocks are flat pucks with crisp edges; two of them stack flush.

Both are white polystyrene foam with a visible bead texture. The official pictures show them blue, green, orange and yellow, and disagree with each other, so colour is a setting in the simulator.

A finished tree is 7.86 in (200 mm) tall and stands 3.1 in (78 mm) above the container rim. The cone's base is smaller than the block: it can sit 7.1 mm off centre before it hangs over the edge.

**These pieces weigh almost nothing.** A light touch moves them, and a gripper needs very little force: foam of this density starts to dent at about 35 kPa, roughly 3.5 N on a 1 cm2 pad. To press a block by a tenth of its height takes about 90 kPa, a cone 150 kPa. [How the simulator uses this](../design/physics-notes.md#foam-gives-way).

## Containers

| Property | Value | SI | Source |
|---|---|---|---|
| Outside at the top | 11.5 x 7.6 x 4.75 in | 292 x 193 x 121 mm | official |
| Inside bottom | 9.5 x 5.6 in | 241 x 142 mm | official |
| Wall slope | | 11.0 deg from vertical | computed for the inside, with the height in the listing |
| Outside height in the listing | 4.9 in | 124 mm | listing |
| Mass | 6.33 lb per 18 | 160 g | listing, computed |
| Wall thickness | | about 1.2 mm | computed |
| Thickness of the bottom | | about 3 mm | estimate |
| Radius of the corners | | about 25 mm | estimate |
| Rim | rolled lip | about 8 mm | estimate |

Smooth coloured plastic bins with rounded corners and a flat rolled rim, sold as a mix of red, blue, green, yellow, orange and purple. They are taped to the floor, so they do not move.

## Rocky Terrain

The linked product is a rubber cable protector, not rocks.

| Property | Value | SI | Source |
|---|---|---|---|
| Official size | 10 in wide, 2 in high | 254 x 51 mm | official |
| Real segment | 39.8 x 9.7 x 2 in, 11 lb | 1010 x 245 x 50 mm, 5 kg | [listing](https://www.amazon.com/dp/B09QQ61TQ1), [maker](https://www.vevor.com/cable-ramp-c_10747/vevor-speed-bump-cable-protector-ramp-4pcs-2-cable-rubber-40-x9-7-x2-cord-guard-p_010474197621) |
| Flat top | about 4.5 in | about 114 mm | measured on the listing's end-on photo |
| Toe: a near-vertical lip at the foot of each slope | about 0.5 in | **about 13 mm** | same photo |
| Slope above the toe | | **about 29.5 deg** | computed from the sizes above |
| Segments across the field | 4, one of them cut | | computed |

The photo shows the bumper about 15 % taller than its stated 50 mm, so the profile is scaled to the stated size; read directly, the slope would be 33 deg.

Black rubber ramps with raised tread, bright yellow lid on top, square pockets in the ramps, a thin seam every 40 in. A wheel first has to climb the toe, then the slope: wheel size, grip and ground clearance decide whether a robot gets over.

## Field

| Property | Value | SI | Source |
|---|---|---|---|
| Inside | 141 x 141 in | 3.581 x 3.581 m | official and [maker](https://andymark.com/products/first-tech-challenge-perimeter-kit) |
| Outside | 143.3 x 143.3 in | 3.640 x 3.640 m | maker |
| Wall height from the floor | 12.3 in | 312 mm | maker (the plan says 12 in) |
| Wall | clear 1/8 in polycarbonate between black aluminium rails, 3 panels per side | 3.2 mm | maker |
| Tile, option A | [AndyMark](https://andymark.com/products/first-tech-challenge-field-soft-tiles), 5/8 in, 1.3 lb, gray EVA foam | 16 mm, 0.59 kg | maker |
| Tile, option B | [FlooringInc](https://www.flooringinc.com/shop/1-2-eco-soft-tm-foam-tiles-7500.html), sold as 1/2 in | about 11 mm, 0.45 kg | maker |
| Tile, official plan | 0.5 in | 12.7 mm | official |
| Visible seam spacing | about 23.4 in | 594 mm | computed |
| Tape | 3 in gaffer tape, 0.014 in thick | 76.2 x 0.36 mm | official width, maker thickness |

## Friction and bounce

Friction is written as static / sliding.

| Pair | Static / sliding | Basis |
|---|---|---|
| Foam on foam | 0.80 / 0.65 | published tests ([EPS geofoam study](https://library.geosyntheticssociety.org/wp-content/uploads/resources/proceedings/E.14.06%20EPS%20geofoam%20surface%20shear%20resistance.pdf)) |
| Foam on container plastic | 0.48 / 0.35 | same study; sliding value is an estimate |
| Foam on the yellow PVC lid | 0.65 / 0.40 | [published properties](https://michiganfoam.com/wp-content/uploads/2019/03/eps_geofoam_selected_engineering_properties.pdf) |
| Foam on floor tile | 0.70 / 0.55 | estimate |
| Foam on rubber | 0.90 / 0.70 | estimate |
| Foam on aluminium | 0.42 / 0.35 | estimate. Tests on two plastics and on steel gave 0.29-0.70 / 0.23-0.40. [Sources](../design/physics-notes.md#foam-gives-way) |
| Foam on a rubber wheel | 0.80 / 0.65 | estimate |
| Foam on the pads of a claw | 0.90 / 0.75 | estimate, for soft silicone or rubber |
| Foam on a chain or axle | 0.05 / 0.05 | our choice: they run along with the wheel and carry the foam on, which a fixed shape cannot do |
| Rubber wheel on floor tile | 0.90 / 0.75 | [informal tilt tests](https://www.vexforum.com/t/anyone-have-friction-coefficient-of-vex-wheels/19261), 0.67-0.93 |
| Rubber wheel on rubber ramp | 1.00 / 0.80 | estimate from a rubber-on-rubber table value |
| Rubber wheel on the PVC lid | 0.70 / 0.55 | estimate |
| Everything else | 0.40 / 0.30 | estimate |
| Bounce (restitution) of foam | 0.35 | estimate, range 0.2-0.5 |

The published foam tests used far more pressure than a 2 g block produces, so treat these as starting points.

## What to measure when the real pieces arrive

1. Weigh 10 blocks and 10 cones together, divide by 10.
2. Put a block on a tile, on the container plastic and on the gripper material, tilt slowly, note the angle where it slides. Friction = tan(angle).
3. Measure the bumper's toe, slope and flat top.
4. Measure the containers' inside bottom.

Each result replaces one row here and one value in the simulator's data file.
