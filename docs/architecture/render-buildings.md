# Rendering: buildings

A building is drawn by its type's recipe (`src/render/buildings/`) and varied inside it by its id:
the map gives it its type, its shared walls, its front and its house ([Building
types](../map/building-types.md)), and `lookOf` in `recipes.ts`
its roof and its colours. It draws the same in every tile, chunk and session, an annex as its house
does, and only into the chunk's solid and glow meshes: no texture and no material of its own.

## Recipes

**Recipes** are one module a group of families, each a table by type: `historic.ts` (old homes,
churches, towers and castles), `homes.ts` (villas, villette, blocks of flats, beach clubs),
`public.ts` (public buildings and shops) and `rural.ts` (farms, works, sheds, garages, ruins and
building sites). A recipe names its roof's forms and covers, its walls', shutters' and door's
colours, each a list the id draws from, a value listed twice twice as often, and its details;
`materials.ts` holds the lists they share. A villa and a villetta by the sea take a recipe of their
own (`SEASIDE` in `homes.ts`, [The coast](#the-coast)), and on Cesena's map a borgo house and a tower
house are plastered (`LOCAL` in `historic.ts`), as Romagna builds in brick, with no stone to show. The roofs' colours are orthophoto medians, the rest
design values (`palette.ts`); bare stone takes one of three sandstones, each darker, as it is or
lighter (`STONE`), so a borgo's walls differ.

## Roofs

**Roofs** (`roofs.ts`): `roofOf` works a building's roof out once, and the drawing
(`roof-mesh.ts`), the walls that climb to it (`piece.ts`) and `topOf`, the ridge the [see-through
cut](render-cut.md)'s sight line passes over, all read it.
- A footprint that fills more than 78% of its rectangle (`fillsBox` in `footprints.ts`) and is
  under 24 m deep takes its recipe's form: hipped, two slopes between gables, one slope, or a
  peak over the walls (towers and silos). No slope rises over 0.4 m a metre.
- One of right-angled wings (an L, a T, a U, a Z) splits into three rectangles at most
  (`wingsOf`), after the surveys' noise is dropped: edges under 0.5 m, jogs under 1 m and walls up
  to 20° off square; they leave 8% of the footprint bare at most. A wing whose whole end meets one
  as deep runs its ridge into that one's slope at the same eaves; the 24 m is each wing's. The
  wings stand a little off the outline's walls, so they close their own gables, and the walls stop
  at the eaves.
- Any other footprint is hipped all round (`hippedOver` in `skeleton-roof.ts`), whatever form its
  recipe draws (one slope too, as wings take gables): a slope at the recipe's pitch rises from
  every wall, and the slopes meet in ridges and hips along the outline's straight skeleton
  (`skeleton.ts`). The skeleton walks the walls in at one speed, settling every corner that meets
  a wall or another corner at the same moment, and checks what it found: every corner of a slope
  in its wall's plane, the slopes' areas adding up to the footprint's. Where it cannot settle a
  moment, or what it found fails the checks, the roof is flat: 3 outlines of the map, two of them
  crossing themselves. The eaves stand the recipe's overhang out from each free wall, two meeting
  on the line between their walls; past an outer corner sharper than a right angle each ends
  square, and so does one in a notch beside a shared wall that runs on ahead of it. The 24 m depth
  is the skeleton's: one whose slopes meet 12 m or more in is flat, and so is one its recipe lays a
  terrace on (`lookOf` in `recipes.ts`), as the recipes' terrace shares count these outlines among
  their flat roofs. 8,344 roofs are hipped so, 3,395 of them borgo houses', 14% of all the borgo
  houses.
- Every footprint with a courtyard is flat behind a parapet, 0.9 m tall or 15% of the walls. An
  industrial one never is: it takes a metal roof of 7° at most over any depth, and over a courtyard
  or an outline neither a rectangle nor wings fit one low slope. A greenhouse's glass roof covers
  any depth too, climbing 2.5 m at most. A ruin has no roof: its floor shows 1.5 m under its walls'
  top.
- A shared wall carries no overhang. A ridge ends on it in a gable, so where neighbours stand
  against a house's long sides its ridge turns to run along the street, and a hip is kept for the
  open end of a row. An outline hipped all round has a slope on it too, at the eaves, as no survey
  says where its gables are. Where a neighbour's wall is set in from the rectangle, so a roof over
  the whole of it would lie over the neighbour, the footprint splits if it can, and a metal roof
  follows the outline.

## Slabs

**Slabs** (piagne) cover a share of the old houses' roofs, the metati's, the churches' and the towers'
by place (`slabShare` in `historic.ts`), as counted on the 2023 orthophoto: 8% up to 6 km north of
Monzone, rising to 20% at 24 km (from Aulla to Pontremoli), and 68% in the Zerasco; none on Cesena's map.

## Openings

**Openings** (`facades.ts`): each type's rhythm (`RHYTHMS`) sets its storey, its windows and its
door. A wall of 2.5 m or more that no building shares carries columns of them (`columnsOf`), the
front's middle one over the door. A door (`doorOf` in `doors.ts`) stands at the foot of the column the
rhythm marks, on the terrain outside it, as high as its recipe's door and 0.2 m (`MARGIN`) under
the eaves at most; where the ground outside climbs so near the eaves that under 1.7 m is left, the
column has no door. The storeys count down from the eaves (`storeysOf`), so a
house's windows stand level all round it on a slope. The wall lanterns hang between the columns,
so the map build reads this module, and **a change to where a column stands is a rebuild**
(`pnpm maps`; `bake.map-test.ts` fails until then). `facades.ts` imports no recipe, so a change to
a roof's form, or to which of the palette's colours a type takes, is a reload.

What fills a window says what it is by its material code (`drawWindow` in `piece.ts`), and the
surface shader sets it in its wall and puts the sky in its glass
([Windows by day](render-surface.md#windows-by-day)): `pane` for glass (a shop's bays and a glass
door too), `shaded` for the glass a roller shutter leaves bare, `inset` for shutters, shut by day on
most homes, and for a ruin's and a building site's openings, which hold no glass, and `glass` for a
church's rose, which lies level with its front.

## Details

**Details** (`Details` in `materials.ts`, drawn by `details.ts`) are shapes a recipe asks for by
name, in vertex colours in the chunk's solid mesh, on the surveyed footprint and height. They move
no opening, so a change to one is a reload. Nothing in the sim meets them: they stand 1.1 m out of
the walls at most, but for a canopy and a veranda on posts. Those that take windows' places
(`Fittings`: the outside stairs, the front's, a barn's open front, the balconies, a beach club's
cabins) are worked out once, before the openings are drawn. The farms' and the works' have [a section
of their own](#farms-and-works).
- Chimneys stand by the ridge of three borgo houses in four, of every tower house, of two villette
  in three, of every other row house and, one or two, of a palazzo, a villa and three farmhouses in
  four, on an outline hipped all round by its longest ridge, else by its peak; a flat roof and an
  annex have none. `chimneysOf` (`chimneys.ts`) works out where they stand and how high, and the
  chimneys' smoke reads it too ([ambient life](render-effects.md)). The doors of 40% of the borgo
  houses and of every tower house, palazzo, church, tower and castle have round heads.
- Stone stairs (`stairs.ts`) climb to a first-floor door on one borgo house in eight: 30% ask for
  them, and four in nine of those have a wall for them. Half the farmhouses ask for them, and one in
  five has them. The door takes a window's place, on a wall that is not the front, where no building
  stands within 0.5 m of the stairs, no road at grade runs under them, no lantern hangs over them and
  the ground does not fall away so far that they would climb over 1.5 m a metre; the windows behind
  the flight are left out.
- A church or a chapel has a front (`church-front.ts`): a gabled wall 0.6 m over the roof behind it,
  with a rose window over an arched portal. It stands on the free gable its street runs by, else on
  the widest nave's, the western of its two ends, as churches face; under a roof with no gable it
  is a screen on the front, its gable rising 3 m at most from a flat roof's parapet, or from the
  eaves of one hipped all round to no higher than its ridge, so it stands over that roof as a
  gable's front does. 435 of the 509 churches and 397 of the 559 chapels that are no annex have
  one; the others' ends are round apses or stand against other buildings.
  The build hangs the wall lanterns on the surveyed wall, reading no recipe, so one on a front is
  drawn hanging from the front's face (`front-lamps.ts`), its light with it: nine stood inside it.
- A bell tower, and a tower under tiles, has a belfry (`towers.ts`): dark arches on every wall
  between two courses of stone, inside its surveyed height, and a cross. Its walls against other
  buildings have arches too, as those end far under them.
- A castle, and a flat tower, has merlons 1.1 m wide and 1 m apart on its parapet, round its
  courtyards too, but not on a wall whose neighbour rises to within 1 m of its own.
- A tower house has a course of corbels under its eaves (`courses.ts`), a palazzo, a town hall
  and a station a cornice there and a flat band over the ground storey, of limestone; none stands
  on a shared wall, but a cornice does where the neighbour ends 2.5 m or more under it. The band
  has no ledge: one under a texel deep caught the sun as a dotted line. A metato has its wood
  stacked by a wall.
- `topOf` is the walls' and the roof's alone: a chimney, a merlon or a front's gable is too slim to
  hide anyone, and opens no see-through cut.

## Modern homes

**The modern homes** (`homes.ts`) carry what lives on their walls and roofs, each by its id; an annex
has none of it but its house's shutters and terrace.
- **Balconies** (`balconies.ts`) hang on every upper storey, 1.1 m out: a slab and a railing 1 m tall,
  of painted iron or a plaster parapet, drawn as one panel (bars would be thinner than a texel). A
  row house has one over its door or none, a villetta a wide one too; a palazzina and a condominio
  have them front and back, one to a pair of windows or one all along the wall. They stand before the
  columns of windows the rhythm sets, whose windows open down to the balcony's floor. One is left out
  where its slab would hang lower than a door's head over the ground under it, or where another
  building, a road, a street lantern or a sign's board is in its way (`room.ts`). 18,500 of the 41,000
  homes that are no annex have some, 42,000 in all: nearly half of the villette have one storey alone.
- **Roller shutters** hang part-way down the windows of every palazzina and condominio, and of three
  villette and four row houses in ten, in place of leaves.
- **Garages**: a garage door, 2.5 m wide at most, stands on the wider side of the house's own, on a
  front of 5 m or more by a road (`garageOf` in `frontage.ts`): 3,800 villette, 1,250 row houses and
  1,700 palazzine have one. A shop's windows take the front instead. The `garage` type keeps its own
  recipe in `rural.ts`.
- **Terraces** (`terrace.ts`): a share of the flat roofs, 3,000 of them, is paved in pale stone behind
  an iron railing on the parapet, an outline that would be hipped all round counted among them and
  flat for one. 1,400 have an awning on four posts: an annex has none, nor a roof too narrow for
  one or with another unit standing in its place.

## The coast

**The coast** reads its place from the whole map's coarse land cover (`towardSea` in `seaside.ts`:
the way to the sea within 500 m), so a building looks the same whichever tiles are in memory.
- A villa or a villetta there is white or pale, with blue or green shutters, a wide balcony more
  often, and a terrace on every flat roof: 514 are, 170 of them with a terrace.
- A stabilimento (`beach-club.ts`) has a veranda of striped canvas on its longest wall toward the
  sea, 2.4 m out on posts, and changing cabins along its others but its door's: a row of doors in turn
  of the club's colour and white, in the windows' place, with a band of that colour round a flat roof.
  Of 152, 129 have cabins, 95 a wall to the sea and 59 the veranda; the others' would hang at a
  walker's head or over another building. No beach umbrellas stand on the sand: they would be up in
  January too, off the footprint and with nothing to stop a walker.

## Farms and works

**Farms and works** (`rural.ts`) read by what stands open and what the roof is made of (issue #165).
The counts are Lunigiana's, on 2026-12-29.
- A **farmhouse** draws outside stairs, a portico along its front and a loggia, each by its id: 2,327
  of the 4,834 that are no annex have one or more. The loggia is up to three arches at one end of
  the front's top storey, in the place of its windows, on a house of two storeys or more with no
  tenant, 2.6 m over the ground at least.
- A **barn** is one type drawn two ways, by its height. One whose walls stand 4.1 m or more over the
  ground before its front holds hay (a fienile): its front, of 5 m or more, is open on brick piers
  about 4 m apart, with a dark bay 3.2 m deep and stacks of hay behind them, and it has no door or
  window (`open-front.ts`; 510 of 2,452). The bay stands inside the footprint, so a walker stops at
  the front's line. A lower one holds animals (a stalla): it is shut, with its high windows and a
  tiled canopy 1.6 m out over its door. An annex, a barn with a tenant, one whose front holds a
  street lantern, one too shallow or too skewed for the bay and one the ground climbs over 1 m in
  stay shut too.
- A **works** has skylights along both slopes of its metal roof (`glass.ts`), a strip to every 6 m of
  slope, or panes in rows where the roof is one slope over an outline that is no rectangle: 1,741 of
  2,178 have some, the others being too shallow. A metal canopy hangs 1.8 m out over each of its
  doors (`over-door.ts`).
- A **greenhouse** has steel bars about 2.5 m apart between its panes, up its walls and over its roof,
  and a **silo** a steel hoop every 2.2 m (`courses.ts`). A `substation` keeps its plain walls.

## Fronts

**Fronts** (`frontage.ts`) show a building's use on its front's ground storey, by its sign
(`TRADES` in `signs.ts`) or its recipe (a house's garage: [Modern homes](#modern-homes)). The
frontage is worked out before the openings are drawn, and the windows it stands before are left out;
no column moves, so a change to one is a reload.
- A tenant's **sign** is a board over the door, 4.2 by 1 m at most, in two colours and with no text:
  the Poste's yellow and blue, a pharmacy's white and green under a green cross, a bar's red, a
  bank's green, a hotel's dark red, a tobacconist's blue. It hangs over the door's head, or before it
  under low eaves, 1.9 m over the ground at least, and the cross shrinks with it. A post
  office has its red letter box too. 2,061 buildings carry a sign, 1,077 of them with a board: most
  of the others are a `shopfront`'s shops, which have none.
- A shop's **windows**, 3 m wide at most, stand either side of its door, within 5 m of it, and all
  along the front of a `shopfront`. A bar's and a shop's have awnings, 1.1 m out, of one colour for
  one shop and of each shop's own in a row. A post office and a hotel keep their windows. The shop
  windows, like a portico's arches, end under the ceiling of the storey the street is on, the one
  whose floor is nearest the ground at the door, so the storey over it keeps its windows on a slope
  too, but for those behind the board.
- A town hall, and with no shop one palazzo in five and one farmhouse in four, has a **portico** along
  a front of 5 m or more: dark arches either side of the door, drawn on the wall, not cut into it.
- A school, a hospital, a barracks and a station have a board of their own on such a front, which a
  tenant's sign does not take. Over the door (`over-door.ts`), a school and a hospital have a canopy
  on posts, 2.6 m out, a barracks a small one, a town hall a balcony, and a town hall and a barracks
  the Italian flag, 2.4 m over the ground at least. A works and a shut barn have a canopy over each
  of their doors, on a front of any length. An annex has none of these.
- Nothing in the sim meets them, so an awning hangs 1.9 m over the ground at least (its valance
  shortens on rising ground, and where that is not enough it is left out), an awning or a canopy is
  left out where any of it would hang over a road, but for a canopy 3.5 m over it or more, as the
  tallest van is 2.65 m, and a canopy, a balcony or a flag where another building stands in its way
  (`room.ts`, which the outside stairs and the balconies ask too).

## Out of use

**Out of use** (`disused`): the shutters are shut, a shop's too, with no awning, the colours dull by
40% toward bare stone's, and no window or sign is lit.

The recipes cost about what the one box they replaced did (2026-12-27, against main at 860b5d89, an
M5 Pro). In Node (best of 5) the chunks within 500 m of five centres take 2% longer than main's on
average at most, the slowest tenth in Sarzana's dense blocks 0.12 ms longer, with these triangles:

| Round | Chunks | Mean | 90th percentile | Triangles |
|---|---|---|---|---|
| Monzone station | 153 | 0.87 ms (main 0.92) | 1.37 ms (1.42) | 585,000 (583,000) |
| Vinca | 162 | 0.71 ms (0.73) | 1.00 ms (1.02) | 584,000 (587,000) |
| Fivizzano | 190 | 0.82 ms (0.83) | 1.44 ms (1.46) | 722,000 (713,000) |
| Sarzana | 171 | 1.48 ms (1.46) | 2.46 ms (2.34) | 979,000 (922,000) |
| Aulla | 166 | 1.23 ms (1.22) | 2.44 ms (2.42) | 739,000 (728,000) |

The start holds its budgets on the production build (headless Chrome 159, three runs each in turn
with main): the desktop's first frame 0.58–0.60 s (main 0.58–0.59) and the phone's 5.50–5.51 s
(5.47–5.51), the phone's longest task 140–149 ms (140–145), 4.995 MB before it (4.994) and the heap
129–130 MB (129–130). The recipes add 6 KB gzipped to the download, which passed 5.0 MB by 439 bytes
until the train's panels, the last user of three's `ExtrudeGeometry`, gave it up (`across` in
`src/render/atr220.ts`) and its curves and shapes left the bundle.

`pnpm playtest drive` runs its 7.9 km at 60 fps with no frame over 16.8 ms, in 10 runs of 10. Before,
one frame of 33 ms came 100.7 s in, in 8 runs of 9 (main: 4 of 7), at V8's one major garbage
collection of the drive. The drive teleports the player on foot at 40 m/s, 0.7 m a frame, and the
audio took that for walking: 45 footsteps a second, seven audio nodes each, whose clean-up was half
of a 13.9 ms pause. Someone carried along while they stand makes no step now (`CARRIED` in
`src/audio/director/people.ts`), and the pause is 8.2 ms.

The borghi's and the monuments' details cost a little more (issue #162, 2026-12-28, against main at
b2af8757, an M5 Pro). Drawing the buildings alone of the chunks within 500 m of five centres takes,
in Node (best of 8):

| Round | Mean a chunk | 90th percentile | Slowest | Triangles |
|---|---|---|---|---|
| Monzone Alto | 0.27 ms (main 0.20) | 1.2 ms (0.8) | 1.9 ms (1.4) | 16,800 (13,700) |
| Vinca | 0.44 ms (0.28) | 1.5 ms (0.9) | 3.0 ms (1.8) | 25,700 (20,200) |
| Fivizzano | 0.27 ms (0.20) | 0.8 ms (0.7) | 1.5 ms (1.0) | 67,500 (61,700) |
| Sarzana | 0.51 ms (0.44) | 1.3 ms (1.0) | 2.4 ms (1.5) | 224,800 (217,000) |
| Pontremoli | 0.43 ms (0.34) | 1.1 ms (0.9) | 2.7 ms (1.9) | 141,300 (127,500) |

On the production build, three runs each in turn with main (headless Chrome), the heap stays 129–131
MB (129–131), the phone's first frame 5.55–5.64 s (5.52–5.62) and the desktop's 0.57–0.60 s
(0.60–0.61). The details add 4 KB gzipped to the download, 4.999 MB with them (4.995 MB).
`pnpm playtest drive` drops no frame: the slowest of three runs is 21.2 ms, the other two's 16.8 ms.

The town centres' fronts cost most where shops stand thickest (issue #163, 2026-12-29, against main at
87f39320, an M5 Pro). Drawing the buildings alone, chunk by chunk, within 500 m of five centres takes,
in Node (best of 10):

| Round | Mean a chunk | 90th percentile | Slowest | Triangles, panes too |
|---|---|---|---|---|
| Monzone Alto | 0.10 ms (main 0.10) | 0.3 ms (0.3) | 0.7 ms (0.7) | 17,000 (16,700) |
| Vinca | 0.14 ms (0.15) | 0.4 ms (0.4) | 0.8 ms (0.9) | 25,500 (25,500) |
| Fivizzano | 0.10 ms (0.08) | 0.2 ms (0.2) | 0.8 ms (0.7) | 74,600 (67,500) |
| Sarzana | 0.23 ms (0.14) | 0.6 ms (0.3) | 1.2 ms (0.8) | 257,000 (239,400) |
| Pontremoli | 0.18 ms (0.13) | 0.4 ms (0.3) | 1.1 ms (0.7) | 191,700 (168,300) |

On the production build, three runs each in turn with main at 39e04627 (headless Chrome), the heap
stays 134–135 MB (134–135) and the first frame 0.61–0.62 s (0.62–0.65); the fronts add 3 KB to the
download. `pnpm playtest drive` holds 16.8 ms in 6 runs of 6 (main: 5 of 6, one frame of 33.4 ms). A
drive through Sarzana (`--route=-14600,-6300,-13400,-5200,-14300,-4500,-12900,-6300`) holds it in 11
runs of 12 (main: 10 of 12); the others, in one stretch on a busy machine, had a frame of 116.7 ms
(main: 50 and 33.3 ms).

The modern homes' and the coast's details cost most where villette and blocks stand thickest (issue
#164, 2026-12-29, against main at bf53b6db, an M5 Pro). Drawing the buildings alone, chunk by chunk,
within 500 m of six centres takes, in Node (best of 12):

| Round | Mean a chunk | 90th percentile | Slowest | Triangles, panes too |
|---|---|---|---|---|
| Sarzana | 0.78 ms (main 0.75) | 1.8 ms (1.8) | 3.0 ms (4.4) | 295,400 (241,300) |
| Sarzana's villette | 0.22 ms (0.16) | 0.6 ms (0.4) | 1.0 ms (0.8) | 83,500 (64,800) |
| Aulla | 0.22 ms (0.19) | 0.6 ms (0.5) | 1.1 ms (0.7) | 63,100 (51,300) |
| Fivizzano | 0.32 ms (0.27) | 0.9 ms (0.7) | 1.7 ms (1.8) | 83,000 (74,500) |
| Marina di Carrara | 0.33 ms (0.23) | 0.7 ms (0.5) | 1.0 ms (0.7) | 91,600 (72,100) |
| Fiumaretta | 0.43 ms (0.25) | 1.2 ms (0.6) | 1.4 ms (0.9) | 70,600 (49,800) |

Asking whether a road runs under a wall looked at every road of the tile, for the awnings and the
canopies too; `stretchesOf` in `room.ts` grids their pieces once a tile, which took Sarzana's mean
from 1.3 to 0.8 ms.

On the production build, three runs each in turn with main (headless Chrome), the heap is 135 MB
(134) and the first frame 0.64–0.66 s (0.63–0.65); the details add 2 KB to the download.
`pnpm playtest drive` holds 16.8 ms in 9 runs of 9, as main does: three through Sarzana (the route
above), three along the coast
(`--route=-11800,-12600,-11100,-12250,-10000,-12250,-8700,-12950,-8000,-13350`) and three on its own
route.

The farms' and the works' details cost little (issue #165, 2026-12-29, against main at bf53b6db, an M5
Pro). Drawing the buildings alone, chunk by chunk, within 500 m of six centres takes, in Node (best of
10):

| Round | Mean a chunk | 90th percentile | Slowest | Triangles, panes too |
|---|---|---|---|---|
| Monzone, (0, 0) | 0.23 ms (main 0.22) | 0.5 ms (0.5) | 1.8 ms (1.8) | 26,700 (26,100) |
| Farms north of Aulla, (−10585, 8103) | 0.05 ms (0.04) | 0.1 ms (0.1) | 0.3 ms (0.2) | 7,400 (6,200) |
| Fivizzano | 0.33 ms (0.32) | 0.9 ms (0.9) | 1.8 ms (1.8) | 67,800 (67,600) |
| Sarzana | 0.67 ms (0.68) | 1.8 ms (1.8) | 3.3 ms (3.4) | 176,200 (175,400) |
| Santo Stefano's works, (−15377, −2379) | 0.13 ms (0.08) | 0.3 ms (0.2) | 0.9 ms (0.4) | 23,800 (17,100) |
| Carrara's works, (−11678, −8212) | 0.09 ms (0.07) | 0.2 ms (0.2) | 0.3 ms (0.3) | 17,500 (15,100) |

On the production build, three runs each in turn with main (headless Chrome), the heap stays 134–135
MB (135–136) and the first frame 0.61–0.63 s (0.62–0.64); the details add 1 KB to the download.
`pnpm playtest drive` holds 16.8 ms in 2 runs of 2 (main: 2 of 2), and so does a drive through Santo
Stefano's works (`--route=-15900,-2900,-14900,-1900,-15600,-1400,-14800,-2800`) in 3 runs of 3 (main:
3 of 3).

The roofs hipped all round cost most in the old towns, where they stand thickest (2026-12-31, against
main at 0d1df81a, a Ryzen 7 9800X3D with a Radeon RX 9070 XT, the machine busy with other work, so
each run went in turn with main's). Drawing the buildings alone, chunk by chunk, within 500 m of five
centres takes, in Node (best of 10, three rounds):

| Round | Mean a chunk | 90th percentile | Slowest | Triangles |
|---|---|---|---|---|
| Pontremoli | 1.09–1.12 ms (main 0.87–0.92) | 2.3–2.6 ms (1.9–2.0) | 7.5–8.1 ms (4.6–4.9) | 156,100 (153,200) |
| Bagnone | 0.44 ms (0.36–0.37) | 1.0 ms (0.9–1.0) | 4.8–4.9 ms (3.4–3.5) | 45,700 (44,700) |
| Filetto | 0.36 ms (0.29–0.30) | 0.8 ms (0.6–0.7) | 1.8 ms (1.4) | 44,200 (43,800) |
| Vinca | 0.72–0.74 ms (0.59–0.60) | 2.0 ms (1.6) | 4.2–4.4 ms (3.3–3.4) | 27,200 (26,500) |
| Sarzana | 1.36–1.37 ms (1.15–1.19) | 2.9 ms (2.4–2.5) | 4.6–5.0 ms (3.3–3.6) | 236,500 (233,200) |

The skeleton is most of it: the map's 77,988 outlines of five corners or more take 1.6 s together,
the largest palazzi's 0.6 ms each. A reflex corner works out once when it reaches each wall's line,
which took the whole map from 5.4 s. The time grows with the square of an outline's corners or
faster, so an arc of 402 corners takes 17–19 ms (one of 202, 3.4–3.7 ms), but only 2 outlines
hipped all round have more than 128. A chunk works its skeletons out each time it is built, on the
way back to it too.

On the production build, three runs each in turn with main (headless Edge 159), the first frame is
0.77–0.79 s (0.78–0.81, and one cold run of 1.68 s), the heap 139–140 MB (139–141) and the 95th
percentile frame 16.8 ms (16.8); the skeleton adds 3 KB to the download, 5.005 MB (5.002). A drive
through Pontremoli's old town on the dev build
(`--route=-19200,23400,-19750,23950,-20300,24500,-19750,23950,-19200,23400`) holds 17.0–17.1 ms at
its slowest in 3 runs of 3, as main does.
