# Checks: survey adapters and part tools

## Survey adapters

The survey adapters are checked on fixtures of a few records cut from real sheets
(`src/tools/__tests__/fixtures/`, 36,163 B in all: cut by record with `subsetShp`, in file order,
and gzipped, the fields that name people blanked; each test's header says which records came from
where): `ctr2019` (18 files from 23D11, 23D20 and 23D14, whose one unit lies outside lucido's box),
`ctr2009` (14, from 22D04, 22D05, 22D13 and 22D18), `ctr10k` (8, from section 249020, a unit and a
road surface of them inside a 2019 sheet's `AZR`) and `dbt2k` (12, from Pontremoli). `ctr.test.ts`
reads the 2019 sheets (claim, eave and courtyards by code, the box clip, the ids
against the old encoding and 23D11's `AED` record 0 worked out by hand, the road surfaces, their
names and the `AZR` rings) and the old schema (codes kept and dropped, `Quota_gr` the eave and none
without it, a ruin from a closed `ML_l` line of code 0205 alone, 23 m² as surveyed, with no eave and
numbered from 5 × 10⁴ in a sheet and 5 × 10⁶ in a section, an open wall stub and a closed line of
another code left out, only 0101 and 0102 surfaces and none in a tunnel (22D13's asphalt of `Sede`
054), `AC_a` the mapped area, ids by sheet and by section, 22D18 outside the default box), and cases
street names (proven red on "PIAZZA UNITA' D'ITALIA" and "VIA SANT'ANTONIO" before the elisions were
cased, and on "VIA DEL PRA'", "VIA G.B. NATALI", "VIA VETERANI DELLO SPORT", "VIALE DEI MILLE",
"PIAZZALE DELL'UCCELLIERA" and "PIAZZETTA DI SOMMOBORGO" before the accents, the initials, `DELLO`
and those kinds); `building-evidence.test.ts` `dbtClaim`'s every rule in its order (0603, the NC5's rail service,
a station, and 09, its farm buildings' agricultural use, a barn), the CTR's codes and uses and OSM's
tags; `dated-footprints.test.ts`, on made-up footprints, each value of `ofc1954`, a record two
parts hold, and a building's age by half its ground and by the greater part of it, and
`building-age.test.ts` that age over the core's and the hamlet's; `dbt.test.ts` the units standing
on the ground
(eave and height, none where `un_vol_av` is 1.06 m, the artefacts, a tank left out,
ids by comune), the road surfaces from the carriageways (a road's dirt 407.8 m² and paved 22.6 m²
each its own surface; Via Belmesseri's 265.4 m² carriageway, not its 406.9 m² road area with the
sidewalks; the A15's in a tunnel left out), the road areas of roads with none, paved and named
(Vicolo Santa Cristina), the dirt tracks, the zones, a street name `readDbt` reads as UTF-8 (proven
red with the tables read as latin-1, which garbles its "À"), a vertex placed with
`DBT_RESIDUAL`, a record two comuni's archives both hold read once, under the first comune's ids
(the fixture copied under two ISTAT codes gives the same buildings and road surfaces as one, and
its zones twice), and of the copies two archives cut at their own edges the larger (a unit's 80 m²
copy, not its 20 m² one: proven red on the first copy), every zone, and a road's two areas but the
identical copy of one; `nc5.test.ts` on layer files written as `fetch-lig` writes them, Sarzana's
cathedral's attributes among them: a footprint per polygon at its own eave (a multipolygon's two
parts, a ring's highest Z), the claims of the DBT's codes, the minor buildings' ids from
10⁹, the greenhouses, silos and transformer cabins above ground with no eave and ids from 2 × 10⁹,
the carriageways paved but the one in a tunnel, a building in two parts' files read once but each
part's own clipped piece of the mapped area kept (proven red with it read once by its `classid`), a
feature without its `classref` refused, and a polygon's first ring its outline and the rest its
holes, one touching the outline at a vertex too, as Trebiano's castle's courtyard, whose ring starts
on the outline's corner (a building and a carriageway of one outline and one hole);
`survey-ids.test.ts` the section codes and their refusals (`element5k` too), 23D11, 22D11 and 24C11
and the five sources apart, `id | 0` the old id and its seeds, safe integers up to the last slot,
and a local number of 2³¹ refused; `surveys.test.ts` `bySourcePriority` on squares, a wall, a fence or a
hedge by its middle vertex among them, and `readSurveys` on a copy of the fixtures and an NC5 folder, in
their order, which drops those two 1:10 000 records; `survey-enclosures.test.ts` each source's codes as
walls, fences and hedges, the terraces' walls, the gates and a town's walls left out;
`features.test.ts` a surveyed building's tint the one its 2019 id gave, in any section (the old
seed, `-id % 1e9`, breaks 10 of its 12 cases); and, from the Cisa's part (issue #25),
`features.test.ts` a node tagged `natural=peak` kept as a peak whether it also carries
`man_made=cross`, `tourism=viewpoint` or `tourism=information`, while a cross alone stays a cross
and a board alone is dropped, and `walls.test.ts` the real house at (−16499.4, 27539.7) carved by
`clipBuildings` so its wall stands at least 1.2 m from Toplecca's unrounded road (0.9965 m before).
`src/tools/__tests__/shp.test.ts` subsets a synthetic shapefile with `subsetShp` and reads it back,
keeps records by their box and blanks the fields it is told to, and reads a table's NUL padding and
UTF-8.

## Part tools

### Fetchers' parsers and the manifest

The part tools ([Adding a part](adding-a-part.md)) are checked offline in `src/tools/__tests__`:
`cartoteca.test.ts` parses GML and GetFeatureInfo answers trimmed from real ones (a hole, a
multipolygon written as one `ms:GEOMETRY` per polygon, a tile in lots 004 and 006; section 249030's
editions of 1995, 2010 and 2021, its DXF and EPSG:3003 links passed over; Minucciano's two DBT
surveys; an answer with no href, no licence or no block), builds the archive URLs (and throws on a
malformed name) and `gfiUrl`, blanks the surveyors' names of a mapped area leaving its main file
byte for byte (`withoutSurveyors`, on a dummy name), keeps the records whose box meets a box, edges
included (`meetingBox`), and keeps `insidePoints` inside a wedge, a footprint with a hole and one
under 100 m tall; `dtm-mosaic.test.ts` pins `lucido`'s crop to the formula `fetch-rt` used before
parts and reads a synthetic grid; `net.test.ts` serves a local HTTP server to check the `User-Agent`
and the immediate 4xx, and `net.long-test.ts` (`pnpm test:long`) the retry of a 5xx after 2 s;
`manifest.test.ts` pins `lucido`'s sheets, LiDAR tiles (2010's before 2012's), 10 m DTM,
surface-model elements and sheets of 2009, with no CTR 1:10 000 or DBT, and reads a manifest written
before the newer lists as listing none of them, and refuses one listing Minucciano's two DBT surveys
but reads one of them alone; `fetch-rt.test.ts` runs `fetch-rt` and checks that it refuses a test
region with no terrain of its own, the L, before any request;

### Picking sheets, LiDAR and tiles, and the terrain readers

`pick-sheets.test.ts`, `pick-lidar.test.ts` and `pick-diff.test.ts` check the area rule, first wins,
the holes and the surface model's elements over them (`inHole`) and over any cell the tiles need
(`inTiles`, for the canopy) on synthetic grids, and `pick-lidar`'s mask against `tileCrop`'s seeded
crop on an L's tiles (a cell is left to the replay exactly where the crop leaves it to the LiDAR,
the notch out though its tile's file holds it), the earlier parts' tiles before the candidates and a
cell out of the replay never counted, each proven red; `rt-index-file.test.ts` the index's box
(lucido's its rectangles' to the metre, Fivizzano's rectangles' reaching their tiles' cells, a test
region's with terrain of its own its rectangles', the coast's until it retired) and an index a metre
short of it on any side refused; `dtm-tiles.test.ts` a part's tiles and their cells (`partTiles`, an
L's notch tile none) and the tile files a folder holds (`tileKeys`); `fetch-dtm.test.ts` the seeded
crop (`tileCrop`: a held cell's height and source, a needed one empty, the rest out), the chain
filling it without taking or meeting an out cell, `writeTiles` keeping a file's cells and adding the
means of those it lacks, and the source it records: a file it adds cells to keeps the earlier source
with its own after it for the cells it lacked, a new file its own alone (proven red), and one it
adds no cell to left as it is, its sources' names not written again in today's order (issue #20);
`dtm.test.ts` `readTiles` on two tile files side by side, the box over the first and half the
second: the shipped map throws naming a listed tile with no file, and a tile and the EPSG:3003 cell
its file lacks inside the box (not one past it, which a scan of the whole file would meet first),
and a test region builds on the files there are, a cell none holds drawn on from the edge, each
proven red with its guard taken out; `rt-cache.test.ts` that `fetchZip` extracts an archive again
when the OS purged some of its folder's files; `fill-chain.test.ts` bends a filler into a 100 m hole
of a tilted LiDAR (no step over 0.1 m at its rim), carries a 20 m ripple the lattice cannot fit
through the band, keeps a filler to its `where` and its data, bends a second filler onto the LiDAR
and a first filler a cell off it, and keeps a filler with a `fade` to its own heights 1.3 km from a
strip of LiDAR, where unfaded it is lifted onto the LiDAR all over (proven red with the fade
ignored; `fill-chain.long-test.ts`: a 5 km hole, no step over 0.1 m at its rim);
`terrain-sources.test.ts` reads ASCII grid windows (corner and centre registered), a GeoTIFF in
EPSG:7791 and Liguria's in EPSG:3003 (GeoServer's own keys and model transformation, `fixtures/lig`:
the 200 m square of the DTM by Piazza Matteotti and two crops of it that overlap, each as the WCS
gave it; its rows rising north as the town does), a 7791 file and another transverse Mercator under
GeoServer's keys (its false easting moved) refused as 3003, the two crops pasted into the square
(`ligRaster`), `unround` (a rounded slope straight again within 0.12 m, every cell within 0.5 m of
its whole metre, a plain flat, a cell without data left out), the WCS request, the projection
lattice (within 1 mm; the box round its corners within 0.01 mm), the open ground and the canopy
filter (a tree with its fringe, a pit, scraps and strips narrower than the square, a slope left
alone, the smooth edge of a wood wider than the square, which one pass left standing over the
clearing, and the open ground past the 10 m DTM's edge, all proven red);

### Liguria's reader, the land cover and the CRS

`liguria.test.ts` the WFS's count and pages, sorted, from each `startIndex`, the land use's CQL
filter, `fetchWfs` reading three pages and refusing a short answer, a repeated or unsorted row, a
count that moves while paging and an answer with no count, the polygons on whole centimetres,
`nc5File` clipping the mapped area alone and keeping a building past the box whole, `udsPolygons` (a
fourth-level code kept whole, Z dropped, decimetres; a code outside the classes refused), the forest
types' box naming its CRS and their codes in both editions, a river bed's its land use's,
`staleCrops` (a `.DS_Store` left alone, proven red), `beyondCoverage` (only the empty-subset 404),
the crops of `dtmTiles` covering `fetch-rt`'s crop of a tile-aligned part 6 km tall, of an L with
its notch and of Sarzana's town's rectangle with terrain of its own (proven red with the tiles of
the rectangles alone), and of a Lunigiana part's tiles' cells in a box grown past its rectangles,
Fosdinovo's in Sarzana's grown box, its row −4 whole and `HALO` into row −5 (issue #20), and the
DTM's crop on the lattice's edges, each edge 3 m inside its line, refused past 512 cells;
`ucs.test.ts` the land cover in EPSG:3003 and 25832 by each file's `crs`, the classes by three
digits (5121 a lake, 5111 left out) but Liguria's fourth-level overrides (`kindOfCode`: 2211 an
olive grove, 2212 left out, 2231 an olive grove by its 223), Emilia-Romagna's classes by their own
table, its nurseries and mixed plots left out and its fields cut as the woods are, a polygon two files hold read once, a
multipolygon's every polygon, a file in another CRS refused, a wood cut on the 500 m squares, each
piece 4 m past its square, filling the whole wood's pixels but within 6 cm of its edges, an open
cover of Tuscany's or Liguria's kept whole, and a clearing wider than a piece kept clear whichever vertex its ring starts at;
`rer-land-use.test.ts` the pages of Emilia-Romagna's land use read until one comes back empty, its
kept classes in EPSG:25832 on decimetres, and pages whose ids do not rise refused;
`forest-types.test.ts` the types' cells: the 2025 edition's type, the 2010 one's in a river bed
alone, a block's cells the whole raster's, a code with no type refused, and the robinia, the
hazel and the chestnut-and-hop-hornbeam woods' codes; `fetch-lig.test.ts` the
tool's refusals of two parts and an unknown one before any request; `crs.test.ts` inverts
`utm32ToLatLon` within 1 mm, on Liguria's side too;

### The footprint critic, OSM fetching, coverage and orthophotos

`footprint.test.ts` the edges of an L and of a mask (a slanted edge's bearing, a seam along a
neighbour's rectangle or mask, an edge cut where a neighbour's mask stops), clusters, a road that
leaves and comes back, across a mask's slanted edge too, one out through a seam that never leaves,
one that runs off the query box (unresolved) and a mistyped flag; `footprint-report.test.ts`
lucido's report and two unmasked parts' as they were before masks were judged, a road out and back
through a neighbour, a masked part's findings on its slanted edge, and the elements it reads from
OSM (`footprintElements`: the places, building centres, and driven and walked highways the Overpass
query selected, not a square, an area or a proposed road); `osm-box.test.ts` the scoping tools' OSM
reader on fixtures, with a fake `/map`: the `/map` boxes of an extract's lock source, nothing asked
inside a pinned extract's boxes (nor for an edge within 0.1 m of one), only the rest asked and
merged, the whole box with no extract, the relations meeting the box by a member way or node with
their held member ways when asked, and `wholeRelations` asking only for an incomplete one;
`fetch-osm.test.ts` the split on HTTP 400 with a fake server, the part its arguments name
(`partToFetch`: a Lunigiana part, Cesena's one part, a missing or unknown key), the refusal of a
test region's part (before any request) but the coast's, the boxes it asks for (`partBoxes`: each
rectangle of a part's tiles cut to its box plus 100 m, lucido's the box its pinned extract's source
names, the L's six tiles two boxes, not its notch's two), the ground it asks for (`partGround`: a
part's own tiles cut to the grown box, then the strip the box adds to an earlier part's tiles, a
tile no rectangle meets in neither), that the extracts the lock records hold the ground of every
listed tile in Lunigiana's box (red on Fivizzano's extract over its rectangles alone); `osm.test.ts`
the merge of a region's parts' extracts (`mergeOsm`, `readOsms`: the first part's element of a
duplicate id kept, each kind ordered by numeric id, not as strings, and one extract read back in its
own order) and that what is read holds none of its file's text (a long name and a long role, each
proven red); `coverage-grid.test.ts` and `coverage.test.ts` first wins, the tally, ring assembly, no
picks, a WFS error answer never cached, a mask's play area, each fill source read from the nearest
cell of a tile file (none where no file holds one) and no fill columns while a play-area cell has no
terrain, each proven red; `ortho.test.ts` and `ortho-wms.test.ts` the pixel mapping, tiles, licences
(an unlisted sibling flight is look only) and an error answer for capabilities;

### Playtest, map diff and map stamp

`playtest-cli.test.ts` the spots and the command line (shots, frames, perf and drive with their
defaults and flags); `playtest-frames.test.ts` the frames' page script compiling, its report and its
PNGs; `playtest.test.ts` the spot script; `playtest-drive.test.ts` the frame stats, the road chained
through shared ends from the free end nearest the start and at a fork toward the goal, the page's
drive script (run in a `vm` against a fake `gta`) and its report (the SP59 itself is
`playtest-drive.map-test.ts`'s, [Checks: trees, regions, seams and bakes](checks-places-bakes.md),
as it reads the whole map's roads); `cdp.test.ts`, on a fake Chrome, a command's own timeout and the
socket closed when a tab cannot open; `map-diff.test.ts` each category's change on small maps, a key
it does not compare, walls and trees in another order (the fewest moved counted, copies of a removed
segment left out), a tree on a spot both maps plant with another id there, buildings equal but for
their id as one `ids:` line (a farm on one no difference; one that also changed removed and added;
pieces sharing an id and identical copies paired one to one in order), a wall that only took a level
as another wall, a map from before the outline and `--except`, and its run on a stamp it cannot
read; `map-diff-args.test.ts` its command line; `map-stamp.test.ts` the stamp's commit, its dirty
flag (an uncommitted change to a map input and to no other file, an untracked one included under a
config that hides them, and a part's manifest deleted) and its line; `tuple-index.test.ts` the hash index (`pnpm test`) and
`map-diff-dense.long-test.ts` a map of 2²⁴ + 2,000 trees against itself and one tree more (`pnpm
test:long`; `node --test` on a bare directory of tests does not work on Node 24, "Cannot find
module": give it the glob `"src/tools/__tests__/*.test.ts"`);

### Geometry, trees and canopy

`geometry.test.ts` `clipRing` to a box and `endsUnder`, the ends of a line under a deck between its
ends (red as the ditch under Via Pratolino's bridge, issue #20); `trees.test.ts` the tiles' scatters
merged by id against the scatter of their whole box (with two lattice points rounding onto one spot
from either side of a seam, and treetops' trees on the seams), a tile's trees and ids when the
region's box grows, the lattice standing where the pinned canopy is 3 m or more whatever the land
cover and nowhere under, a lone crown getting its tree at its treetop (of two within 6 m the higher,
of two as high the first in id order, of two 8 m apart both) and a hedgerow's crowns theirs, no
stream growing bank trees and its bed keeping the canopy's trees off, the water areas, the sand and
the pistes keeping the trees out while fields, gravel and rock no longer do, the flat canopy growing
a forest's trees in the conifer and mixed woods and none under an area drawn over one, a pinned
canopy standing instead of the flat one, the trees keeping off the roads, water, rail and buildings
beyond the play area, the last treetop cell's tree getting the largest id (its look's seeds below
2³², a cell further throwing), and the olive groves' own 7 m lattice (ids from `OLIVE_TREES`, each
olive 2, 3 or 4 m into its cell, an olive over a wood or a field and none under a park, olives where
the canopy is 1.5 m to under 8 m and the wood's trees from 8 m, the same olives as the box grows and
across the tiles, the last olive cell's id an int32 and a cell further throwing); `canopy.test.ts`
the steps (half metres rounded down, 127 m at most), the reader joining a block from the tiles'
files (none where a tile has no file and no part fetches it, an error naming the file where a part
does), a pixel's height as the highest of its four 1 m cells over the terrain (a pit and anything
under 1.5 m 0, no data 255), and a fetch that keeps the pixels a file holds and a second that adds
none;

### Regions, the play area, the outline and the walls

`region.test.ts` the regions' parts, bounds, tiles and tree anchors, `ligDir` a part's folder under
`data/raw/lig` (Sarzana's, the part with most of its ground in Liguria), each tile of Lunigiana's
box listed where a part's rectangle meets it, the OSM extracts each region's build merges
(`osmFile`, `osmFiles`: every part's in `PARTS`' order, a test region Lunigiana's parts'),
`checkMask` on a diagonal mask in an L and on each fault (too few vertices, off 0.1 m, clockwise, a
repeated vertex, a fold, a crossing, a strip under 2.6 m wide (a slit of outside, a spur of play), a
vertex or an edge outside the rectangles, a mask round a gap in a donut of rectangles), and Comano's
mask playing 20 m round Monte La Nuda, Monte Alto and Punta Buffanaro with the Tuscan crest beside
them and the yard between the Passo del Cerreto's house and shed (each red on the bends before the
review of #23), and the Cisa's mask playing 20 m round its five border landmarks, the Passo della
Cisa's 11 houses and the SS62 to the last of them, and the far point of each of the 13 farm-track
loops it bends round (each red on the mask without its bends), and Zeri's mask playing 20 m round
each of its four border landmarks and Monte Colombo; `play-area.test.ts` the outline of one
rectangle (south, east, north, west), an L of two, overlapping rectangles, rectangles sharing a
side, a diagonal mask, a mask and a rectangle crossing off the 0.1 m lattice, a hole, two rings
touching at a corner and a hole touching the outer ring or another hole at one, `onOutline` finding
rail ends rounded off a slanted edge, the notch cutting a line in two with ids kept and cuts
id-less, each piece's start along the whole line (`clipPieces`), a line past the L's inner corner
(or a mask's slanted one) within a micrometre staying whole, a cut on the 0.1 m point of the vertex
beside it taking that vertex's place (leaving, entering, a dip into the play area on one point, the
pieces beyond it), so that no piece, rounded as the map ships it, repeats a vertex, Lunigiana's
outline one counter-clockwise ring from its lowest (y, x) vertex, lucido's seams inside it, the
boundary of the parts' union exact at the seams (every 10 m along it ground in play half a metre to
its left and none to its right, and every 10 m along each part's side either the outline or ground
in play 0.1 m to both sides, so no slit or sliver along a seam passes), and every 300 m across the
box in play where some part's own mask (or rectangles) holds the point, within a metre of the
outline aside, and clipping to one rectangle against Liang–Barsky on 4000 random lines and lines
through its corners, and `crossingsOf`'s cuts equal to a walk over every edge's, to the bit, on a
jagged ring off the lattice and a segment a hair under a notch's floor across a band's edge;
`src/sim/map/__tests__/outline.test.ts` `insideRings`'s margins round the L's inner corner, a
clockwise hole, its answers on a winding ring of 449 vertices and a hole of 100, on and round each
vertex and at random, equal to a walk over every edge (it tests only the edges in the point's
bands), and `inRing`'s on each of the two equal to `pointInRing`'s, `edgesAcross` giving every edge
whose y range meets the rows asked (the edges a segment's
cuts are looked for on), and `edgeDistance` beside and past an edge; `walls.test.ts` the outline
walls closing the L and a rectangle's running south, east, north, west, and a guard rail kept whole
along its road inside its w/2 but opened where a drivable road's middle 1.2 m reaches it, to the
last free 0.25 m sample, as OSM's by Tendola needs, while a wall drawn the same, standing in the
road, goes, and a city wall kept beside a street inside its w/2 but opened by the middle of a road,
a path and a building passage through it; `city-walls.test.ts` a city wall's height, OSM's or the
default, its gates, an archaeological site's outline left out, a wall in a street's carriageway
moved to its edge, and walls that meet end to end joined; `enclosures.test.ts` OSM's garden walls,
fences and hedges, each opened at a gate and gone where a surveyed one runs within 2 m, a line along a
street stood past its strip on its own side, or left out where a house takes the room, and one across a
street, a path or a building's passage opened; `parapets.test.ts` a deck's parapets
closed over a road 7 m under it at the deck's top, 150.2 m, and open where a road on its level joins
it from one side alone, on 0.1 m and in pieces of 16 m at most, closed by that road where it runs at
grade over a bank 3 m and more over the deck's level, and `parapetFaults` finding the opening the
old rule left over the road under it, a parapet across the joining road and the parapets with no
level over the road under it, and passing a parapet that ends where a road at grade climbing with
the terrain leaves the deck's level while failing one closed along all of it, and a 2.2 m mouth
link from a 3.4 m deck into a 5 m tunnel walled 2.75 m off its line on both sides and joined to the
deck's parapets, `parapetFaults` failing it with those walls dropped, while a piece 0.1 m longer
than the shortest vehicle stays open, a link a path meets at its deck's end or along it walled on
its other side and open where the path reaches it, and each side's walls running end to end from
the deck's start to the mouth, by a link straight on or one that turns 45° and opens the deck's
parapet inside the turn, past a 1 m last segment too, the deck drawn either way; a parapet whole to
the deck's end where a wider road carries straight on from it (issue #488), open inside the turn where
that road turns and beside the corner a bending road fills, and `parapetFaults` failing one left open
past a road's square end; `deck-walls.test.ts`
`traceContours` ringing a disc anticlockwise on its circle, and over a valley under a deck the walk
walls crossing its line where the ground stands 2.7 and 0.5 m under its top and running along it at
its walkers' reach, every wall 2.5 m or more under its top and within 2 m of the ground under it,
none on the road carrying on from its ends, a footpath 2.5 m under it keeping a walled corridor and
one 1.2 m under it opening the walls across it, and the walk walls ringing a platform under the deck
1.16 m under its top.
