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
orthophoto, and a whole hamlet of up to 200 buildings takes one age. In Liguria and Cesena a whole
[census section](building-types.md#the-census) does as well, so the newer houses of an old one are
drawn old, about a third of them where Tuscany's dated footprints check the same rule, and the few
old houses of a new one are drawn new. The census gives Cesena's homes their floors too: the mix in
each section is the real one, but which house is the tall one is a guess by footprint. Where a dated footprint reaches, 1954 is
the only line it draws: a town house of the 1930s is as old as a medieval one, and is drawn as a `borgo`
house or a `palazzo`.

## City walls are gaps where OSM draws a path on their line

OSM maps a city wall ([City walls](features-roads.md#city-walls)) as a line, and some footways on
the same nodes or under 0.75 m beside it: the walk round the Castello del Piagnaro at Pontremoli,
the pavement of Via Dogana Vecchia and the south of Via Cittadella at Sarzana. The wall is left out
along those, as no data says which side of it the path runs. A wall with no `height` tag stands 4 m
high and every wall is 0.7 m thick, however thick the real one is; a wall that holds up a terrace
rises its height over the ground on its line, so it stands proud of the terrace too.

## River widths are a rule's, not a survey's

A stream's width by reach lies between what its LiDAR floor and its catchment give ([Width, bed
half-width and depth](features-water-widths.md#width-bed-half-width-and-depth)), so a reach far off
what its catchment gives comes out nearer it. Against [the beds the orthophotos
show](features-water.md#the-beds-the-orthophotos-show) 21 reaches average 0.96 of the width seen,
two in three within a factor of 1.4: the widest gravel comes out narrow (the Torrente Osca's fan,
8–47 m, is drawn 18 m wide, and the Aulella's 30 m at Gragnola 22), and a wooded gorge wide (the
Aulella's 10 m at Codiponte is 16, and the Magra's 8–12 m over the 5 km below Previdè 16–20). Where
the terrain shows no channel (Liguria's 5 m cells, the 10 m DTM on the Apennine ridge, a way under
100 m long) the width is mostly the catchment's. A stream that drains under 2 km² keeps 4 m of water
where OSM names it and 2 m where it does not.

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
Tassonaro and its tributaries, as no piece of the Aulella, 122 m west of it, runs through it.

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
sheets of 2010–12 draw the trees as they stood then, without the woods grown since. Past them, and
over all of Cesena's map, CHMv2 draws about half the trees outside the woods, a quarter of those
where no tree stands (its gate figures, measured in Toscana, in [Canopy height where no LiDAR
flew](sources-land-cover.md#canopy-height-where-no-lidar-flew)). A tree under 3 m stands on neither
map: the young trees of a new park, and Romagna's low orchards.

## Tree species are drawn at shares, not mapped tree by tree

No open source maps them tree by tree, so each tree's is drawn from its seed at the shares of the
ground it stands on: in Liguria's woods those of the forest type mapped there (`FOREST_MIXES` in
`src/render/forest-kinds.ts`), on Cesena's map those of its hills' faces, valley floors, banks,
pinewoods and plantations (`CESENA_MIXES` in `src/render/cesena-kinds.ts`), elsewhere the forest
inventory's by land cover, height and aspect (`speciesAt` in `src/render/tree-species.ts`). So a
Ligurian beech wood stands where it stands, its edge to the survey's few metres, and a Tuscan or
Emilian beech wood or chestnut grove has its mix, not its edge.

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

### Everywhere else on Lunigiana's map

On the built map the beech's share of the woods' trees with no forest type is 0% below 400 m, 1.3%
at 400–800 m, 15.6% at 800–1000 m, 57.3% at 1000–1200 m, 90.5% at 1200–1400 m and 98.5% at 1400–1600
m, against the inventory's 0, 0–1, 16, 55, 89 and 100% (`trees.map-test.ts`); the oaks' 33.5% below
200 m, 35.1% at 200–400 m, 20.0% at 400–800 m, 20.3% at 800–1000 m and 11.6% at 1000–1200 m against
its 39, 26, 18, 23 and 10%. The rest of the broadleaf takes the inventory's shares by height
(`REST`): the robinia 43% of it below 200 m and 16% at 200–400 m, the hop-hornbeam 15–29% from 200 m
up, the alder 9% below 200 m and a fifth over 1000 m, the hazel, ash and the like up to 14%, and the
chestnut the rest; on the built map they stand within 5 points of the inventory's shares of all the
woods' trees in each band from 200 m up (`trees.map-test.ts`). Below 200 m the robinia and the
chestnut stand at 22 and 21% of the woods' trees against the inventory's 15.6 and 14.8%: its poplars
and willows away from the banks (10% of its points there, 0.5% of the map's trees) and part of its
oaks (41% against the map's 33.5%) are drawn as the rest of the broadleaf, which the two share as
the inventory's points do. The 19 holm-oak points the inventory holds in the 14 Lunigiana comuni
(Aulla, Fosdinovo, Podenzana, Mulazzo and Casola, 100–600 m) are left out, so no holm oak stands in
Tuscany's woods. A tree out of the woods is a chestnut 7 times in 10 and else the rest of the
broadleaf (`OPEN`, a design value: no source names those trees). The black pine and Douglas fir of
the plantations draw as the conifers' cone. The riparian kinds, poplar and willow, stand only within
18.5 m of the bank of a stream 4 m wide or more or of a river polygon (`RIPARIAN`, `siteAt`), the
most the tiles' 32 m
halo allows past the widest bed: half the inventory's poplar and willow points stand further out (24
m their median, 130 m their 90th percentile), as do Regione Liguria's mapped riparian woods (34 m in
its 2025 forest types). Those shares are the inventory's over all the trees by a bank, so they
replace the species of a broadleaf or mixed wood's tree, or of one out of the woods, but not of a
conifer wood's. The alder, as common by the banks as the poplar, is drawn by height alone (`REST`),
never by a bank: a bank's trees are poplars and willows, so Tuscany's banks stand short of alders. A
wood's snags, 7.2% of its trees, are drawn where the seed falls, not where the dead stand (on
Cesena's map too).

### On Cesena's map

Nothing open maps its woods by species, so each ground takes one mix from the region's forest
inventory ([Forest inventories](sources-land-cover.md#forest-inventories-for-constants-only)): the
inventory's mix for the whole province, not that wood's own. Of the built map's woods' trees 40% are
oaks, 26% hop-hornbeams, 16% the rest of the broadleaf (field maple, flowering ash, cherry), 8%
conifers, 5% chestnuts, 2% robinias and 2% poplars (1 tree in 20 counted).

- **The hills**: oaks first on the faces turned south, hop-hornbeams on those turned north, whatever
  the height: the play area's woods end at about 700 m, under the beech's belt, so no beech stands
  there. A chestnut is 1 tree in 20, strewn, where the real ones stand in groves. The mix
  changes at once where a slope turns from south to north.
- **The valley floors and the plain**: a wood below 200 m on a square rising under 4% (`FLOOR`)
  takes the mix of the floors' woods, of which the region's land use puts 44% in willow and poplar.
  A terrace's oak wood has too many poplars, and a poplar plantation, which that land use maps (55
  ha), is not drawn as one.
- **The banks**: 58% of the trees on a bank (`BED`, the reach of the riparian kinds above) are the
  river beds' poplars, willows, robinias and the like, in a broadleaf or mixed wood or out of one;
  the others, and a conifer wood's trees, keep their ground's. The alder, rare on the Savio below the mountains, is left out.
- **The conifer woods**: under 50 m the coast's pinewoods, 87% pines; above it the hills'
  plantations, mostly black pine, which draws as the conifers' cone.
- **Out of the woods**: a tree is a pine at 14%, a poplar at 10%, an oak at 9% and else the rest of
  the broadleaf, which stands for the limes, planes, maples and ashes: the means of the censuses of
  public trees of Ravenna ([Bilancio arboreo
  2021–25](https://www.ilrestodelcarlino.it/ravenna/cronaca/i-polmoni-della-citta-aumentato-aefb81be))
  and Rimini
  ([2010](https://www.newsrimini.it/ultima-ora/censiti-42-000-alberi-in-citta-soprattutto-tigli-e-platani-i-dati-online),
  which names no oaks), facts only, since Cesena publishes none. Drawn tree by tree, they mix within
  an avenue that is all one kind, and Cervia's and Cesenatico's pinewood avenues have too few pines.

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

## Comano's lake by the embankment is dry

Lago Paduli stands at 1,149.7 m,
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
