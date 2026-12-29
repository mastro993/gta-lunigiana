# Map files

A map is a global file, one file per 2 km tile beside it and, beside the tiles, the full map's
overview ([The overview](#the-overview)). The global file holds everything sparse and topological:
the roads' attributes, the rail, the graph, the railway, the tile list, the tables baked from the
dense layers and the vectors, and what the vectors give readers far from the player (`derived`).
The tiles hold the dense layers (terrain, walls, trees and land cover) and the vectors round them:
every road line, river, barrier, building and area, each whole in every tile it comes near. So the
game downloads and decodes the vectors only near the player, as it does the dense layers: the start
downloads the global file and the 4 tiles within 1 km of it (−1_−1, 0_−1, −1_0 and 0_0), and the
first frame and the JS heap answer to the game's limits
([architecture.md](../architecture/start-up.md)).

## Tiles and the listed tiles

A tile is the square x 2000i … 2000(i + 1), y 2000j … 2000(j + 1) on the local origin, keyed `i_j`
(`TILE` and `tileKey` in `src/sim/map/kinds.ts`). The listed tiles are the region's, each tile one
of its parts' rectangles meets (`tiles` in `region.ts`): Lunigiana's in its box (i −19…5, j −8…17:
25 columns by 26 rows) are the coast's i −8…−3 in rows j −8…−6, then Sarzana's i −12…−6 and the
coast's i −5…−3 in row j −5, then Sarzana's i −12…−6, Fosdinovo's i −6…−3 and lucido's i −2…2 in
rows j −4…0, then rows j 1…4 from i −12, then the whole rows j 5 and 6 (Pontremoli's rectangle from
y 11900 adds i −13 there), Aulla's rectangle's i −12…−3 and Fivizzano's i −3…5 from y 3900, where
they meet Sarzana's, Fosdinovo's and lucido's, then Pontremoli's i −13…−7 and Bagnone's i −7…−3 in
rows j 7…12, then Comano's i −2…4 in rows j 7…11, then the Cisa's i −15…−5 in rows j 13…17, then
Zeri's i −19…−13 in rows j 6…14 (row j 6 from i −19, where its rectangle, x −36300…−24700 from y
13400, begins); its four notches are the tiles no rectangle meets: on the west, i −19…−14 for j 5
(west of Pontremoli's rectangle), i −19…−13 for j −5…4 (west of Sarzana's and Aulla's) and i
−19…−9 for j −8…−6 (west of the coast's), in an L south and east of lucido and the coast's part (i
−2…5 for j −8…−5 and i 3…5 for j −4…0, east of lucido), east and north of the Cisa's and Comano's
parts, i −4…5 for j 13…17, i 5 for j 7…11 and row j 12 for i −2…5, and north of Zeri's and west of
the Cisa's, i −19…−16 for j 15…17; Cesena's 255 cover i −5…9 and j −12…4, the whole box round its one rectangle (`tileRange`). The render's 192 m apron past the bounds
has no tiles of its own: it extends the edge nodes, as before. The game takes the box of tile
indices from the listed tiles, not from the bounds, and a region whose parts make an L lists no tile
in the notch the parts leave in the box round them: there a terrain or land-cover lookup reads the
nearest node or cell of the listed tiles in the nearest ring of tiles round the unlisted one (a tie
goes to the first in key order), so the ground past an inner edge of the play area extends that
edge, as the apron does past the bounds (`src/sim/map/tiles.ts`; `notchMap` in
`src/sim/map/__tests__/edit-map.ts` cuts Lunigiana to lucido's rectangle, anchor kept, and drops its
four tiles north-east of (2000, 0), a notch that stays put however the region grows, and the
`notch.test.ts` beside each runtime reader of the tiles and the play area checks it there; the
tunnel mouths' `edge.test.ts` moves the outline onto a tunnel mouth instead, where neither the
railway's nor a road's tunnel has a mouth). The build works the terrain of the listed tiles alone,
reading none in the notch ([Pipeline](pipeline.md)), writes the listed tiles alone and keeps a wall or
tree whose midpoint falls in the notch (an outline wall on its side, a house wall over it) in the
listed tile round it nearest it (`tilesRound` in `src/sim/map/kinds.ts`, the cut in
`src/tools/tile-map.ts`): such an item lies within a wall's reach of the play area, so its
coordinates pack as the tile's own do. A vector near the notch goes to every listed tile round it. A
wall or tree lookup over the notch reads the listed tiles round it, and a lookup of the vectors at a
point in it reads their vectors, merged (`placeAt`). The tiles round it are what `tilesOver` names
for a box over the notch, so the host keeps them in memory wherever a lookup there may read. The
coarse grid's nodes in the notch read the same nearest listed node and cell (`readAt` in the cut),
so a host that falls back to it where those tiles are not in memory finds the ground and cover the
tiles give (`l-region.map-test.ts` checks every node against the tiles).

## The apron

From every road the camera's view stays inside the render's 192 m apron, at the widest zoom and
any heading (`APRON` in `src/render/chunks.ts`). On foot the clear colour
shows past the apron where the ground falls away from a ridge by the edge (the far plane's check,
[Relief](../standards/map.md#new-map-part-or-biome)). Read on the camera's geometry (30°, 500 m back, 8
texels a metre, the four seats), view rays from the play area near an edge pass over the apron's
last ground, and past its mirrored tree crowns, where no part joins that edge yet.

## Reading the files

Each `.bin` file is gzip (level 9)
of one JSON line, a newline, then packed sections. A run gets its map files from the map source
(`src/sim/map/source.ts`), which decodes nothing: the global file once, before the map is decoded
(handing one over after that throws: one map per process, [ADR
0002](../adr/0002-one-map-per-process.md)), and any listed tile a lookup needs that is not in memory
(`setTileSource`). The game never fetches: the browser host downloads the global file, gunzips it,
decodes it in slices (`decodeMapSteps`) and hands the map to `provideDecodedMap` (or the bytes to `provideMap`) before anything
imports the map module, then hands each tile to
`provideTile` (`src/sim/map/tiles.ts`) as the player moves ([Tile streaming](../architecture/tile-streaming.md)); the full map downloads its overviews itself the first time it opens. Node (the
tests, the tools, `ritmo-devtools lint`) reads Lunigiana's global file from disk, or another built
map's (`useDiskMap`; a test picks Cesena by importing `src/sim/map/__tests__/use-cesena.ts` on its
first line), and a lookup in a tile not in memory reads that tile from disk beside it
(`tileFromDisk`). A tile the page's tile worker has decoded goes to `provideDecoded` instead, the rest
of `provideTile`.

## The build hash and the stamp

The build hash (`hash`, 16 hex digits of SHA-256 over every `.bin` file unstamped) is in the
global file and in every tile: `provideTile` refuses a tile from another build ("map tile i_j is
from another build"). The overview carries no hash: `overview.map-test.ts` checks it is the
picture its map paints ([Checks: trees, regions, seams and bakes](checks-places-bakes.md#overviews-bakes-and-overlaps)). Last, the build writes the map
stamp, `stamp.json` beside the tiles (`map-stamp.ts`): the commit it started on, whether it is
dirty, and the build hash. It is dirty when any map input (`mapInputs` in `map-key.ts`: the raw
lock, the parts' manifests, the package manifest and lock, and every file the build imports)
differed from HEAD at the build's start or at its end, untracked files included whatever the
user's git config hides, or when a commit made between the two moved a map input (`inputsMoved`):
the build imports the bake's code only when the bake starts, a quarter of an hour in, so an input
edited while it runs, committed or not, can be in the map. A commit that moves no map input, such
as a docs or test commit, leaves it clean. It is dirty too when `data/raw` does not hold every file
the lock pins, byte for byte (a checkout or rebase with no `pnpm fetch-raw` after it), as git
ignores `data/raw`: the stamp checks each file's size and SHA-256 against the lock. A copy of the
tiles' directory carries it, and a build that stops leaves none, as writing the tiles empties their
directory first. The game never reads it; CI's map cache carries it, so `tiles.map-test.ts` checks
that the build wrote it, with a commit and the map's own build hash. The files are not in git:
`pnpm maps` builds both maps and the L test region from the pinned inputs, and CI caches them
([Pinned inputs and CI](raw-inputs.md)).

## The overview

The overview is the full map's picture of the whole play area, painted once by the build, so the
full map (M, `src/hud/worldmap.ts`) needs no tile's vectors until it is zoomed in: it downloads
`<name>/overview.png` the first time it opens and draws it scaled over the map's bounds, smoothed,
with its frame, labels, north arrow, scale bar and the player's marker still painted live
([The full map](../architecture/hud-map.md)). `src/tools/overview.ts` paints it after the files
([Pipeline](pipeline.md)) from the built map's areas, water, rail, roads and buildings, in the full
map's look (`paintLayers` in `src/render/map-style.ts`, which the minimap's canvases paint through
too: grass over the play area, clipped to it, then the areas, the water in one opaque colour, the
rail, the roads by class, narrowest first and at least `OVERVIEW_MIN` px wide, and the buildings).

- **Size**: 4096 px on its long side (`OVERVIEW_SIDE`), or fewer where that would pass 16 MP,
  under Safari's 16.7 MP canvas limit; whole pixels across and down, so the bounds span it exactly.
  The px/m falls as a part grows the box.
- **Look**: `OVERVIEW_RATIO` is 5, so its lines are as wide as on a map 4096 / 5 ≈ 820 px on its
  long side, between a 1280 × 720 window's map (600 px on its long side, north to south again with
  the Cisa's part; 694 px east to west from Fosdinovo's part to Pontremoli's) and a 1920 × 1080
  window's (960 px; 1,111 px). Shown on those, they come out 0.73 and 1.17 times as wide as the full
  map painted them live before #63: one picture cannot
  keep a line's width in screen pixels on
  every window, and 820 px keeps it nearest the old on the common ones. Zoomed in, its lines would
  grow with the map (a road about 40 m wide), so the full map paints the tiles' own vectors over it
  there
  ([The full map](../architecture/hud-map.md)).
- **Determinism**: `src/tools/paint-raster.ts` paints with + − × ÷, sqrt, floor, ceil, round, min
  and max alone, antialiased (a fill over 4 sub-scanlines a row, each covered exactly across; a
  stroke by how far inside its edge a pixel's centre lies), so every machine paints the same
  pixels, and two builds here wrote the same bytes. `src/tools/png.ts` writes them as RGBA, each
  row under whichever of PNG's five filters leaves the least sum of its bytes taken as signed
  (libpng's heuristic), deflated at level 9: another zlib may compress the same image data to other
  bytes, so CI hashes the image data inflated ([Pinned inputs and CI](raw-inputs.md)).
- **Transparency**: outside the play area the picture is transparent, so an L's notch shows the
  full map's own background, as the minimap's clip does: on the L test region the notch's 2048 ×
  2133 px are, and the row of 2048 px its south edge crosses is partly, and on Lunigiana all the
  box's land the play area leaves out ([Projection and play area](parts.md#projection-and-play-area)). Cesena's play area is its bounds, so
  every pixel of its overview is opaque.

### The small overview

The small overview is the overview at half its size each way in 64 colours, a tenth of its bytes,
which the full map shows first ([The full map](../architecture/hud-map.md)). It is no file of a built map:
a Vite plugin (`src/tools/vite-overview.ts`) makes it from `overview.png` with
`src/tools/overview-small.ts`, 4 to 6 s of a page build for the two maps, and the dev server when it
is asked for. So neither file is a map input, and a change to them rebuilds no map. In a checkout
with no maps the page still builds, with a warning that names the missing overview. Each pixel is
the mean of the 2 × 2 it stands for, clear where they are mostly clear, in a palette cut from the
picture's own colours (median cut).

Its size was chosen by how far a map drawn from it lies from one drawn from the overview, as PSNR
over the opaque pixels, both drawn on a canvas as the full map draws them (headless Chrome 159,
2026-12-25; Lunigiana's; a map 600 px tall is a 1280 × 720 window's, 960 px a 1920 × 1080 one's,
810 px an 844 × 390 phone's at 3 device pixels a px):

| Size, px | Colours | Bytes | 600 px | 810 px | 960 px | 1320 px | 2040 px |
|---|---|---|---|---|---|---|---|
| 961 × 1024 | 64 | 277 kB | 34.5 dB | 32.5 dB | 31.5 dB | 28.0 dB | 25.1 dB |
| 961 × 1024 | 255 | 366 kB | 35.0 dB | 32.9 dB | 31.9 dB | 28.2 dB | 25.3 dB |
| 1281 × 1366 | 64 | 439 kB | 33.6 dB | 33.0 dB | 32.2 dB | 30.3 dB | 27.6 dB |
| 1921 × 2048 | 32 | 677 kB | 44.0 dB | 42.7 dB | 41.8 dB | 39.5 dB | 33.8 dB |
| **1921 × 2048** | **64** | **777 kB** | **48.4 dB** | **47.0 dB** | **45.9 dB** | **43.4 dB** | **34.8 dB** |
| 1921 × 2048 | 128 | 875 kB | 50.8 dB | 49.6 dB | 48.7 dB | 46.3 dB | 35.2 dB |
| 1921 × 2048 | all, RGBA | 3,327 kB | 55.6 dB | 55.6 dB | 55.6 dB | 55.6 dB | 35.6 dB |

In all its colours the halved picture draws nearly as the overview does up to 1320 px (55.6 dB at
each size), so up to there only the palette tells them apart; the smaller ones are softer at every
size but a few hundred px. With 64 colours at
most 0.1% of the pixels are more than 16 of 255 off up to 1320 px, against 2.5% to 18.7% for the
277 kB one. Cesena's is 885 kB and 45 to 50 dB over the same sizes.
