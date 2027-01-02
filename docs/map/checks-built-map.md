# Checks: the built map and its files

The checks over the whole built map are map checks: `*.map-test.ts` files, which `pnpm test:map`
runs and `pnpm check` and CI run after `pnpm test`. `pnpm test` keeps only checks that read the
tiles and features round named spots, mostly Monzone station, so what it checks does not grow with
the map ([architecture.md](../architecture/checks.md)). Run `pnpm test:map` after every `pnpm map`.

## Seams

`src/sim/map/__tests__/seams.map-test.ts` checks that the A15's two carriageways, the SS62 and the
Pontremolese's running track each run unbroken from where they leave the Cisa's play area, the
A15's two Valico bores at (−15786.5, 34330.5) and (−15755.2, 34316.5), the SS62 at (−15981.9,
34510.6) (way 71594182) and the rail's two Borgallo tracks at (−25617.6, 32106.9) and (−25612.5,
32107.8), each on the outline, to south of the overlap with Aulla's part (y 11900), across it (y
13000), Bagnone's seam (x −13500) and the part's own seam (y 26000) (issues #24's and #25's
acceptance): the pieces joined where they share a vertex (the SS62's by its roundabouts, primary
pieces with no ref) make one chain that holds the ends, reaches south of y 11900 and crosses y
26000, 13000, 11900 and x −13500, and no other chain of the line's own has a vertex north of y
11900; each crosses the seams, found by geometry. At the Cisa the A15 has the works' contraflow:
two `motorway_link` ways (1306211675 and 1306211673), the carriageway between them mapped as a
closed `service` way (91436225, `access=no`) and 7 two-way motorway pieces (91436259, 91436943,
122617264 and the Diramazione's 72603680, 157169363, 237655814 and 608037494), and the Parma
carriageway's 3 pieces north of the crossover share their vertices with the link, so the A15's
pool adds the slip roads that start and end on A15 pieces (the two crossovers) as links, and the
two carriageways join into one chain at them; a directed-reach check drives each carriageway
from its Valico bore to south of y 11900 and east of x −13500 over the oneway pieces, and the set
of two-way A15 pieces is pinned. Without the crossovers the test fails, as the pool before them
did (it took only A15-ref motorway pieces, which y 26000, an interior seam now, no longer
bounds).

## `map.map-test.ts`

### The whole map's heightmap, spawns, villages and walls

`src/sim/map/__tests__/map.map-test.ts` (its profiles checks in `profiles.map-test.ts`) checks the
built map, read whole (`wholeMap` in `src/tools/map-file.ts` joins its tiles back into one
heightmap, wall list, tree list, land cover and list of each layer of vectors, every feature once,
in the whole map's order, each road its attributes and its line), as `rail.map-test.ts`,
`railway.map-test.ts` and `clearance.map-test.ts` read it: heightmap coverage (every listed node
above −70 m, the floor set by the −71.8 m junk Emilia-Romagna's DTM gives outside its region, and at
most 2165 m, Monte Cimone, the northern Apennines' top, in whole decimetres; bounds no part's ground
reaches, so a new part moves neither: the lowest nodes are the sea floor off Lerici in the coast's
tiles, −16.0 m at (−15248, −15000), and the Gulf of La Spezia's in Sarzana's box, beyond its play
area, −11.0 m at (−22856, −8500)), spawns clear of walls and off traffic lanes (a spot's walls read
on its ground's level, as the build's clearance and the game's bodies meet them: Aulla's spot by Via
Chiosi (−13593.1, 4595.9) lies under the A15's twin viaducts 136414829 and 311245878, between their
parapets at 98.2 and 99.6 m, over its ground at 86.8 m; and a car's corners at least the lane's half
width less 0.15 m off a lane, as the spot and the graph's nodes are each written to 0.1 m: Aulla's
spots by Via Osca 243561892 and road 697041771 read 0.06 m in), with parking in the district each
village the map was widened for stands in, the disc at its point compared by object, as Aulla's
Bardine and Fivizzano's share the name: with Aulla's 20 spots dropped, the old check by name still
passed on Fivizzano's 5; the villages: Equi Terme, Gragnola, Colognola, Campiglione, Viano, Vinca,
Ugliancaldo and Tenerano, and the 15 of Fivizzano's part: Fivizzano, Casola in Lunigiana, Gassano,
Soliera, Moncigoli, Mommio, Pugliano, Pieve San Lorenzo, Vigneta, Castiglioncello, Signano, Turano,
Antognano, Pieve San Paolo and Verrucola, Fosdinovo's 35: the issue's ten, Fosdinovo, Caniparola,
Tendola, Ponzanello, San Terenzo Monti, Ceserano, Bardine, Marciaso, Pulica and Gignago, with Colla,
Castelpoggio and 23 more hamlets the traffic graph reaches, each on its OSM place node, Ponzanello's
on its own and not its castle's, where the issue put it, 237 m off and 124 m from any traffic;
Canepari and Lorano, 197 and 86 m from traffic, are left out, and so is Fivizzano's Bardine, which
shares Aulla's name; and Aulla's 93: the issue's eleven first, Aulla, Podenzana, Terrarossa,
Barbarasco, Tresana, Lusuolo, Licciana Nardi, Monti, Pontebosio, Bastia and Serricciolo, then every
other village and hamlet in its play area the traffic graph reaches, each on its OSM place node:
Monti's 393.7 m south of the issue's point, its castle, Pontebosio's 56.8 m and Bastia's 21.7 m off
theirs; and Sarzana's 63: the issue's ten first, Sarzana, Santo Stefano di Magra, Ponzano Magra,
Falcinello, Vezzano Inferiore, Vezzano Superiore, Arcola, Romito Magra, Caprigliola and Ceparana,
then every other village and hamlet in its play area the traffic graph reaches, Montebello di Cima,
Bolano's north of y 3900 in Aulla's part, among them, each on its OSM place node: Caprigliola's
166.1 m east-south-east of the issue's point, its walls' node, and Sarzana's and Arcola's in their
pedestrian centres, which the map walks as paths, 106.1 and 87.5 m from traffic (Via
Circonvallazione north of the one, a residential street, 1116520102, west-south-west of the other),
where the check lets them reach 110 and 90 m, 80 m for the rest but Vecchietto and Casa Borsi,
103.0 and 91.2 m from traffic, which reach 105 and 95 m: [Traffic keeps off two of Sarzana's villages by more than the check's 80 m](limits-edges-villages.md#traffic-keeps-off-two-of-sarzanas-villages-by-more-than-the-checks-80-m)); and Bagnone's 44: the issue's nine first, Bagnone,
Castiglione del Terziere, Malgrate, Virgoletta, Treschietto, Vico, Corlaga, Gabbiana and Lusana,
then every other village and hamlet in its play area the traffic graph reaches, each on its OSM
place node: Castiglione del Terziere's 46.1 m from the issue's point, its castle, Malgrate's 5.8 m,
Virgoletta's 176.8 m from its castle and Treschietto's 371.3 m from its castle's ruin, and
Castiglione's lanes mapped as paths, its road ending 133.5 m from the node, so the check lets it
reach 140 m; Castello, Groppo, Montale and Valle share a name with another part's hamlet, so each is
keyed with its district's name apart; Salano and Fenale, reached by traffic, are left out: Salano's
lanes are tracks, which hold no kerbside spot, and Fenale's 90 m disc stands between Treschietto's
and Querceta's, whose rims take its spots; Baccana, Bosco, Ripola, Gavazzana, S. Bernardino, Irola
di Sopra, Biglio, Posponte di Lusignana and Vignolo di Lusignana lie 159 m to 3.0 km from any
traffic; and Comano's 22: the issue's nine first, Comano, Crespiano, Camporaghena, Torsana,
Bottignana, Sassalbo, Tavernelle, Taponecco and Varano, each on its OSM place node, 0.2 to 0.5 m
from the issue's point, then every other village and hamlet in its play area the traffic graph
reaches with a kerbside spot, Lagastrello among them; Castello and Montale are keyed with their
district's name apart, as Bagnone's; Crocetta, Capugnano, Cassettana and Cattognana are left out:
[Four of Comano's villages are out of the traffic's reach, or have no spot](limits-edges-villages.md#four-of-comanos-villages-are-out-of-the-traffics-reach-or-have-no-spot); and Pontremoli's 95: the issue's ten but
Castevoli first, Pontremoli, Villafranca in Lunigiana, Filattiera, Mulazzo, Groppoli, Montereggio,
Arzelato, Caprio and Filetto, then every other village and hamlet in its play area the traffic graph
reaches, each on its OSM place node (Filetto's from Bagnone's extract, 41 m west of the x −13500
seam): Canale, Il Piano, Monti, Pieve and Valle share a name with another part's hamlet, so each is
keyed with "(Pontremoli)" and its district's name apart; Castevoli, which traffic reaches (24 m), is
left out with Il Posticcio, Terceretoli, La Costa, Montale and Percangiola, none of whose discs
holds a spot, and with nine whose nearest traffic lies 104 m to 1.5 km off, among them Rottigliana
di Sotto and Serla: [Some of Pontremoli's villages are out of the traffic's reach, or have no spot](limits-edges-villages.md#some-of-pontremolis-villages-are-out-of-the-traffics-reach-or-have-no-spot)), and the coast's 33: the
issue's eleven first, Bocca di Magra, Fiumaretta, Montemarcello, Ameglia, Marinella di Sarzana, Luni
Mare, Castelnuovo Magra, Molicciara, Ortonovo, Nicola and Isola, each on its OSM place node, 0.0 to
0.6 m from the issue's point, then every other village, hamlet, suburb and neighbourhood in its play
area the traffic graph reaches with a kerbside spot, Luni, the comune's town, among them; Isola is
keyed `Isola (Luni)` and Cafaggio's hamlet `Cafaggio (hamlet)`, their district's name apart; Tenuta
di Marinella, 233 m from traffic, is left out ([The coast's part keeps eight limits that no rule for every feature alike clears](limits-accepted.md#the-coasts-part-keeps-eight-limits-that-no-rule-for-every-feature-alike-clears));
and the Cisa's 36: the issue's nine first (Montelungo, which is OSM's Montelungo Terme, Gravagna San
Rocco, Cavezzana d'Antena, Groppodalosio, Previdè, Guinadi, which is Guinadi San Rocco, Grondola,
Cervara and Bratto), then every other village and hamlet of the 42 OSM place nodes in its play area
that the traffic graph reaches with a kerbside spot, each on its OSM place node; Monti and Groppoli
are keyed "Monti (Cisa)" and "Groppoli (Cisa)", each with its district's name apart; Arbioli,
Lagoscuro, Ceresola, Ravunello, Succisa and La Piagna are left out: [Some of the Cisa's villages are out of the traffic's reach, or have no spot](limits-edges-villages.md#some-of-the-cisas-villages-are-out-of-the-traffics-reach-or-have-no-spot)), no walls on roads (read on the road's level, `roadLevel`: a
bridge's parapets over one stand on the deck's; a barrier's walls within 0.075 m of its line,
`BARRIER_TOL`, as its walls are its edges cut into pieces of 16 m at most, each end rounded to 0.1
m, up to 0.071 m off it: at 0.05 m a guard rail along the deck of the Ponte "Magra" (1512164527),
opened 1.2 m each side of the track 121716422 under it, read as a terrain wall on the track at
(−19137.7, −213.4)), no drivable road inside a footprint, closed building interiors (a body starts
on the nearest road where it stands clear of the walls: one already in two is pushed out in the
order the broad phase hands them, which a grown region moves), one traffic component reaching the
station, Monzone Alto and each of those villages.

### The profiles checks

`profiles.map-test.ts` holds the checks from here
to no perched water: grades within 1.5× the class limits, plus the 0.1 m elevations' rounding over
the 8 m measured (every class but paths and steps has one; a track shortcut pinned at both ends by
the bends of one quarry road may only be the straight line between them, and so may any road's
stretch between two junctions where the uncarved DTM between them climbs steeper than that itself:
Sercognano's Via Vittorio Emanuele at 29%, the lane down from Posara at 43%, a track at Pieve San
Lorenzo at 37%; any other that climbs past it fails), bridge and underpass clearances (a road bridge
5.4 m or more
over the rail's bed; the rail over a road the road's `maxheight` plus 0.6 m, 4.6 m untagged
(`UNDERPASS`, 4 m), as a sign gives a lower clearance under Sarzana's tracks: Via Ghiarettolo's and
Via Madonna dei Mari's underpasses are signed 2 m, Via Caduti del Lavoro's and Via Penten's 2.9 m,
where a blanket 4.6 m failed them; a drivable road under a road bridge its `maxheight`, 4 m
untagged, plus the 1.5 m deck, less that rounding), no perched water (but a
lake's own, within 1 m of its level, over its carved bed: the stream through the pond 560 m east of
Soliera stands 2.6 m over its bed), and valid names, classes, building types, area kinds and districts (each
of those villages is its own HUD name, Equi Terme's station and spa included, the Fortezza della
Verrucola Verrucola's; Monte Sagro, Pizzo d'Uccello, Cima Belfiore, Monte Tondo and La Pizza, and
Passo dei Carpinelli, Passo di Tea, Passo del Romito and Foce del Cucco name themselves, and so do
Forte Bastia, Monte Grosso and Monte Boscoleto, found by their OSM nodes (five peaks are named Monte
Grosso), as do Bagnone's nine, Monte Sillara and Passo di Badignana among them; the Fortezza di
Sarzanello, inside Sarzana's town disc, names its hill alone, OSM's Fortezza Castracani among it,
and every building it names stands inside its disc, as the Brunella's do; a landmark disc overlaps a
village's at exactly the eight places [Trees, spawns, districts](graph-trees-spawns.md#trees-spawns-districts) lists; at least 80% of the buildings in
a settlement, those with 10 or more others within 150 m, sheds counted neither way, stand in a
district disc (the share of every building falls under it with the farmhouses and huts); CTR street
names cased like "Via XX Settembre" and "Via Castel dell'Aquila").

### The buildings' ids and sources

It also checks, on Lunigiana,
Cesena and, when built, the L (in CI always), that no two buildings share an id but the pieces of
one footprint: pieces alike in type, name, sign, disuse and annex link, a survey's each parted from the
nearest other piece of its id only across the corridors `clipBuildings` cut out of the footprint
(every point of the gap between them, every 0.25 m, within `corridorHalf` and 0.5 m, `CUT_SLACK`, a
raster cell and the trace's tolerance either side, of a road that clips), an OSM multipolygon's
outer rings any distance apart (Cesena's relations 1083815 and 2026837). A corridor parts the pieces
across its width or, along a footprint's edge, along its length: a fixed 6 m, set when the widest
gap on Lunigiana was 4.11 m (Via San Rocco's 2.4 m corridor along a house by Viano), failed the
A15's toll canopy by Pontremoli (−661966131222167), which its 7 m ramp 1416343424, a motor road's
corridor its whole width, parts 6.98 m wide (issue #24). A far house given another's id, in a
scratch copy, fails it. On the same four maps it checks that no two buildings share one outline (two
comuni's DBT archives of one survey hold the same units, and the map once drew them twice, under
each comune's ids, which the id check could not see) and that no OSM building's centre stands in a
DBT unit (red on the build that kept a zone's cut copy: 849867953 by the Carpinelli road among them;
[The DBT 1:2000](sources-surveys.md#the-dbt-12000)). And it checks that
the Carrara side's buildings come from the CTR 1:2000 of 2009: some building carries the 2009
sheets' id slot (`SOURCES.ctr2009` × 2¹⁶ + section 22D, 197,183), and so does the church whose
outline holds (−441, −4844), the Chiesetta alpina, which OSM's chapel 700633221 drew before.
`readSurveys` skips a source whose folder is missing, so a build on a `data/raw` without the 2009
sheets would keep OSM's buildings there and fail no other check; on #11's first build, whose
buildings are OSM's there, it fails on both counts. And that Fivizzano's walled centre is stone:
every building whose centre lies 5 m and more inside one of its four cores (`STONE_CORES`, traced on
the walls' outline to 5 m) is stone, but its churches (#17's acceptance).

## The file format

`global-file.test.ts` in `src/sim/map/format/__tests__/` round-trips a small global file through
`encodeMap` and `decodeMap` (a newline inside a name, the coarse grid, and the graph, the lanes,
their float noise and their models' order kept and a model with no lanes, to the bit, the line
holding their counts and the lanes' table; the parked spots, a truck's among them, to the bit, keys
in the bake's order, the Carabinieri's cars staying on the line, and a spot's flags read against the
models the line lists, in whatever order), and `tile-file.test.ts` a tile through `encodeTile` and
`decodeTile` (negative values, the widest deltas, an empty section, walls with and without a level,
the vectors' keys in their order, a building's holes and an area's rings kilometres past the tile,
the line holding each xy array's vertex count, the forest types, the farms and the lamps with their ids to the bit,
keys in the bake's order), `openTile` each layer alone; `wall-edges.test.ts` stores a house's, a
court's and a fence's walls as steps along their edges and back, a wall on no edge with its
coordinates, and checks on the start tiles that nearly every wall on an edge lies on the next one;
they check that a file of another version, a value too far for its section,
a level for every wall but one, a wall or tree id short of its count, a tile whose sections do not
end with the file, a graph, parked spot or vector coordinate off the decimetre, an xy array of an
odd length, a parked spot's angle off the milliradian, a level bit no parkable class has, a seventh
parkable class, a lamp value that
is not finite, a lamp of another kind or more than 32,768 lane values throws; `stale-map.test.ts`
that the game refuses a global file without the play area's outline. `anchor.test.ts` rewrites
Lunigiana's global file to start its heightmap a tile east and north of its anchor, which the file
then names, and checks that `heightAt`, `terrainZ` and `coverAt` answer to the bit as on Lunigiana
itself (read by `lookups.ts` in a process of its own) at 440 points round Monzone station; measuring
from the first node instead, as before the anchor, it fails on all three.
`src/sim/map/__tests__/tiles.map-test.ts` checks the cut: the listed tiles are the region's (south
to north then west to east), each with a file and the notches' none, the map stamp beside them (its
commit and the map's build hash), with their lowest and highest nodes (the nodes two tiles share are
`src/tools/__tests__/seams.map-test.ts`'s, [Checks: trees, regions, seams and bakes](checks-places-bakes.md#overviews-bakes-and-overlaps)), each wall lives in the tile of its midpoint and each tree in the tile
of its point and no wall reaches farther than `walls.reach`, `heightAt`, `terrainZ` and `coverAt`
read the tiles bit for bit as the whole heightmap and land cover give them, a point's cell counted
from the anchor and the notches' nodes and cells the nearest listed ones (at points on and beside
every seam, inside every tile, far past each corner of the bounds, and so in every tile of the
bounds, each notch's too; a notch lies at a corner of the bounds, found from the list), and
`wallsNear` and `treesIn` answer exactly as one broad phase over the whole map does (1,500 boxes
1–60 m across, half of them within 40 m of a seam; the trees' on the region's fixed corner, which
need not be their lowest). `tiles.long-test.ts` (`pnpm test:long`) checks, round three boxes by
Monzone station and a fourth on a bounds wall where the outline crosses a tile seam nearest the
corner (0, 0), found by geometry ((4900, −2000) today), each box holding a wall of every kind itself
(the 16 m cells' corner, each kind's lowest wall, moves as a part grows the box), that `wallsNear`
answers the same in the same order whatever is in memory and in whichever order it came. It reads
the tiles round its boxes twice over, and once a part moved the outline's tiles off the (0, 0)
cluster it took more than `pnpm test`'s budget, so it runs in `pnpm test:long` (the Long checks rule
of [CODING_STANDARDS.md](../../CODING_STANDARDS.md)). `tiles.test.ts` checks that every wall whose box
overlaps a query is found (among the walls of the tiles within `walls.reach` of it: a wall lives in
the tile of its midpoint), that a lookup in a tile not in memory throws, naming it, and that
`cellCorners` reads a cell's four nodes as four `nodeAt` calls do; both read their fixtures from
`tile-kit.ts` beside them. `src/sim/__tests__/seams.long-test.ts` (`pnpm test:long`) drives two cars
across the x = 0 and y = 0 seams on Via Borgo Monzone by the station: every frame's world and the
final save are the same with the tiles read in lazily and dropped every 20 steps as with the nine
tiles round (0, 0) in memory.

## Vectors and ground against one broad phase

The vectors read from the tiles answer as the whole map's did, and the checks compare them with one
broad phase over the whole map joined from the tiles (`wholeMap`), as the game had before #63:

- `src/sim/map/__tests__/vectors.map-test.ts`: each tile holds, whole and in the whole map's order,
  exactly the features with a segment's or outer ring's box within the halo of it, or of an
  unlisted tile it is round, and the waterways of each river polygon it holds, and `buildingsIn`
  hands the same buildings in the same order as one `staticGrid` of 64 m cells over the whole map's
  (1,500 boxes 1–600 m across, half of them within 80 m of a seam and the rest within 300 m of a
  building), its lattice
  on the lowest corner of any building's box.
  `vectors.test.ts` checks round Monzone station that `buildingsIn` answers the same whatever is in
  memory and in whichever order it came, each
  building once though the tiles round a seam all hold it; that a lookup reads its point's tile
  alone (`placeAt`, `roadLineAt`, none for a road 6.6 km off, a throw for a tile not in memory); and
  that `buildingAt` finds a building by its index near it while `buildingsInMemory` reads no tile.
- `src/sim/map/__tests__/ground-slice-1.map-test.ts` and `ground-slice-2.map-test.ts`: the ground,
  surface and water lookups read from the tiles answer to the bit as the whole map's
  (`ground-oracle.ts`: the ground model over the whole map's data, `wholeGround`, and the old
  surface and water broad phases, a river polygon's water read on its waterways where they run in
  it since issue #20), at seeded points, half by the seams, every road and river vertex, every 4 m
  over each lake and river polygon and 8 m past it, every 64 m over the rest of its box
  (`overArea`), and one in every 16 m bucket of road. At 4 m over their whole boxes, two river
  polygons that wind for kilometres gave most of the check's points, on dry ground, and it took 16
  files. The check runs in 2 slices (`ground-slices.ts`): each file walks
  every point and draws its random values in the order the whole check does, so each point's inputs
  are the whole check's, and compares 256 consecutive points in turn (`inSlice`), so each point is
  one slice's; `ground-slices.test.ts` checks that the files are exactly 1 and 2.
  `ground-cesena.map-test.ts` does the same on Cesena and `ground-l.map-test.ts` on the L; the
  slices add 4,000 seeded points over the coast's nine tiles, its sea included, whose pieces the
  tiles cut ([Test regions](test-regions.md)). `ground.test.ts` checks round Monzone station's tile
  corner (0, 0) that they answer the same whatever tiles are in memory and in whichever order they
  came, and that a road's level is its surface's within the halo and none farther off, and, from
  the Cisa's part (issue #25's acceptance), that `groundY` on every SS62 segment midpoint within
  100 m of the Passo della Cisa (−16117, 34427) is within 0.5 m of the road's surface and over the
  terrain, as the per-tile buckets (issue #5) keep y past 32.8 km, where the old keys aliased.
