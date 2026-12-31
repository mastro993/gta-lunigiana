# Known data limitations: buildings, water and trees

## The surveys are of 2019 and 2009

**The surveys are of 2019 and 2009** on lucido (the DBT of 2010 joined with Pontremoli's part,
#24) and map the villages, the settled valleys and the Carrara side; OSM fills the rest (huts,
quarry sheds). On Fivizzano the 2019 sheets map a small share of the play area and none of
Sillano Giuncugnano's, and the DBTs of 2011 of Minucciano and Giuncugnano map more beyond the
sheets; OSM fills the rest, at its `height` tag or the default 6 m. On Fosdinovo the 2019 sheets
map a smaller share still, the 2009 sheets its south-east round Castelpoggio and the NC5
Liguria's comuni; OSM fills the rest. On the Cisa's part no sheet of the 2019 CTR maps the ground
(`pnpm coverage cisa`), so its buildings are the CTR 1:10 000 of 2010's,
from 10 sections, and OSM's where those map none. Two sources' buildings meet where one's mapped
area ends, and one sharing
less than half the smaller one's area with the other's stands beside it: OSM's shed 700765347
stays, 41% of it over the CTR unit −284056252255569 ([One record and the sources' priority](features-buildings.md#one-record-and-the-sources-priority)). Road
widths fall back to the class width where no survey has a road surface (the SR445's pieces on
lucido without one keep its `lanes` width, 7 m), and a surface that spans several streets lends
its name to all of them.

## The older surveys draw less

The 2009 sheets draw no garages, and their ruins as lines: the map reads the closed ones as ruins
(all at the 2.5 m default, as they carry no elevation) and leaves out the open wall stubs. A sheet's
mapped area replaces OSM's buildings in it with those surveyed in 2009: about half the OSM ruins it
replaces stand inside a 2009 ruin, and most others lie within 10 m of a wall stub; some OSM
buildings it drops overlap no 2009 building (built since, ruins, or OSM's errors). Most units of the
2009 sheets take their height from the eave; the rest stand at their type's typical height. The DBT
counts a bell tower as one however its use is coded (Pontremoli's 2019 sheets call the 3 they share
with it churches), and its residual is fitted at Pontremoli alone. The CTR 1:10 000, which maps all
of Tuscany, merges terraces into one unit and lies about 1.9 m off the 1:2000, so a part lists it
only where nothing finer maps its buildings (Pontremoli's 9 sections, on the ground the part adds).

## A home's type is mostly inferred

No survey tells a villetta from a palazzina: height, footprint and place do ([Building types](building-types.md)), so a tall house may read as a small
block of flats. Where no dated footprint reaches (Liguria, Emilia-Romagna, and Tuscany's small or
recent buildings), age is a judgement too: the stone cores are discs traced by eye on the
orthophoto, and a whole hamlet of up to 200 buildings takes one age. Where one does, 1954 is the
only line it draws: a town house of the 1930s is as old as a medieval one, and is drawn as a `borgo`
house or a `palazzo`.

## City walls are gaps where OSM draws a path on their line

OSM maps a city wall ([City walls](features-roads.md#city-walls)) as a line, and some footways on
the same nodes or under 0.75 m beside it: the walk round the Castello del Piagnaro at Pontremoli,
the pavement of Via Dogana Vecchia and the south of Via Cittadella at Sarzana. The wall is left out
along those, as no data says which side of it the path runs. A wall with no `height` tag stands 4 m
high and every wall is 0.7 m thick, however thick the real one is; a wall that holds up a terrace
rises its height over the ground on its line, so it stands proud of the terrace too.

## River widths are one value per river

The Aulella's 12 m water and 26 m bed fit Gragnola better than the wooded channel at Codiponte; the
gravel bars of the Lucido at Pian del Molino are wider than its 22 m bed. The Vinca branch below
Vinca is one OSM way, so its 8 m fits the valley floor below the SP59 bridge but not the 3–6 m gorge
just below Vinca. The LiDAR still shapes the banks. The UCS gravel draws the Lucido's and the
Aulella's bars where they lie, but the water itself spreads only as wide as each river's bed: a
river runs wider only where OSM draws its polygon. The Rosaro's river part is 7 m of water in a 14 m
bed from Fivizzano to Soliera, where its gravel runs 10–28 m wide, and the wooded torrents' 6 m (the
Aulella's gorge, the Rosaro's streams, the Mommio, the Bardinello, the Pesciola) take one value from
9 to 49 km² of catchment. The Bardine's 12 m of water in a 26 m bed below Bardine are the 2010
orthophoto's; the 2023 one shows 6–10 m of water in a 6–25 m bed there, its bars grown over.

## Water areas are where OSM and the UCS draw them

A lake's level is the LiDAR's of 2010 and its outline OSM's, so a pond whose outline reaches up a
slope shows a muddy margin (the lake's own cover where the ground stands over the level), and a lake
the LiDAR reads no hollow under holds no water (the intermittent pond at Prati di Campocecina;
Zeri's UCS pond 9937), nor does a pool with no node all four of whose cells are water (the pool on
the Canale Doglio). The intermittent Bozzetti pond is always full; under Fivizzano's Arlia power
station forebay and a pond on a slope the LiDAR reads no hollow either, and its 7 × 9 m pond by
Pieve San Lorenzo and, on Aulla's part, two pools on the Torrente Arcinasso have no such node, so
they hold none ([Lakes, river polygons and the sea floor](water-areas.md#water-areas)). The
river polygon OSM draws by the Tassonaro's mouth, the edge of the Aulella's bed, follows the
Tassonaro and its tributaries, as no piece of the Aulella, 122 m west of it, runs through it. A
river polygon's water is its river's depth, so on Cesena's Savio, whose catchment the map holds only
4.7 km² of, it is a few centimetres deep, and dry over much of its polygons even in a spate
(`waterUnder`).

## Land cover is 1:10 000

The UCS polygons (0.5 ha minimum) generalise the edge between rock, pasture and wood, and their
woods take in the gardens and sheds on a hamlet's edge.

## A roof no survey maps reads as canopy, and past the 2021 model the canopy is older or coarser

The trees' canopy is Regione Toscana's 2021 surface model less the terrain, which holds whatever
stands over the ground: a roof is as high as a crown. The trees keep off the buildings the map
holds, so a building no survey and no OSM way maps (one built since their flights) may carry trees
on its roof, and a pylon or a mast reads as a lone crown and may get a tree, but for the lifts'
pylons: the trees keep off the pistes, the corridors under the lifts among them. Where the model
does not reach (Liguria's and Emilia-Romagna's ground in Lunigiana's tiles), Regione Toscana's LiDAR
sheets of 2010–12 draw the trees as they stood then, without the woods grown since, and past them
CHMv2 draws about half the trees outside the woods, a quarter of those where no tree stands (its
gate figures in [Canopy height where no LiDAR flew](sources-land-cover.md#canopy-height-where-no-lidar-flew)).
Cesena's canopy is the flat one: the woods and the olive groves the land cover draws have their
trees, and no hedgerow, lone tree or garden tree stands there, nor does a wood's clearing show.

## Tree species are drawn at shares, not mapped tree by tree

No open source maps them tree by tree, so each tree's is drawn from its seed at the shares of the
ground it stands on: in Liguria's woods those of the forest type mapped there (`FOREST_MIXES` in
`src/render/forest-kinds.ts`), elsewhere the forest inventory's by land cover, height and aspect
(`speciesAt` in `src/render/tree-species.ts`). So a Ligurian beech wood stands where it stands, its
edge to the survey's few metres, and a Tuscan or Emilian beech wood or chestnut grove has its mix,
not its edge.

### Where Liguria maps the type

A type's shares are its category's stem volume by species over the whole region ([The woods' types
in Liguria](sources-land-cover.md#the-woods-types-in-liguria)), not that wood's own; a variant's
second species, 25 to 50% of the canopy by the survey's definition, stands at 37.5%, and its main
tree at 37.5% or more (a hop-hornbeam wood's own share is 36%). The survey's manual charts the
riparian woods as one, most of it alder, so a poplar wood's 60% poplar, 25% willow and 7.5% each of
alder and robinia and a willow scrub's 80% willow are design values that keep its main tree over
half, and a robinia wood's 75% robinia (over half, the survey's key says; BS10X and BS10A, 512 and
261 ha of the Ligurian parts' polygons) is one too. `trees.map-test.ts` holds each type of 5,000 trees or more to its shares within 2 points. The
type outranks the riparian rule and the land cover: a tree on a bank in a mapped oak wood is an oak
or what else its type holds. The holm oak, evergreen, is a kind of its own where the survey names
it: half the trees of a holm-oak wood, and the second tree of a pine wood "var con leccio" (PC10A,
PC30A). Two variants share a type with woods of another second tree, so they draw as those do: a
hop-hornbeam wood with holm oak (OS20A, 58 ha of the Ligurian parts' polygons) draws its oaks
deciduous, as the hop-hornbeam woods with downy or mixed oaks, and a holm-oak wood with downy oak
(LE20C, 52 ha) holds the holm-oak woods' 2% of it. The hop-hornbeam, the alder and the robinia are
kinds of their own on the chestnut's crowns, each in its colours and on its days ([The woods'
leaves](../weather/leaves.md#the-look)). The hazel is not: a bush 3 to 6 m tall, it would stand as
tall as the measured canopy over it, so it draws as the rest of the broadleaf, and a hazel wood
(BS20X, BS20A, about 107 ha) as a mixed broadleaf wood. The Scots pine draws as pine. A tree in
Liguria off the mapped woods (a town's, a hedgerow's, a shrubland's) follows the rule below.

### Everywhere else

On the built map the beech's share of the woods' trees with no forest type is 0% below 400 m, 1.3%
at 400–800 m, 15.6% at 800–1000 m, 57.3% at 1000–1200 m, 90.5% at 1200–1400 m and 98.5% at 1400–1600
m, against the inventory's 0, 0–1, 16, 55, 89 and 100% (`trees.map-test.ts`); the oaks' 33.5% below
200 m, 35.1% at 200–400 m, 20.0% at 400–800 m, 20.3% at 800–1000 m and 11.6% at 1000–1200 m against
its 39, 26, 18, 23 and 10%. The rest of the broadleaf takes the inventory's shares by height
(`REST`): the robinia 43% of it below 200 m and 16% at 200–400 m, the hop-hornbeam 15–29% from
200 m up, the alder 9% below 200 m and a fifth over 1000 m, the hazel, ash and the like up to 14%,
and the chestnut the rest; on the built map they stand within 5 points of the inventory's shares of
all the woods' trees in each band from 200 m up (`trees.map-test.ts`). Below 200 m the robinia and
the chestnut stand at 22 and 21% of the woods' trees against the inventory's 15.6 and 14.8%: its
poplars and willows away from the banks (10% of its points there, 0.5% of the map's trees) and part
of its oaks (41% against the map's 33.5%) are drawn as the rest of the broadleaf, which the two
share as the inventory's points do. The 19 holm-oak points the inventory
holds in the 14 Lunigiana comuni (Aulla, Fosdinovo, Podenzana, Mulazzo and Casola, 100–600 m) are
left out, so no holm oak stands in Tuscany's woods. A tree out of the woods is a chestnut 7 times
in 10 and else the rest of the broadleaf (`OPEN_CHESTNUT`, a design value: no source names those
trees). The black pine and Douglas fir of the plantations draw as the conifers' cone. The
riparian kinds, poplar and willow, stand only within 18.5 m of the bank of a stream 4 m wide or more
or of a river polygon (`RIPARIAN`, `siteAt`), the most the tiles' 32 m halo allows past the widest
bed: half the inventory's poplar and willow points stand further out (24 m their median, 130 m their
90th percentile), as do Regione Liguria's mapped riparian woods (34 m in its 2025 forest types).
Those shares are the inventory's over all the trees by a bank, so they replace the species of a
broadleaf or mixed wood's tree, or of one out of the woods, but not of a conifer wood's. The alder,
as common by the banks as the poplar, is drawn by height alone (`REST`), never by a bank: a bank's
trees are poplars and willows, so Tuscany's banks stand short of alders. A wood's
snags, 7.2% of its trees, are drawn where the seed falls, not where the dead stand.

## Some names only exist on addresses

A street names the OSM way most of its addresses stand by within 100 m (by the nearest vertex, not
segment), and each other way more than half of whose votes, 2 or more, are its. A way of a street
drawn as several ways stays unnamed where only one of its addresses stands by it, or where no
street holds more than half of its votes, and the driveways that reach a street's houses take its
name, since the vote reads the nearest vertex. A way two streets vote for goes to the one with more
votes, an address over 100 m from its road names nothing, and no address names a path or steps (a
sidewalk, a lane OSM leaves unnamed, a stair)
([Features: roads, rail, barriers, POIs](features-roads.md)).
Culverted waterways are dropped, but under a CTR rail bridge; at-grade crossings imply a culvert
instead.

## The named streams' width is a guess

A stream OSM names is 4 m wide wherever the build measured none ([Width, bed half-width and depth](features-water-widths.md#width-bed-half-width-and-depth)), the Torrente Tassonaro among them, though it drains 19.4 km² at its
mouth, as much as the wooded torrents of 6 m (the Pesciola, 4 m until #18's review, was measured on
the orthophoto and drawn 6 m wide since): the Canale di Campiglia runs in a channel about 2.5–3 m
wide by Gassano on the 2023 orthophoto, and its protected bed, 3 m either side, takes its CTR bridge
out to 17.5 m (the bridge is 6.7 m). On Bagnone's part the Bagnone's, the Redivalle's and the
Acquetta's widths were measured, and the Mangiola's and the Caprio's were not.

## Comano's widths are the 2023 flight's, and its lake by the embankment is dry

The Taverone's and the Rosaro's classes above Bagnone's seam and y 13000 (issue #23) are read on the
2023 orthophoto at 42 sections, most of the heads under closed canopy (5 of 12 sections of the
Taverone's show a bed, 1 of 5 of the Rosaro's), so the heads' 4 m is the named streams' rule, not a
measure; the Taverone's east branch above the Luscignano's mouth shows its bed on the 2010 flight
alone (3–6 m at 10 of 30 sections). The Taverone's class goes by the km of watercourse OSM maps
draining into a way, which follows how densely OSM maps each valley's rivulets: its north branch,
15–17 km² at 389–520 m with 5–6 m of bed at 2 of 6 sections, drains as much as the main stem's open
bed at Comano and takes the river's 7 m and 7 m of bed half-width. Lago Paduli stands at 1,149.7 m,
its spill and the surface model's flat 1,150.2 m, where Wikipedia gives its altitude as about 1,157
m and its area as 38.6 ha (OSM's ring holds 28.3, a quarter of its nodes banks over the level); and
the embanked lake by Comano (OSM 93725288) is dry for the 10 m DTM's coarse embankment ([Lakes, river polygons and the sea floor](water-areas.md#water-areas)).

## The Aulella is calibrated at Soliera alone

The Soliera gauge's flows over its 208 km² set the discharge per km² everywhere, but the map's
catchments are its own D8's and the streams `OFF_MAP` brings in, which read under the gauge's 208 at
its sample, as the gauge's delineation is larger than the DTMs' (`water.map-test.ts` holds the
Aulella at the 10 m DTM's basin, [The checks on the catchments](water-carving.md#the-checks-on-the-catchments)). Above the Rosaro's mouth the
Aulella carries what the map's own D8 gathers and the Fosso Carpineto's 1.7 km² from beyond the
notch at x 6000, so it runs shallower there than a basin reaching Soliera would make it.

## The streams from beyond the grid come in at one point each

**The streams from beyond the grid come in at one point each** (`OFF_MAP` in `off-map.ts`,
issues #19, #22, #23, #24, #25 and #26): what a D8 on a 10 m DEM brings across the grid's edge down
each, and down the streams that join it before the play area, enters at one water sample of it
12 m inside the edge, so those tributaries carry only their own area in the map until they join
it. `OFF_MAP` leaves out the streams under 1 km² and those with no piece in the play area to carry
them, and its comment lists them ([Streams from beyond the grid](water-carving.md#streams-from-beyond-the-grid)). The gauge at Calamazza,
on the Magra a little below y 3900, is quoted at 932 km², not verified.
