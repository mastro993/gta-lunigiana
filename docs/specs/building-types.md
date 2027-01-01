# Buildings by type

**Status:** all eight slices are done (issues #159–#166) and the acceptance holds (issue #158). Of
slice 8's garden walls, Cesena's are not built (issue #354).
The Problem describes the game before slice 1; what the game does now is in [Building
types](../map/building-types.md) and [Rendering: buildings](../architecture/render-buildings.md).

## Problem

Every one of Lunigiana's 125,427 buildings is drawn the same way (`src/render/buildings.ts`): its
footprint extruded to the eaves, a terracotta hip roof when the footprint nearly fills its rectangle
(else a flat top painted terracotta), 0.9 × 1.2 m shutters every 3.2 m on every 3 m storey and a
door on the longest wall. Seven facade styles tell them apart: plaster 108,239 buildings (86%),
stone 10,599 (the homes in the hand-traced stone cores and the hamlets and terrace blocks mostly in
them: 1,964 of them stand outside every core's disc), industrial 3,134, ruin 2,102, church 1,197,
tower 90, station 66. So the player sees:

- villette, condominii and town halls that differ only in size and in a random wall tint;
- borghi made of the same hip-roofed boxes as the suburbs, with windows on the walls a house shares
  with its neighbour;
- no school, Carabinieri station, post office, bar or shop that reads as one;
- a flat top painted as terracotta tiles on every footprint that fails the hip roof's test
  (`hasHipRoof`: 17% of them), 20% counting the courtyards, sheds and ruins that are flat too.

The user asked where the borghi, the villette and the public buildings are, and for a restyle that
makes the game realistic without copying reality where we hold no data. A probe of the pinned inputs
(2026-12-10, the build's own `readSurveys` and `extractBuildings` over the nine parts) showed that
the map build throws away most of what the surveys say about a building:

- the CTR 1:2000's use (`Dest_uso`: residential, social, administrative, industrial, commercial,
  mixed, disused) on 30,505 + 1,489 buildings is never read (`ctr.ts`);
- the DBT's and Liguria's NC5's building type and use (school, hospital, police, hotel, villa,
  castle, bell tower, hayloft…) fold into eleven CTR codes (`kindOf` in `dbt.ts`), and every home
  into "house";
- OSM's points of interest (1,428 in play: town halls, schools, post offices, Carabinieri, bars,
  shops) never reach a building, and OSM's own `building=*` value reaches the map as `kind` but the
  renderer reads it only to keep sheds' windows dark.

Of the 29 golden buildings under Acceptance, the Carabinieri's Comando Compagnia in Sarzana is drawn
today as an industrial shed, and every public building but the stations and churches as a plain
house.

## Outcome

At any spot of the map the player tells a borgo, a street of villette, a town centre, the
countryside and an industrial zone apart at a glance; churches, bell towers, castles, town halls,
schools, Carabinieri stations, stations, bars and shops read as what they are; neighbouring houses
differ as real ones do. Where a survey or OSM says what a building is, it is drawn as that; where
nothing does, the build infers a type that fits its place and form, and the look is plausible for
Lunigiana rather than a copy of the real house. We know it when the checks under Acceptance pass and
the user, shown the game's shots at the baseline spots beside today's, names each spot's kind.

## Scope

In: every building of every map (Lunigiana, Cesena, the test regions): what type it is, how its
roof, walls, openings and details are drawn, by day and night; the map build reading the surveys'
and OSM's evidence and Regione Toscana's dated footprints; every reader of the fields this replaces.

Out: interiors and entering buildings; gameplay meaning of public buildings (a respawn at the
Carabinieri, a shop to rob); hand-made models of single monuments ([ADR
0006](../adr/0006-monuments-by-type.md)); footprints and surveyed or tagged wall heights, which stay
the sources' (a building with neither, today a flat 6 m, takes its type's storeys: rule 3); the
minimap's and full map's building colours; a Romagna palette for Cesena (but its old
houses' plaster, asked for since); garden walls and hedges with collision, until slice 8's design.

## Behavior

Numbered decisions (the user's, 2026-12-10, through two rounds of questions over the prototype
below):

1. **Types from data, then inference.** Every building gets one **building type** from a closed
   list. The map build takes it from the surveys' and OSM's evidence first and infers it from the
   building's place and form only where the evidence is silent. Each type is drawn by its
   **recipe**, and each building varies inside its recipe by its id, so it looks the same in every
   tile, chunk and session.
2. **Detail level "dettagli"**: roof forms and materials, wall colours, storey heights and window
   rhythm by type, plus cheap geometric details: chimneys, balconies with railings, shop fronts with
   awnings, porticoes and loggias, external stone stairs, belfries, church fronts, cornices, flags.
   Not the small clutter (flower pots, washing, aerials), which reads as noise at the game's scale
   (the prototype's geraniums read as red windows).
3. **Monuments by type on their real footprint**: castles, fortresses, cathedrals, pievi and bell
   towers are drawn by their type's recipe (keep and battlements, gable front and rose window,
   belfry), on the surveyed footprint and height. No hand-made models.
4. **Public buildings and shops show their use**: their type's form and colours, plus signs and
   flags as blocks of colour with no text (the Poste's yellow, the pharmacy's green cross, the
   tobacconist's blue, a bar's or a shop's awning, the Italian flag on a town hall and a Carabinieri
   station), lit at night.
5. **Age from Regione Toscana's dated footprints**, in Tuscany, once their licence and download are
   checked at the source; inferred in Liguria and Emilia-Romagna. The user is asked before `pnpm
   pin-raw` publishes them.
6. **Piagne** (grey sandstone slabs) on a share of the borgo houses' and metati's roofs, the share
   rising up the valley (Pontremoli, Zeri, Bagnone, Comano, Filattiera); faded coppi on the rest.
   Slice 2 counted the share on the 2023 orthophoto: 8% low in the valley, 14% round Comano, 20% up
   the Magra past Pontremoli and 68% in the Zerasco. The tower houses, churches and towers take the
   same share, as the prototype drew some of them.
7. **Order**: types and silhouettes ("sagome") on the whole map first, then the details family by
   family.

### The types

The closed list (`BUILDING_TYPES`), by family. The evidence column names what sets each type; a type
with only "inferred" has no source of its own.

| Family | Type | Evidence |
|---|---|---|
| Historic homes | `borgo` (casa di borgo) | inferred: old, in a stone core or a dated-1954 footprint |
| | `tower-house` (casa-torre) | inferred: old, 4+ storeys, at most 80 m², near-square |
| | `palazzo` | inferred: old, 3+ storeys, 250 m² or more |
| | `villa` | DBT type 04; OSM `building=villa`; inferred: detached, 250 m² or more, in its own grounds (no other building but its annexes within 15 m), 2–3 storeys when old, 1–2 when new (a new 3-storey block is a `palazzina`) |
| Modern homes | `villetta` | inferred: new, detached, 1–2 storeys, 50–300 m² (OSM's `house` and `detached` are generic: rule 3 reads them as hints of form) |
| | `row-house` (villette a schiera) | DBT type 05; inferred: new, shared walls, 2–3 storeys, under 150 m² (OSM's `terrace` is a hint of form) |
| | `palazzina` | inferred: new, 3–4 storeys |
| | `condominio` | OSM `apartments`; inferred: new, 5+ storeys, or 3+ storeys over 400 m² |
| Public | `town-hall` | OSM `amenity=townhall` |
| | `school` | DBT/NC5 use 0303; OSM `school`, `kindergarten`, `college`, `university` |
| | `hospital` | DBT/NC5 use 0301; OSM `hospital`, `clinic`, `nursing_home` |
| | `police` | DBT/NC5 use 0306; OSM `police`, `fire_station` |
| | `civic` | CTR use 102/103; DBT/NC5 use 02, 0304, 0305, 10; OSM `library`, `museum`, `theatre`, `community_centre` |
| | `station` | CTR 0211; DBT/NC5 use 0603, 060301, 060304 (`kindOf`'s; a rail depot, 060302, is `industrial`); OSM `train_station` |
| Worship and monuments | `church` | CTR 0203; DBT/NC5 types 06, 11, 22 and use 05; OSM `church`, `place_of_worship` |
| | `chapel` (oratorio, maestà) | as `church`, under 60 m² |
| | `bell-tower` | DBT/NC5 type 07; OSM `bell_tower`, `campanile` |
| | `tower` | CTR 0217; OSM `tower` |
| | `castle` | DBT type 10; OSM `historic=castle\|fort`, `building=castle\|fortress` |
| Commerce | `commercial` | CTR use 105 over 600 m², its house's units of that use together; DBT/NC5 use 07; OSM `commercial`, `retail`, `supermarket` |
| | `beach-club` (stabilimento) | inferred: one storey, its front within 40 m of a beach's sand |
| Rural | `farmhouse` (casale) | OSM `farm`, `farmhouse`; inferred: a home on open cover, 150 m or more from any place's disc, with at most 10 other homes within 100 m (slice 1: a third of those without that limit stood in suburbs and hamlets OSM names no place for) |
| | `barn` (stalla, fienile) | CTR 0216; DBT type 09 and use 09xx; OSM `barn`, `farm_auxiliary`, `stable`, `cowshed` |
| | `metato` | inferred: a generic minor building (CTR 0207, a DBT/NC5 hut, OSM `shed`) of 10–60 m² in a broadleaf wood (UCS 311), 30 m or more from a road |
| Industry | `industrial` (capannone) | CTR 0202 and use 104; DBT type 08, use 08; OSM `industrial`, `warehouse` |
| | `silo`, `substation`, `greenhouse` | their CTR codes and DBT artefacts; OSM `silo`, `power`, `greenhouse` |
| Minor | `shed` | inferred: a generic minor building (CTR 0207, a DBT/NC5 hut, OSM `shed`) that rule 3 makes no `metato` |
| | `garage` | CTR 0244; DBT/NC5 minor type 07; OSM `garage`, `garages` |
| Other | `ruin`, `construction` | CTR 0205, 0204; DBT/NC5 state 02, 01; OSM `ruins`, `construction` |

Besides its type a building may carry:

- a **sign**, one of `post`, `pharmacy`, `bank`, `bar`, `shop`, `hotel`, `tobacco`, from an OSM
  point of interest inside its footprint or within 10 m of it (the first of that order), or from its
  own tags; or `shopfront`, generic shops with no sign, where a survey says commercial or mixed use
  (CTR 105 under 600 m², 106) or where rule 4 below infers them;
- **disused**, from the CTR's use 107: shutters shut, faded colours, no light at night.

### Rules

1. **Evidence before inference, the most specific first.** Evidence comes in three levels: a named
   use (a town hall, a school, a hospital, the police or Carabinieri, a church, a bell tower, a
   castle, a station: OSM's tags and points of interest, the DBT's and NC5's detailed uses and
   types), a class (the CTR's social, administrative, commercial, mixed, industrial and farm codes,
   OSM's `industrial`, `commercial`, `farm_auxiliary`), and generic. Generic evidence (the CTR's
   0201, 101 and 0207, the DBT's and NC5's generic units and huts, OSM's `yes`, `house`, `detached`,
   `terrace`, `residential`, `shed`) sets no type: such a building goes to rule 3, which reads the
   tag as a hint of form. A higher level beats a lower one whatever its source, so OSM's Carabinieri
   beat the NC5's industrial code in Sarzana and OSM's town halls the CTR's social 102; within one
   level the survey's beats OSM's. A survey building inside an OSM footprint reads that footprint's
   tags and points of interest, as it takes its name today. A footprint the build cuts into pieces
   (103 ids on Lunigiana today) is typed once: its pieces share its id, and the classifier reads
   their union, so they share one type and look.
2. **Old or new.** A building is **old** where Regione Toscana's dated footprints (slice 7) show it
   standing in 1954. Where they do not reach, it is old when it stands in a stone core or in a
   hamlet or terrace block whose majority does (today's unification, `unifyStyles`, which keeps a
   hamlet from splitting at a core's radius: 1,964 of today's stone buildings stand outside every
   disc); else new.
3. **Inference**, for the buildings whose evidence is generic, first match, by the table's
   thresholds: a generic minor building → `metato` in a broadleaf wood far from roads, else `shed`;
   a home on open cover 150 m or more from any place's disc → `farmhouse`; a one-storey building by
   a beach → `beach-club`; an old home → `tower-house`, then `villa` outside the stone cores, then
   `palazzo`, then `borgo`; a new home → `villa`, `condominio`, `palazzina`, `row-house`,
   `villetta`. Homes are 57% of buildings: the surveys' generic residential units and OSM's `yes`,
   `house`, `detached`, `terrace`, `residential`. Storeys are the wall height, less the metre a
   raised ground floor and the slope add to it (slice 1: Aulla's two-storey villette stand 7.4–8.2 m
   to the eaves), over the type's storey height. A building with no surveyed or tagged height (every
   one of Cesena's, and 1,483 of Lunigiana's 5,739 OSM-only ones) takes OSM's `building:levels` when
   tagged, else is classified by footprint and place alone and takes its type's typical storeys as
   its height, in place of today's flat 6 m.
4. **Inferred shop fronts.** A `palazzo`, `palazzina`, `condominio` or `borgo` house whose front
   faces a tertiary or bigger road, or a named street, inside the district disc of an OSM
   `place=town` takes a `shopfront` with a chance set by its id (the probe found OSM's shops thin:
   520 buildings hold or stand by one).
5. **Annexes.** A unit touching a bigger one of the same building family along a shared wall, and
   lower than it, is its **annex**: it takes the bigger one's look (the surveys cut one house into
   units at each change of height). Units of a similar size side by side are separate houses, each
   with its own look, as a borgo's row is. Units the DBT or the NC5 give a building record are
   annexes within it alone (slice 1: a DBT record holds a whole block of Pontremoli's old town, 33
   houses, so it is no house by itself).
6. **Shared walls** carry no window, door or shop front, and no roof overhang; a gable's ends sit on
   them, so a terrace's ridge runs along its street.
7. **The front** is the outer edge facing the nearest road within 30 m: it holds the door and any
   shop front. Without one, the longest wall that is not shared does.
8. **Roofs by footprint.** A footprint filling more than 78% of its oriented rectangle and at most
   24 m deep takes its recipe's form; one made of right-angled parts
   (L, T, U, Z: 22% of footprints by the probe's shape count) is split into at most three such
   rectangles, each at most 24 m deep and roofed at the common eave; any other footprint, and every footprint with a
   courtyard (a hole), takes a flat roof with a parapet, or an `industrial` one a low metal roof of
   at most 10°. No pitch passes the hip roof's 0.4 rise a metre, and no flat roof is painted as
   tiles.
9. **Variation.** Inside its recipe a building's roof form, roof and wall colours, shutter colour
   and details are drawn by its id (an annex by its main unit's), so no two neighbouring houses are
   alike by chance alone; within a family the recipes share palettes, so a street stays coherent.

## UX

No screen changes. The look was settled on a throwaway prototype of four neighbourhoods (a borgo, a
street of villette, a town centre, a farm), each drawn three ways on the same footprints: today's
algorithm, silhouettes and colours by type ("sagome"), and sagome plus details ("dettagli"). The
user picked "dettagli". The page and its comparison sheets are kept in
[building-types/](building-types/): `prototype.html` (Q/E turn the view, L labels each building's
type; its `COL` table is slice 2's starting palette) and `borgo-compare.png`, `centro-compare.png`,
`villette-compare.png`, `campagna-compare.png`.

What read badly at the game's pixel scale in the prototype, and its fix, which the recipes keep:
flower pots on sills read as red windows (dropped); dark iron railings read as holes (railings
`0x4f5853`); external stairs vanished in wall-coloured stone (`stoneLight`); a white cornice along a
nave read as a dotted line (`stoneLight` or `limestone`). Still marginal: a 1-texel flagpole, a
1.5-texel blue strip in the Poste's sign, cornices stepped along 2:1 diagonals.

## Design

[ADR 0005](../adr/0005-buildings-carry-a-type.md) records the shape and the shapes it beat.

```mermaid
flowchart LR
  S[surveys: CTR, DBT, NC5] -->|use, type, state| E[evidence]
  O[OSM: tags, points of interest] --> E
  P[place: stone cores, districts, cover, roads, neighbours, dated footprints] --> E
  E --> C[classify: building-types.ts]
  C -->|type, sign, disused, shared, front, annexOf| F[map file v8]
  F --> R[render: recipe by type, varied by id]
  F --> X[population, farms, audio, bells, lamps, preview]
```

- **Evidence in the adapters.** `ctr.ts` reads `Dest_uso`; `dbt.ts` and `nc5.ts` keep the building's
  type, use and state, normalised, rather than folding them into a CTR code, and the building record
  each unit belongs to; `features.ts` joins OSM's points of interest to the footprints within 10 m.
  The survey record carries `{ use, type, state, group }` beside its code.
- **One classifier** in the map build, `src/tools/building-types.ts`: a table of rules, evidence
  first by level (rule 1), then inference (rule 3), first match wins, each rule a line, under test
  by hand-made cases. It runs in `assembleMap` (`assemble-map.ts`), where each building's wall
  height is final (after the terrain's floors), and reads the areas (land cover), the roads, the
  stone cores and the districts, which `fitDistricts` fits from the outlines alone, each with its
  OSM place's class. The cut into pieces (`clipBuildings`, in `build-sources.ts`) runs before it, so
  it classifies the union of the pieces sharing an id once, and bakes what needs the neighbours: the
  shared edges, the front, the annex link.
- **The map file**, the next format version: a building carries `type`, optional `sign`, `disused`,
  `shared` (its outer ring's edge indices), `front` (an edge index) and `annexOf` (the main unit's
  id; the pieces of one footprint share an id and its type, so the link names them all). They
  replace `kind`, `style`, `ruins` and `tint`, whose readers move to the type: the residents
  (`density.ts`: the home types) and the farms bake and its pasture check (`farms.ts`: the rural
  types, ruins by type), the dogs' kennels (`audio/places/animals.ts`: `barn`, `shed`, the home
  types), the audio's wall material (`audio/places.ts`, by family), the bells (`bells.ts`: `church`,
  `chapel`, `bell-tower`, `tower`, which ring today as the church and tower styles), the stations
  table (`tile-map.ts`: `station`), the lamps and `preview-map` (one colour per family).
  docs/map.md's check that pieces of one id are alike reads `type`, `sign`, `disused` and `annexOf`.
  The upgrader reads the version before as the new one with the type from `style` and `kind` and no
  shared edges or front, so `pnpm map-diff` still compares across it.
- **Recipes at render time**, in `src/render/buildings/` (replacing `buildings.ts` and `roof.ts`):
  `recipes.ts` (the shared palettes and the lookup by type), one module per family holding its
  types' recipes and details (`historic.ts`, `public.ts`, `homes.ts`, `rural.ts`: roof forms and
  weights, materials, wall palettes, details), so slices 3–6 touch
  disjoint files (slice 3 put the details' shapes in modules of their own, behind `details.ts`, so
  the families share them and a recipe only names them, and slice 4 the signs and shop fronts, which
  stand on buildings of any type, in `frontage.ts` and `signs.ts`); `roofs.ts` (hip, gable, shed, pyramid, flat with parapet,
  the right-angle split),
  `facades.ts` (each type's storey height and window rhythm, and one layout of openings per edge,
  which the lamps read too, as they read `windowCount` today: slice 2 kept the rhythm here, out of
  the recipes, so the map build reads no roof or colour). A retune of roofs, colours and details is a reload; a change to where the
  openings stand is a rebake (`pnpm maps`), since the lamps bake (`bakeLamps`) hangs the wall
  lanterns between them, as the map standards require of any baked table's code. `topOf` and
  `eaveOf` stay exported and follow every roof, for the sight line and the lamps.
- **No new material.** Everything draws into the chunk's `solid` and `glow` meshes in vertex
  colours: no texture, no weather variant, no stand-in to add (render standards).
- **Colours.** Roof colours are measured as palette.ts's are, as orthophoto medians (Regione
  Toscana's `rt_ofc.5k23`) over sample roofs of each material; wall and detail colours are design
  values from photos, recorded as such.

## Assumptions

- **Classification is good enough when the golden set passes.** The inference thresholds (storeys,
  areas, distances) are design values, tuned in slice 1 on orthophotos at the baseline spots; a
  wrong threshold is one line in the table.
- **Units of one house**: the annex rule (rule 5) matches the CTR's split of a house at height
  changes; slice 1 checked it on orthophotos at the baseline spots. The DBT's and NC5's building
  records do not settle it: one may be a whole block.
- **Cesena** draws Lunigiana's recipes, but for its old houses (2027-01-01): plaster under tiles.
- **Shop fronts are invented** in town centres only (rule 4), never brand signs: a `post`,
  `pharmacy` or `bank` sign stands only where OSM maps one.
- **Doors and shop fronts face the street** (rule 7); nothing in the sim reads them yet.
- **The dated footprints' licence** is CC BY per the layer's metadata, and CC BY 4.0 by the licence
  file in its archive, which slice 7 read before it fetched any.
- **Detail fits the budgets**: the heap is 172–173 MB at the start against a 245 MB cap
  ([architecture.md](../architecture.md)), and a chunk builds in 0.47–0.49 ms on average in Node.
  Each slice measures first frame, heap, chunk build times and 60 fps with no frame over 30 ms, and
  cuts details' faces before their count.

## Costs

- **Map format**: the next format version, its upgrader, every reader of `kind`, `style`, `ruins`
  and `tint` moved, and every map rebuilt; the farms bake reruns on the rural types.
- **Tiles**: a few bytes more per building copy (type, shared edges, front), against the 0.7 MB
  gzipped cap (largest tile 595,433 B); slice 1 measures it.
- **Render**: about three to five times the faces per building where details stand; more chunk build
  time and heap, measured per slice.
- **Look of every building changes**, and the tests that count shutters, panes and lamps near the
  spawn move with it; slice 2's new openings move the baked wall lanterns, a rebake.
- **Heights of the unsurveyed**: Cesena's buildings and 1,483 of Lunigiana's OSM-only ones change
  height, and with it their residents and the sight line round them.
- **Pinned inputs** (slice 7): Regione Toscana's dated footprints, a cut a part, 3.6 MB for the
  eleven.

## Acceptance

The plan's done-check. On today's map it fails: the golden set 0 of 29, every spot one type ("none")
and two roof forms (hip and flat).

- **Golden set** (`building-types.map-test.ts`): the building holding each point has its type, sign
  or state. Data-backed: Sarzana's cathedral (−13402, −5505) and Pontremoli's Santa Maria del Popolo
  (−19741, 24011) `church`; Pontremoli's Campanone (−19768, 23968) `bell-tower`; the Fortezza di
  Sarzanello (−12701, −5173) and the Castello di Monti (−10066, 9906) `castle`; the town halls at
  (−14307, 8449), (−19725, 23959) and (−17186, 73) `town-hall`; the schools at (−13267, −5075),
  (−20384, 23899) and Marina di Carrara's Istituto Nautico (−7886, −13015) `school`; the Carabinieri
  in Sarzana (−14303, −6111) and Marina di Carrara (−8007, −13089) `police`; Sarzana's hospital
  (−14493, −4498) `hospital`; Pontremoli's post office (−19975, 23712) sign `post`; Aulla's (−12769,
  5324) and Equi Terme's (1893, 931) stations `station`; the shed at (−15377, −2379) `industrial`;
  the farm building at (−1737, 5892) `barn`; the CTR's disused building at (−14692, 14832)
  `disused`; the ruin at (−16984, 20306) `ruin`; OSM's apartments at (−17867, 1025) `condominio`;
  Villa Dosi Delfini (−20285, 24664) `villa`; the Centro Commerciale La Fabbrica (−17055, −669)
  `commercial`. Inferred: Vinca's house at (2282.4, −2628.0) `borgo`; the houses at (−14322.8,
  −4565.5) and (−12668.0, 6523.3) `villetta`; Sarzana's block at (−13805.4, −5708.6) `condominio`;
  Fivizzano's at (−555.1, 8422.4) `palazzo`. Slice 1 moved the points that fell outside their
  building (Sarzana's school and hospital, Pontremoli's DBT school) onto it, by geometry, and added,
  found on the orthophoto: the farmhouse at (−11521, 4472) `farmhouse`; the hut in the woods at
  (−11640, 16789) `metato`; the new 3-storey block standing alone at (−8498, 10373) `palazzina`, not
  `villa`.
- **Every building has a type** from `BUILDING_TYPES`, on every region (`map.map-test.ts`). Where no
  dated footprints reach (every map until slice 7, then Liguria and Emilia-Romagna), at least 85% of
  the homes within the stone cores are `borgo`, `tower-house` or `palazzo` and at most 5% of those
  outside the cores and their hamlets are `borgo`; where they reach (slice 7 on), at least 85% of
  the homes standing in 1954 are old types and at most 5% of the others.
- **Cesena**: every building typed, its heights no longer all 6 m, and at least 3 types within 100 m
  of its centre's spot (picked in slice 1).
- **Variety** (`building-variety.map-test.ts`, within 100 m of each baseline spot: Monzone Alto
  (−20, −300), Vinca (2275, −2630), Fivizzano (−565, 8450), Sarzana's blocks (−13900, −5700) and
  villette (−14325, −4575), Aulla's villette (−12675, 6525)): at least 3 types (5 in Fivizzano and
  Sarzana's blocks) and 3 roof forms; of the pairs of separate houses (not annexes, not pieces of
  one id) within 15 m of each other, touching or not, at most 10% share roof form, roof colour and
  wall colour.
- **No opening on a shared wall**, and every door on the front where there is one
  (`piece.test.ts` and `facades.test.ts` in `src/render/buildings/__tests__`, on made-up houses).
- **Readers kept whole**: the bells ring from every church, chapel, bell tower and tower that rings
  today (344 bells on Lunigiana, `bells.test.ts` and a map check), and the PR gives the residents,
  homes, farms and kennels before and after on the same build.
- **Decisions 3, 4 and 6 seen**: shots of a church, a castle, a town hall, a Carabinieri station, a
  post office and a pharmacy by day and night, the signs' quads in the glow layer (a test on a known
  post office's building); the share of piagne among `borgo` roofs higher in the Pontremoli, Bagnone
  and Comano parts than in Aulla's and Sarzana's (a map check over the recipes).
- **Budgets**: `pnpm perf` at the start under 150 MB (issue #180; 245 MB before it) and
  its first frame under 0.9 s; no frame over 30 ms on `pnpm playtest drive`; the largest tile under
  0.7 MB gzipped; the PR gives each against the 172–173 MB, 0.72–0.74 s and 0.47–0.49 ms of today.
- **The user's verdict**: `pnpm playtest shots` at the six spots, plus a farm, an industrial zone
  and the coast, beside today's shots (kept in the PRs), and the user names each spot's kind.
- **Docs**: [docs/map.md](../map.md) describes the evidence and the classifier, every accepted or
  rejected source with its reason, [architecture.md](../architecture.md) the recipes and the new
  budget numbers, [gameplay.md](../gameplay.md) the homes, residents and farms by type and
  [audio.md](../audio.md) the bells and wall materials by type; a `git grep` for `BUILDING_STYLES`,
  `buildingStyleOf` and a building's `tint` finds only history.

## Slices

1. **Types on the map.** The evidence in the adapters, the classifier, shared edges, front and
   annexes, the next format version and its upgrader, every reader moved, `preview-map` coloured by
   family; the renderer draws each type in today's look but for shared walls and the door on the
   front; heights for the buildings with none. Checks: the golden set (its first commit, seen
   failing), every building typed, the stone-core shares, Cesena, the readers kept whole, `map-diff`
   across the versions, the budgets. The riskiest slice: it changes the format and every reader, and
   the inference's quality decides every later one.
2. **Silhouettes on the whole map.** The recipes' roof forms and materials, wall palettes, storey
   heights and window rhythm by type, the right-angle split and parapets, piagne by valley, roof
   colours measured on the orthophotos, `topOf`/`eaveOf` and the lamps on the new layout, the maps
   rebaked. Checks: variety, shared walls, the lamps' tests, budgets, shots beside today's. Depends
   on 1.
3. **Borghi and monuments.** Chimneys, external stairs, arched doors, casa-torre corbels, metati,
   belfries, church fronts and rose windows, castles' battlements, stone variation. Checks: the
   piagne share by part, the church and castle shots, budgets. Depends on 2.
4. **Centres and public buildings.** Palazzi's cornices and porticoes, town halls' balcony and flag,
   schools, Carabinieri, hospitals, stations; signs and shop fronts with awnings, lit at night.
   Checks: the signs' glow test, the day and night shots of the public buildings, budgets. Depends
   on 2.
5. **Villette, condominii and the coast.** Balconies with railings, roller shutters, terraces,
   garages, seaside villas and stabilimenti. Checks: variety at the villette spots, a coast shot,
   budgets. Depends on 2.
6. **Countryside and industry.** Casali's porticoes, loggias and stairs, fienili's open fronts,
   stalle, capannoni's skylights, doors and canopies, greenhouses, silos. Checks: the farm and
   industrial shots, budgets. Depends on 2.
7. **Age from the dated footprints.** Regione Toscana's "sedime edificato periodizzato": licence
   read at the source, `fetch-rt` and the manifest, rule 2 on the 1954 footprints, the source
   recorded and credited; the golden set and shares rerun. Needs `pnpm pin-raw`, asked first.
   Depends on 1; independent of 2–6.
8. **Gardens.** Walls, railings and hedges round the villette's plots, with collision, from a plot
   rule or the Agenzia delle Entrate's cadastral parcels (CC BY 4.0): designed in its own spec
   before any build. Depends on 5. Designed in [Garden walls, fences and hedges](gardens.md), which
   takes neither source but the surveys' own lines.

Slices 3–6 can run side by side once 2 lands.

## Open questions

None.
