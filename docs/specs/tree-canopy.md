# Trees from the canopy

**Status:** built (issues #145–#150). The Problem describes the game before it; what the game does now
is in [Road graph, trees and spawns](../map/graph-trees-spawns.md) and [The woods'
leaves](../weather/leaves.md).

## Problem

Every map's trees come from polygons and a fixed rule (`src/tools/trees.ts`): a lattice at one tree
per 50 m² inside the woods (OSM's forest and the UCS 1:10 000 woods, 0.5 ha minimum unit), sparse
trees on the banks of the wider streams by a hash, and olives on a 7 m lattice in the groves, each
at a random scale of 0.8–1.3. So the player sees:

- no tree outside a wood's polygon: no hedgerow, no lone tree in a field, no garden or street tree
  in a village, no riverside row but the hashed bank trees;
- no clearing or gap inside one: the polygons take in their edges and openings whole;
- one density everywhere, and heights that ignore the real ones.

The user asked to make trees better in every map, current and future, and proposed ESA WorldCover.
A probe on Regione Toscana's LiDAR sheet 23d36 round Monzone (2026-12-09) showed WorldCover drawing
the valley floor's meadows, gardens and road as tree ([ADR 0004](../adr/0004-trees-from-canopy-height.md)).

## Outcome

In every map whose region has a canopy source, trees stand where real trees stand, as tall and as
wide as they are, as thick as the woods are; a region without one yet keeps trees in its woods and
groves until slice 3 or a later source covers it. We know it when the checks under Acceptance pass
and the game's view of Monzone's valley floor, beside the 2023 orthophoto, shows the same woods,
edges, hedgerows and lone trees. No two neighbouring trees look alike, and the woods change with
the game's seasons and weather as the real ones do.

## Scope

In: where trees stand, their density, height and crown width, on every map (Lunigiana, Cesena, the
test regions and every future part); the colours of the kinds not yet measured on the orthophoto;
more species; the tree models, their variants and each tree's variations; how trees change through
the year and react to the wind, the snow, the drought and the ground they grow on.

Out: shrubs and scrub under 3 m; trees broken or felled (by storms, fire or vehicles); the woods'
polygons as land cover (they still colour the ground and pick the species).

## Behavior

Decisions (the user's, 2026-12-09):

1. The canopy height (the surface model minus the terrain) decides where trees stand, not
   WorldCover.
2. Better means where trees stand, how tall they are, how dense the woods are, and the species
   and look.
3. Villages get their garden, yard and street trees, kept clear of the roads (half the width +
   2 m), the buildings (2 m), the rail (6 m), the stream beds and the water; the spawn and parked
   spots keep clear of the trunks, as the build picks them today.
4. The look follows the canopy too: each tree's crown width from it; each kind's colour measured
   on the 2023 orthophoto; more species than today's six, from a species source of their own.

Decisions (the user's, 2026-12-10):

5. **Models.** Each kind gets 3–4 low-poly models (variants), and each tree its own variations: a
   lean and a crown off its trunk's axis, a colour of its own from a smooth range, a trunk as long
   and thick as its height and age give, age classes (saplings and old trees) and dead standing
   trees (snags). A bare tree shows its trunk and forked low-poly branches, not its crown's shape
   in grey-brown. Part of slice 5, with the species.
6. **Seasons.** Autumn colours, the fresh green of spring, the chestnut's blossom, and leaves that
   turn, fall and come out as the game's days pass, not fixed at the session's start.
7. **Environment.** Crowns bend in the wind rather than shift whole; the ground a tree grows on
   shapes it (stunted and wind-bent at the treeline and on the ridges, leaning on steep slopes and
   out of a wood's edge); each crown holds snow by its own height and aspect; a dry summer browns
   the exposed trees. Seasons and environment are their own slice, 6.

Decisions (the user's, 2026-12-13, issue #146):

8. **Beyond the 2021 model, Lunigiana first.** Lunigiana's pixels the 2021 surface model does not
   reach read Regione Toscana's LiDAR surveys of 2010–12, each less its own survey's terrain, then
   CHMv2 where no such LiDAR flew. Both fail slice 3's gate (their figures are in
   [docs/map.md](../map.md)), and the user chose them over the flat canopy: outside the woods they
   find two thirds and half of the trees, where the flat canopy finds none. The Ministry of the
   Environment's surveys (CC BY-SA 3.0 IT), chosen on 2026-12-13, were dropped on 2026-12-14: their
   share-alike would bind the map, which the ODbL binds. Cesena kept the flat canopy until
   2027-01-01, when the user chose CHMv2 for it too.

Rules that follow:

- A tree stands where the canopy is 3 m or more, and nowhere else but an olive grove.
- A wood is as dense as its canopy is closed: a closed canopy holds one tree per 50 m², as today,
  and an open one fewer, with its gaps empty.
- A lone tree or a hedgerow the canopy shows gets its tree, wherever it stands: a field, a garden,
  a street, beyond the play area.
- Each tree is as tall as the canopy at its crown, and its crown as wide as the canopy's, never
  wider than half the way to the next tree.
- An olive grove keeps its planted rows; an olive stands only where the canopy shows a crown, and
  where the woods have taken a grove back (a canopy above 8 m) a wood's tree stands instead.
- Riverside trees are the canopy's: the hashed bank trees go, on every map.
- Where no canopy source covers the ground, the woods and the olive groves stand as a flat canopy:
  trees in today's woods and groves at one height, and no bank trees.
- A tree's look comes from its seed, the ground under it and the trees round it (its site), and
  its season and weather from the game's date, its height, its aspect and the weather; never from
  which tile brought it or when its chunk was built. So it looks the same from any tile, in any
  session, on any machine. A mirror reads all of these at its tree's point, back across the edge
  (as `sitesOf` does), and its leans are mirrored with it.
- Where the canopy gives a tree's height, age shows in its trunk's girth and its crown's form, never
  in a height the canopy does not hold; on the flat canopy the age class sets the height too.
- A snag has no crown: no leaves, no season, no blossom, and it hides nothing from the sight lines.
- An evergreen (conifer, pine, olive) keeps its crown all year, browns in a drought and bends under
  heavy snow; a deciduous tree runs the year's colours, a marcescent oak holding its dead leaves
  through the winter as today.

## UX

No new screen. The probe images, kept outside the repository, settled decision 1: the orthophoto,
WorldCover's tree class and the LiDAR canopy over the same crop of Monzone's valley floor, and the
2010 LiDAR canopy beside the 2021 surface model's. The PR of each slice carries before and after
screenshots of the same view.

## Design

[ADR 0004](../adr/0004-trees-from-canopy-height.md) holds the decision and the rejected options.

```
fetch-rt / fetch-rer / fetch-lig          map build                               game
canopy sources, best first   ──▶ pinned canopy ──┐
(RT DSM 2021 − terrain,          (2 m cells,     ├─▶ canopy ──▶ tree scatter ──▶ tile trees ──▶ render
 RER DSM 2023–24, Meta CHMv2)     0.5 m steps)   │             (lattice where      (x, y,       (kind by cover,
                         woods and groves ───────┘              canopy ≥ 3 m,       height and   size by height
                         as flat canopy where                   then treetops)      crown)       and crown)
                         no source covers
```

- **Canopy**: per region, on the anchor's 2 m mask pixels (`MASK_RES` in `trees.ts`), the height
  over the terrain in 0.5 m steps (uint8, to 127.5 m). Two layers, one rule for the scatter:
  - the **pinned canopy**, built by the `fetch-*` tools from a chain of sources like the terrain's
    (`fill-chain.ts`), each filling the cells still empty that it covers, and cut and pinned per
    terrain tile beside the DTM crops. A cell's value is the highest of its four 1 m cells, less
    the image matching's pits (cells below the terrain) and anything under 1.5 m;
  - the **flat canopy**, filled by the build where no source covers a cell, from the build's own
    areas (the woods as merged from OSM and the UCS, 12 m; the olive groves, 4 m), since the woods
    exist only at build time.
- **Sources**: Tuscany: Regione Toscana's 2021 surface model (`DSM_autocorrelazione_2021`, CC BY
  4.0, already accepted and credited) minus the terrain the map builds, for every tile. Today the
  manifests list its elements only over the ground without LiDAR (`pick-lidar`'s
  `elementsOverHoles`), and `fetch-rt` stops at "nothing to fetch" once a part's terrain is held,
  so slice 1 adds a manifest key, `canopy`, for the elements over every Tuscan tile (written by
  `pick-lidar --write`), and `fetch-rt <part>` writes the canopy crops a part lacks on its own,
  apart from the terrain. Emilia-Romagna: its LiDAR 2023–24 first-pulse DSM, once its licence and
  coverage are read at the source (its INSPIRE record names CC BY 4.0; unverified). Liguria: no
  surface model of its own was found; Meta and WRI's CHMv2 (CC BY 4.0 on its AWS registry page)
  only if it passes slice 3's gate. Amended by decision 8: Lunigiana's ground past the 2021 model
  reads Regione Toscana's LiDAR surveys of 2010–12, then CHMv2, though both fail it.
- **Placement** (`trees.ts`): the anchored lattice stays, with its ids, so no tree moves as parts
  are added; a lattice point holds a tree where the canopy there is 3 m or more. Then the
  treetops:
  - a **treetop** is a cell of the pinned canopy, 3 m or more, where a tree may stand (outside
    every clearance of decision 3, the water areas, the sand and the sea, and not on a building
    or within 2 m of one, since the surface model holds the roofs too), that no neighbour of its
    3 × 3 tops (a tie goes to the cell first in id order). The flat canopy has none, so a region
    without a source keeps its lattice trees alone;
  - a treetop with no lattice tree within 4 m is a candidate, and a candidate gets a tree when no
    higher candidate lies within 6 m of it (equal heights: the lower id wins). 6 m spans a 4 m
    cell's diagonal, so a cell holds one such tree at most;
  - the test reads only the canopy, the clearances and the lattice, so each window reads the
    canopy and the lattice 12 m beyond its edges (6 m to the rival candidates, 4 m on to their
    lattice trees, a cell for the 3 × 3), and any cut into windows gives the same trees;
  - a treetop tree's id is its 4 m cell's number in the range the bank trees held (`BANKS`, 2²⁸ to
    2²⁸ + 2³⁰ − 1, 65.5 km each way), which their pass frees.

  The trees stop keeping out of the other areas (fields, residential land); they keep the
  clearances of decision 3, plus the water areas, the sand and the sea.
- **Height and crown**: a tree's height is the canopy's highest within 2 m of its point (dm), 50 m
  at most (issue #145: the canopy reads higher only where its surface model errs, on steep wooded
  slopes, and the renderer looks no higher over the ground); its crown radius is the distance at which the canopy round it falls below half that height, but at
  most half the distance to the nearest tree, clamped to 1.5–8 m (dm). On the flat canopy the crown
  is half the way to the next lattice tree, about 3.5 m. The two pack into the tree's third value
  (height × 128 + crown), which held the scale, so the tiles keep their triples. The meaning
  changes, so `MAP_VERSION` goes up by one with the upgrader of the version it replaces (map
  standards), which reads a scale s as a height of 10 × s m and a crown of 3.5 m. Every reader of
  the third value moves to it: the build (`trees.ts`, `walls.ts`, `spawns.ts`, `tile-map.ts`), the
  tiles and the broad phase (`sim/map/tiles.ts`, `sim/map/walls.ts`, `sim/collide.ts`), the renderer
  (`render/trees.ts` and its callers), `preview-map.ts` (each tree's dot) and `map-diff`.
- **Species and colour**: the kind still comes from the land cover, the elevation and the aspect
  (`speciesAt` in `src/render/tree-species.ts`); a tree outside the woods is a broadleaf, as today. The
  conifer, whose colour was not measured, and the oak, measured over two flights, are measured on
  `rt_ofc.5k23` as beech, pine and olive were (`PALETTE`); the broadleaf is the chestnut those
  ratios are taken over, so it keeps `forest`, their reference. More species come from rules on
  the map's own data (riparian kinds by the wider streams) and from a species source found and
  licence-checked in slice 5.
- **Models and variations** (`render/tree-models.ts`, `render/trees.ts`, slice 5): each kind's 3–4 variants are low-poly
  geometries built once and shared by every chunk, as the shapes are today (one blob, two or three
  lobes, a lopsided crown, a forked trunk; the conifers' cones in tiers or slender), each with its
  bare twin: the trunk and 3–5 forked branches (a design value), the twigs a sparse mass in the
  bare-crown colour.
  The variant is `hash01(seed, k)` over the kind's variants, with the mirrors keeping their tree's.
  A chunk draws one `InstancedMesh` per variant it holds, as one per shape today, with per-tree
  `InstancedBufferAttribute`s for what the shader needs (below); `BatchedMesh` (one draw call for
  many geometries) is the fallback only if the draw calls fail the frame budget, since it takes no
  custom per-instance attribute but through a data texture. The variations: a lean of up to 4° and a
  crown up to 10% of its radius off the axis (design values), a colour drawn smoothly over today's
  three tints' range (0.75–1.35) rather than one of them, a trunk whose visible length and
  girth grow with the tree's height and age class, and the age class drawn from the seed: a sapling
  (slender, a narrow crown) and an old tree (thick trunk, broad lobed crown) at shares set in the
  slice, a snag at a share the Italian forest inventory's standing dead trees give (facts only),
  only inside the woods. `inCrown` (the sight lines) tests each variant's hull (its lobes' union, or
  its cone) as the tree draws it, with its lean, offset and slice 6's site shapes, and a snag none.
- **Vertex weights**: three per-vertex attributes, each with one job. `canopy` stays the crown flag
  (1 on the leaves and the twigs, 0 on the trunk and the branches) that holds snow
  (`CANOPY_SNOW`); `leaf` (1 on the leafy crown alone) is what the season shrinks away; `bend` (0 at
  the trunk's base, 1 at the tree's top) is what the wind moves.
- **Through the year** (`sim/sky/leaves.ts`, `render/sky/season.ts`, slice 6): a deciduous tree
  carries, as a per-instance attribute built with its chunk, its phase height (its ground's, higher
  on a north face) and its seed's draw; the shader reads the day's fronts (the heights each
  leaf-out, the colouring, the leaf fall and the flowering have reached, and their pace) from
  uniforms the sky host sets each frame, so the leaves turn, fall and come out as days pass and
  when the dev clock moves, with no chunk built again. The
  crown is fresh green for the first weeks after leaf-out, darkening to the kind's measured summer
  green; from the colouring day it turns to the kind's autumn colour (the chestnut and hop-hornbeam
  yellow, the beech copper, the oaks brown) and from leaf fall it is bare: the leafy crown shrinks away and leaves the
  branches it holds inside it all year (slice 5's models). A marcescent oak's crown turns tan at leaf fall and stays until the next leaf-out.
  The chestnut blossoms cream over its crown for the weeks of its flowering, by height. The colouring
  and flowering days come from MeteoSwiss's phenology network (CC BY 4.0, already accepted and
  credited) fitted as the leaf-out and leaf fall were; the autumn and blossom colours are design
  values checked on photographs (facts only), unless a licensed source of them is found. The woods'
  rustle and the rain on leaves follow the leaves in (`src/audio`), so a bare wood stops rustling.
- **Environment** (`render/sky/surface.ts`, `render/trees.ts`, slice 6):
  - **Wind**: each vertex's offset grows with its height in the tree (its `bend` weight) and snaps
    to whole texels, so a crown
    shears in texel steps and the settled pixel look stays; the gusts' phase runs with the position
    downwind, so a gust rolls across the woods; a conifer bends less than a broadleaf, a bare tree's
    branches more; a storm bends harder than today's 0.12 m cap (`SWAY`), to a cap set in the slice.
  - **Site**: from the ground under the tree, read as `siteAt` reads its aspect: within the top of the
    beech's belt near the local treeline and on exposed crests (the ground's curvature on its `SLOPE`
    square), crowns flatter and wider for their height (lower only on the flat canopy, whose heights
    are not the real ones) and leaning downwind; on slopes steeper than 30% (a design value) a
    lean downhill that grows with the slope, within the 4°; at a wood's edge (no tree within 8 m on
    one side, a design value, read from the trees of the tiles in memory, a chunk's `reads` box
    widened by 8 m) a lean out to the open. The site's shapes move `inCrown`'s hull with them.
  - **Snow by tree**: each crown holds snow by its own height and aspect, as the ground under it does
    (`groundAt`'s rule), from a per-tree attribute, instead of the level snow line; heavy snow bows a
    conifer's tiers.
  - **Drought**: the water model (`src/sim/water/flow.ts`) has one soil store for the whole map, at
    the catchments' mean height (the Soliera gauge's, 667 m), not a local one: its share of
    capacity drives one dryness uniform, and each tree's own exposure (low, south-facing, lone)
    sets how much of it the tree shows. A drought is the store below the share that the model's
    June–September days stay above nine years in ten under 30 years of the game's own weather (as
    `flow.test.ts` runs it), set in the slice and recorded; above it no crown browns, so an ordinary
    summer stays green. A crown fades toward a dry olive-brown as the season's lowest store falls
    under that share (not the store as it stands: scorched leaves do not green again, so a shower
    leaves the browning where it was), eased in over the three weeks from 1 May, held to 10 November, when
    the autumn's colours have taken the broadleaves over, and eased out over the three weeks after
    (design values, `DRY_WINDOW`).

## Assumptions

- **3 m is a tree**: under it the canopy is scrub, vines or crops. If it is wrong, the threshold is
  one constant, tuned on the orthophoto in slice 1.
- **The 2021 surface model is good enough for crowns**: it is smooth over closed woods, so slice 1
  checks the counts against the orthophoto on the probe's crop. If it falls short, the LiDAR's own
  2010 surface model (sharper, older) is the fallback source for the cells it covers.
- **Olives**: an olive stands where the canopy is 1.5 m or more, and the woods have taken a grove
  back where it tops 8 m. Both are numbers to check on the groves round Gragnola in slice 1.
- **Unmapped roofs**: a building no survey maps reads as canopy, so a tree may stand on it. Slice 1
  records it in [A roof no survey maps reads as canopy, and past the 2021 model the canopy is older or coarser](../map/limits-buildings-water-trees.md#a-roof-no-survey-maps-reads-as-canopy-and-past-the-2021-model-the-canopy-is-older-or-coarser); the probe crop's check
  covers the village by eye.
- **No cap on the count**: the trees may grow in number (villages, hedgerows). A failed budget (tile
  size, build memory, first frame, heap) is engine work first, as the map standards say.
- **The flat canopy's 12 m and 4 m, and the upgrader's 10 m per unit of scale**, are design values.
- **Variants fit the frame budget**: up to about four times today's tree meshes a chunk and two to
  four times the faces a tree. Each slice measures first frame, heap, chunk build times and 60 fps
  with no frame over 30 ms (render standards) and cuts the variants' faces before their count.
- **Leaves need no chunk rebuild**: every seasonal change is a colour or a vertex move in the shader
  from per-tree attributes and the day's uniforms. If the bare branches cannot hide inside the leafy
  crown, the leafy and bare models swap at a chunk build, and the leaves move only as chunks stream.
- **MeteoSwiss holds the colouring and flowering phases** for the beech and the chestnut; slice 6
  checks its station files first, and if a phase is missing it is a design value tied to the leaf
  fall, recorded as one.
- **Orchards**: no map source tells a fruit orchard from an olive grove, so the blossom is the
  chestnut's alone; fruit trees' blossom waits for such a source.

## Costs

- **Downloads**: the 2021 surface model's elements over the 220 Tuscan terrain tiles (880 km²),
  about 9.5 km² and 25 MB each: some 110–130 elements, about 3 GB, once per fetch, not pinned.
- **Pinned inputs**: about 0.15 MB a km² (measured on the 2010 LiDAR canopy, 2 m, zlib), so about
  130 MB for the Tuscan tiles, beside the 208 MB pinned today. Slice 1 measures it on the 2021
  canopy.
- **Map format**: the next format version, with every reader of the trees' third value moved, and
  every map rebuilt.
- **Render**: more meshes, faces and per-tree attributes a chunk (slices 5 and 6); no map format
  change and no rebuild, since every variant, variation and season comes from the seed, the ground
  and the date.

## Acceptance

- CI's x64 and arm64 builds give the same hash on every map. `pnpm map-diff <before> <after>
  --except trees,spawns,graph` exits 0, and the PR names the spawn spots, parked spots and dead ends that
  moved to keep clear of the new trunks.
- `pnpm test:map`: no tree stands where the canopy at its point is under 3 m, but an olive in a
  grove; every treetop has a tree within 4 m, or within 6 m a higher treetop or one as high with a
  lower id (so a lone tree's or a hedgerow's highest crown always holds a tree); no tree stands inside a clearance of decision 3.
- On the probe's crop of Monzone's valley floor (local x −342…387, y 60…477, from the LiDAR sheet
  23d36), no tree stands on the meadows the 2023 orthophoto shows open, and the village's gardens
  hold trees.
- Each tree's height is the canopy's highest within 2 m of it, to 0.5 m (50 m at most), and its crown 1.5–8 m and
  at most half the way to its nearest tree.
- Each colour measured in slice 4, the oak's and the conifer's, is the kind's orthophoto median
  scaled as beech's, pine's and olive's were, its comment naming the flight and the patches
  counted; the broadleaf's is `forest`, the chestnut reference they are scaled over.
- A riparian kind stands only within the distance slice 5 sets of a stream 4 m wide or more, and
  the species source's licence is recorded in [docs/map.md](../map.md) and credited.
- The map checks' budgets pass (tile size, build memory, first frame, heap), and the PR gives the
  tree count before and after.
- The PR's screenshots show the crop in game beside the orthophoto.
- Each kind draws 3–4 variants and each deciduous variant its bare twin (in slice 6, its bare tree
  inside the one model); a tree's variant and variations are the same whichever tile or chunk
  brings it, and its mirror's are its own
  (`trees.test.ts`); `inCrown` holds every point of each variant's drawn crown and no point of a
  snag.
- On a series of `pnpm playtest shots --date` (mid-April, May, mid-June, mid-October, early
  November, January) over the same woods, the crowns go fresh green, summer green, blossom (the
  chestnut, in June), autumn colours climbing down the slopes, bare; moving the dev clock across a
  season changes them with no chunk built again (counted in a test).
- Each colouring and flowering day matches its fit within the days the fit's own spread gives, by
  height, in `leaves.test.ts`.
- A crown on a south face under the snow line holds no snow while a north-facing crown at the same
  height does, where the ground under them does the same.
- With the soil store empty a low south-facing crown in leaf is browner than a north-facing one,
  and both are green with it full, and at the June–September median of the 30-year run no crown
  browns (pure functions' tests).
- `inCrown` holds every point of each crown as slice 6's site shapes draw it (lean, flattening,
  edge lean), and a mirror's crown as its tree's, mirrored.
- [docs/weather.md](../weather.md)'s known limits lose the leaves fixed for the session, the missing
  autumn colours, the crowns on the level snow line and the bare woods' rustle, and its section on
  the woods' leaves says how they turn.

## Slices

1. **Where and how dense, in Tuscany.** The `canopy` manifest key and `fetch-rt`'s canopy crops,
   the flat canopy elsewhere, the new placement, the bank trees deleted; scale still random.
   Checks: the first three of Acceptance, the budgets, the count. Needs `pnpm pin-raw`, asked
   first.
2. **How tall and how wide.** Height and crown per tree, the next format version and its upgrader,
   every reader of the third value, the renderer sized by them. Checks: the height and crown
   check, `map-diff` across the versions, the screenshots. Depends on 1.
3. **Beyond Tuscany.** Emilia-Romagna's DSM for Cesena and the Apennine ridge, after its licence
   is read at the source; Meta's CHMv2 for Liguria, only if on three Tuscan LiDAR sheets, each
   with a valley floor, at least 85% of its tree cells (3 m) are tree in Regione Toscana's 2021
   canopy and at least 85% of those are tree in it, on each sheet and on its ground outside the
   woods' polygons (WorldCover holds 57.8% on the probe's crop, so a WorldCover-like source fails).
   Each accepted source recorded in [docs/map.md](../map.md) and credited in the README, the three
   credit blocks of `index.html` and `pin-raw`'s `NOTES`. Depends on 1. Amended by decision 8:
   for Lunigiana, Regione Toscana's LiDAR surveys of 2010–12 and CHMv2, chosen though they fail
   the gate.
4. **Colours.** Oak and conifer measured on `rt_ofc.5k23` over the broadleaf's chestnut, the
   reference; the colour check; screenshots. Independent.
5. **More species, models and variations.** Riparian kinds by the wider streams; a species source
   (Regione Toscana's forest types or inventory) found, licence-checked and read; 3–4 variants per
   kind, each tree's variations, the age classes and snags, the bare trees' branches; the species,
   variant and sight-line checks; screenshots before and after. Depends on 2. As built (#147), by
   the user's choice: the riparian rule alone, with Liguria's forest types (CC BY 4.0) left to
   #213, and each crown's height from its variant's shape within 35–80% of the tree's (50% at
   least out of the woods). A shared model cannot know its tree's trunk, so `bend` rises from the
   crown's base rather than the trunk's, and a crown's offset is its variant's, not its tree's. A
   trunk's girth is its variant's share of the crown's width, so it follows the canopy's width and
   the age class rather than the height; its visible length follows the height.
6. **Trees through the year.** Leaves by the game's date in the shader (fresh green, summer,
   blossom, autumn colours, bare), the colouring and flowering fits, crowns bending in the wind,
   the site's shapes, snow by tree, the drought's browning, the rustle following the leaves; the
   season, snow and drought checks; a `--date` series of screenshots. Independent: render and audio
   only, on slice 5's models and their branches.

## Open questions

None blocks slice 1. Slice 3 asks the user before any share-alike source (the national LiDAR is
CC BY-SA 3.0 IT), as the map standards say.
