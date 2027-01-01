# Building types

Modules: `building-evidence.ts`, `building-types.ts`.

Every building gets one type from a closed list (`BUILDING_TYPES` in `src/sim/map/building-types.ts`,
by family: historic and modern homes, public buildings, worship and monuments, commerce, rural,
industry, minor buildings, ruins and building sites), from what its sources say of it where they name
one, and from its form and place where they do not ([ADR 0005](../adr/0005-buildings-carry-a-type.md)
and [the spec](../specs/building-types.md) say why). `assembleMap` runs the classifier (`classify`)
once the walls' heights over the finished ground are known, over whole buildings: the pieces a road
cuts a footprint into share an id and are read as one.

## Evidence

**Evidence** (`building-evidence.ts`): each source's codes or tags are read once into a claim, a
type outright or less than one: `worship` (a church, or a chapel under 60 m²), `shops` (a
commercial building where the house's units that claim them cover 600 m² or more, else homes over
a shop front), `mixed` (homes over shops), and the
generic `home`, `house`, `terrace` and `minor`.
- The CTR's code (`Cod_CTR`, `Codice`) and use (`Dest_uso`), through `ctrClaim`: a civil building
  (0201) of social or administrative use (102, 103) is `civic`, of industrial use (104)
  `industrial`, of commerce (105) `shops`, of mixed use (106) `mixed`; use 107 marks any building
  `disused`.
- The DBT's and the NC5's building state, type and use or minor building's type, through
  `dbtClaim`, the first rule that holds: under construction, ruined, a bell tower (though its use
  is worship), a tower or gate, a castle, a place of worship, a station, a hospital, a school, the
  police, a transformer station, an industrial building, a barn, commerce, any other public use,
  a villa, a row house, a garage, then the generic minor buildings and homes. A hotel (use 1201)
  shows a `hotel` sign. Their industrial structures (`020201_mn_ind`, `L6872`) claim by type
  through `ARTEFACTS`: a greenhouse, a silo or a substation.
- OSM's tags, through `osmClaim`, of the footprint itself or of the one a surveyed building stands
  in, and the use a point of interest gives the building that holds it, or the nearest within
  10 m (`extractBuildings` in `building-features.ts`). An outline tagged `historic=castle` or `fort`
  that is no building is the castle's grounds: every building in it is the castle's (Sarzana's
  Fortezza Firmafede), but one with a named use of its own and a greenhouse, a silo or a
  substation, as the greenhouse by the Firmafede's walls. Points of interest and tags give the
  `sign` too: `post`, `pharmacy`, `bank`, `bar`, `shop`, `hotel`, `tobacco`, the first of that
  order on one building.
- A named use, a monument or a state beats a class (`civic`, `industrial`, `commercial`, `barn`…),
  which beats a generic claim, whatever the source; within a level the survey beats OSM
  (`settled`).

## Inference

**Inference**, where the claim is generic: `HOMES` in `building-types.ts` is the table of rules, a
line each, the first that holds, over the house's storeys (its walls' height less 1 m, for a
raised ground floor and the slope, / 3 m, or [the census's](#the-census) where no source measures it), the ground it
covers with its annexes, whether it is old ([Old or new](#old-or-new)), and its place
(`building-place.ts`): on open land, 150 m out of every settlement OSM names and with no more than
10 other homes within 100 m (`SCATTERED`: Cesena's suburbs lie past the city's disc), a `farmhouse`; one storey by a
beach a `beach-club`; old, a `tower-house`, a `villa` in its own grounds, a `palazzo` or a `borgo`
house; else new, a `villa`, `condominio`, `palazzina`, `row-house` or `villetta`. A minor building
of 10–60 m² in a broadleaf wood, 30 m or more from a drivable road, is a `metato`, any other a
`shed`.

## Old or new

A building is old when it stood in 1954 by the dated footprints ([The dated footprints](sources-surveys.md#the-dated-footprints)) over it, where they cover half
its ground or more: it takes the age of those over the greater part of it (`stoodIn1954`, read off
its whole outline before a road cuts it, `build-sources.ts`). Where they cover less, as all over
Liguria and Cesena, on the small buildings the layer leaves out and on what was built since, it is
old in a stone core, in a census section six in ten of whose homes were built before 1946 ([The census](#the-census)), or in a hamlet or a terrace block mostly in one ([Which homes are old](features-buildings.md#which-homes-are-old)), a vote the dated ages take no part in (`oldBuildings` in
`building-age.ts`). `building-types.map-test.ts` holds each of the two to 85% of its old homes in
old types at least (an old home out on open land is a farmhouse), and to 5% of the others at most.

## The census

Where no source dates or measures a home, the census section it stands in does ([The census of
2011](sources-surveys.md#the-census-of-2011)): Liguria's and Emilia-Romagna's, so all of Cesena.
- **Age**: where six in ten or more of a section's homes were built before 1946, all of them are old
  (`mostlyOld` in `census.ts`), as in a stone core, and vote so in their hamlet and their terrace.
  Tuscany's dated footprints set the bar: in its sections at 50 to 60% only about half the homes
  stood in 1954, and the quarter of flats by Sarzana's walls is one of Liguria's; from 60% up two in
  three did.
- **Floors**: a generic home with no surveyed or tagged height takes its floors from its section's
  shares (`floorsOf`), the largest footprints the most, so a row of equal houses stands mostly
  level. It stands 3 m a floor; four, which the census counts with any more, are 12 m, or the 15 m
  of a block of flats. One on the sand keeps its one storey, and a house of one floor by the census
  is no beach club for the sand before it.

A building in no section, or in one with no home, keeps the rules above and its type's height.

## Shop fronts

**Shop fronts** where no point of interest names a trade (sign `shopfront`): on `shops` and `mixed`
claims, and in a town's disc (OSM `place=town` or `city`) on 30% (`SHOPFRONTS`, by the id's hash)
of the old and block homes whose front stands on a tertiary or bigger road or a named street, the
street beside a sidewalk included ([Shared walls and the front](#shared-walls-and-the-front)).

## Annexes

**Annexes** (`annexOf`): a unit joined by 1 m or more of wall to a larger one of its family, 0.5 m
or more lower and at most 0.6 of its size, as the surveys cut one house into units at each change
of height. An annex takes its house's type and looks. Where a survey gives units a building
record, none reaches past its own; the record itself is no house, as the DBT's holds a whole block
of Pontremoli's old town (33 houses, 6 to 24 m tall).

## Shared walls and the front

**Shared walls and the front** (`building-walls.ts`): an edge of the outline another building runs
along within 0.3 m for half its length or more is `shared`, and the renderer gives it no window and
no door. The front is the unshared edge facing the nearest road within 30 m (steps and lanes too;
no bore, motorway or trunk road), the longest of those a metre apart; a building with none has its
door on its longest unshared wall. The front stands on its road, or where that road is a path with
no name, a sidewalk or a cycleway along a street, on the nearest street whose line runs within 12 m
of the path's where the front faces it, at less than 40° to it (`BESIDE`, `ALONG`). A named street
in reach comes before an unnamed one, which a lane or a car park's aisle along the sidewalk may be.
Where the path turns a corner there, closes a ring or meets another way of it, every leg that ends
there counts. A path keeps OSM's name alone ([Roads](features-roads.md)), so without this the
homes on the sidewalks of Sarzana's Viale della Pace and on Cesena's cycleways would stand on no
street, and those behind the sidewalk of an unnamed main road would lose its shop fronts. A trail
number given as a path's name ("291", "37B", "V1") is no name (`holdsWord`). A crossing runs
across its street, and a path through a block of flats has none within reach, so their homes stand
on none.
