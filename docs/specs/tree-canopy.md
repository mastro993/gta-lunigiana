# Trees from the canopy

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
edges, hedgerows and lone trees.

## Scope

In: where trees stand, their density, height and crown width, on every map (Lunigiana, Cesena, the
test regions and every future part); the colours of the kinds not yet measured on the orthophoto;
more species.

Out: shrubs and scrub under 3 m; leaves, seasons and wind (unchanged); the woods' polygons as land
cover (they still colour the ground and pick the species).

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
    the image matching's pits (cells below the terrain) and anything under 1 m;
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
  only if it passes slice 3's gate.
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
- **Height and crown**: a tree's height is the canopy's highest within 2 m of its point (dm); its
  crown radius is the distance at which the canopy round it falls below half that height, but at
  most half the distance to the nearest tree, clamped to 1.5–8 m (dm). On the flat canopy the
  crown is half the way to the next lattice tree, about 3.5 m. The two pack into the tree's third
  value (height × 128 + crown), which held the scale, so the tiles keep their triples. The
  meaning changes, so `MAP_VERSION` goes from 7 to 8 with the upgrader of version 7 (map
  standards), which reads a scale s as a height of 10 × s m and a crown of 3.5 m. Every reader of
  the third value moves to it: the build (`trees.ts`, `walls.ts`, `spawns.ts`, `tile-map.ts`), the
  tiles and the broad phase (`sim/map/tiles.ts`, `sim/map/walls.ts`, `sim/collide.ts`), the
  renderer (`render/trees.ts` and its callers), `preview-map.ts` (each tree's dot) and `map-diff`.
- **Species and colour**: the kind still comes from the land cover, the elevation and the aspect
  (`speciesAt` in `src/render/trees.ts`); a tree outside the woods is a broadleaf, as today. The
  kinds whose colour was not measured (broadleaf, oak, conifer) are measured on `rt_ofc.5k23` as
  beech, pine and olive were (`PALETTE`). More species come from rules on the map's own data
  (riparian kinds by the wider streams) and from a species source found and licence-checked in
  slice 5.

## Assumptions

- **3 m is a tree**: under it the canopy is scrub, vines or crops. If it is wrong, the threshold is
  one constant, tuned on the orthophoto in slice 1.
- **The 2021 surface model is good enough for crowns**: it is smooth over closed woods, so slice 1
  checks the counts against the orthophoto on the probe's crop. If it falls short, the LiDAR's own
  2010 surface model (sharper, older) is the fallback source for the cells it covers.
- **Olives**: an olive stands where the canopy is 1.5 m or more, and the woods have taken a grove
  back where it tops 8 m. Both are numbers to check on the groves round Gragnola in slice 1.
- **Unmapped roofs**: a building no survey maps reads as canopy, so a tree may stand on it. Slice 1
  records it in [Known data limitations](../map.md#known-data-limitations); the probe crop's check
  covers the village by eye.
- **No cap on the count**: the trees may grow in number (villages, hedgerows). A failed budget (tile
  size, build memory, first frame, heap) is engine work first, as the map standards say.
- **The flat canopy's 12 m and 4 m, and the upgrader's 10 m per unit of scale**, are design values.

## Costs

- **Downloads**: the 2021 surface model's elements over the 220 Tuscan terrain tiles (880 km²),
  about 9.5 km² and 25 MB each: some 110–130 elements, about 3 GB, once per fetch, not pinned.
- **Pinned inputs**: about 0.15 MB a km² (measured on the 2010 LiDAR canopy, 2 m, zlib), so about
  130 MB for the Tuscan tiles, beside the 208 MB pinned today. Slice 1 measures it on the 2021
  canopy.
- **Map format**: version 8, with every reader of the trees' third value moved, and every map
  rebuilt.

## Acceptance

- `pnpm map` twice gives the same hash on every map. `pnpm map-diff <before> <after> --except
  trees,spawns,graph` exits 0, and the PR names the spawn spots, parked spots and dead ends that
  moved to keep clear of the new trunks.
- `pnpm test:map`: no tree stands where the canopy at its point is under 3 m, but an olive in a
  grove; every treetop has a tree within 4 m, or within 6 m a higher treetop or one as high with a
  lower id (so a lone tree's or a hedgerow's highest crown always holds a tree); no tree stands inside a clearance of decision 3.
- On the probe's crop of Monzone's valley floor (local x −342…387, y 60…477, from the LiDAR sheet
  23d36), no tree stands on the meadows the 2023 orthophoto shows open, and the village's gardens
  hold trees.
- Each tree's height is the canopy's highest within 2 m of it, to 0.5 m, and its crown 1.5–8 m and
  at most half the way to its nearest tree.
- Each colour measured in slice 4 is the kind's orthophoto median scaled as beech's, pine's and
  olive's were, its comment naming the flight and the patches counted.
- A riparian kind stands only within the distance slice 5 sets of a stream 4 m wide or more, and
  the species source's licence is recorded in [docs/map.md](../map.md) and credited.
- The map checks' budgets pass (tile size, build memory, first frame, heap), and the PR gives the
  tree count before and after.
- The PR's screenshots show the crop in game beside the orthophoto.

## Slices

1. **Where and how dense, in Tuscany.** The `canopy` manifest key and `fetch-rt`'s canopy crops,
   the flat canopy elsewhere, the new placement, the bank trees deleted; scale still random.
   Checks: the first three of Acceptance, the budgets, the count. Needs `pnpm pin-raw`, asked
   first.
2. **How tall and how wide.** Height and crown per tree, the format version 8 and its upgrader,
   every reader of the third value, the renderer sized by them. Checks: the height and crown
   check, `map-diff` across the versions, the screenshots. Depends on 1.
3. **Beyond Tuscany.** Emilia-Romagna's DSM for Cesena and the Apennine ridge, after its licence
   is read at the source; Meta's CHMv2 for Liguria, only if on three Tuscan LiDAR sheets, each
   with a valley floor, at least 85% of its tree cells (3 m) are tree in Regione Toscana's 2021
   canopy and at least 85% of those are tree in it, on each sheet and on its ground outside the
   woods' polygons (WorldCover holds 57.8% on the probe's crop, so a WorldCover-like source fails).
   Each accepted source recorded in [docs/map.md](../map.md) and credited in the README, the three
   credit blocks of `index.html` and `pin-raw`'s `NOTES`. Depends on 1.
4. **Colours.** Broadleaf, oak and conifer measured on `rt_ofc.5k23`; the colour check;
   screenshots. Independent.
5. **More species.** Riparian kinds by the wider streams; a species source (Regione Toscana's
   forest types or inventory) found, licence-checked and read; the species check. Depends on 2.

## Open questions

None blocks slice 1. Slice 3 asks the user before any share-alike source (the national LiDAR is
CC BY-SA 3.0 IT), as the map standards say.
