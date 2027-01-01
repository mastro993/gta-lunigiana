---
status: accepted
---

# Trees stand where the canopy says: a canopy height per region, from its best source

Amended (2026-12-13, issue #146): past the 2021 surface model, Lunigiana's tiles read Regione
Toscana's LiDAR surveys' surface models of 2010–12, each less its own survey's terrain, then Meta
and WRI's CHMv2 where no such LiDAR flew. Both fail the canopy gate, and the user chose them over
the flat canopy ([docs/map.md](../map.md) gives the figures). The Ministry of the Environment's
surveys of 2008–10 are left out (the user, 2026-12-14): their CC BY-SA 3.0 IT would bind the map,
which the ODbL binds.

Amended (2027-01-01): Cesena reads CHMv2 too, the user's choice, so no map's ground is left to the
flat canopy.

The map put its trees on a lattice at one tree per 50 m² inside the woods' polygons (OSM's forest
and the UCS 1:10 000 woods, 0.5 ha minimum unit), on sparse stream banks by a hash, and in the olive
groves, each at a random scale of 0.8–1.3 (`src/tools/trees.ts`). The trees missed every hedgerow,
lone tree, garden and clearing, and no tree had its real height. We decided that the scatter reads
one thing, the **canopy**: the height of what grows over the terrain in 2 m cells. Where a canopy
source covers the ground, the `fetch-*` tools build it from the region's best source (a surface
model less the terrain) and pin it in `data/raw`; elsewhere the build fills it from its own woods
and olive groves as a flat canopy. So every map, now and future, places its trees by one rule, and a
region that gains a better source gets better trees without new build code.

## Considered options

- **ESA WorldCover 2021 (10 m, CC BY 4.0)** for every region: one global source and the least
  code. Rejected on a probe (2026-12-09, Regione Toscana's LiDAR sheet 23d36 round Monzone): on a
  730 × 420 m crop of the valley floor WorldCover calls 84.7% of the cells tree, where the 2021
  surface model less the LiDAR terrain stands 3 m or more on 53.3% (roofs still in), and only 57.8%
  of WorldCover's tree cells hold such a canopy (54.2% against the 2010 LiDAR's own canopy). It
  draws the meadows, the gardens, the road and the river's gravel as tree, and the 2023 orthophoto
  shows them open. As a filler outside today's polygons it would add mostly those false trees.
- **The LiDAR's own surface model** (first return, 2010 and 2012, beside every DTM tile, Regione
  Toscana's, CC BY 4.0): sharper crowns than the 2021 surface model, from the same flight as the
  terrain. Rejected: 16 years old, and on the same sheet the 2021 canopy is tree on 15.9% of the
  cells where 2010's was not (3.3% the other way), the woods grown since, which the 2023
  orthophoto shows. It stops 1–2 km below the crests, and would add 475 archives of about 5.6 MB
  each (about 2.7 GB). Regione Toscana's 2021 surface model is already an accepted, credited source
  of the terrain chain and covers the whole region, at about 3 GB for the 220 Tuscan terrain tiles
  (some 110–130 elements of about 25 MB).
- **Treetops alone** (a tree on each local maximum of the canopy, no lattice): the 2021 surface
  model, from image matching, is smooth over closed woods, so its maxima under-count them. Kept as
  the second pass, for the lone trees and hedgerows the lattice misses.

## Consequences

- Trees stand outside the woods' polygons where the canopy has them: hedgerows, lone trees,
  riverside rows, village gardens. The bank-tree pass goes, since the canopy holds the real ones,
  and its id range numbers the treetops' trees.
- Each tree carries its height and crown from the canopy, packed in the value that held its scale:
  a new format version and its upgrader, and every reader of that value moved.
- Pinned inputs grow by about 0.15 MB a km² (the 2 m canopy in 0.5 m steps, zlib, measured on
  sheet 23d36), about 130 MB for the Tuscan tiles.
- Liguria has no surface model of its own and Emilia-Romagna's is unverified, so until a source
  passes there, those tiles read the flat canopy: trees in today's woods and groves at one height,
  by the same path.
- A roof no survey maps reads as canopy: a known data limitation.

Spec: [docs/specs/tree-canopy.md](../specs/tree-canopy.md).
