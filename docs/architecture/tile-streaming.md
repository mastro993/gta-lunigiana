# Tile streaming

The browser keeps in memory only the map tiles round the player and the view (`src/stream.ts`),
so every tile a step reads is there before the step runs; the sim never sees which are.

## The contract

**The contract** (`src/sim/map/tiles.ts`): before each step every listed tile over [player ±
`STEP_REACH`]² (600 m) is in memory, and while the player is dead those over [`MAP.spawns.player`
± 600 m]² too, where `Respawn` reads the ground. Everything a step reads lies in that square:
vehicles within `FROZEN_BEYOND` (500 m; farther ones stand frozen, see [Schedules and system
order](simulation.md#schedules-and-system-order)) and the walls round them (a wall query reads the tiles up to
`walls.reach`, 33 m, past its box), traffic within 320 m, people within 140 m and animals within
180 m of the player, and the spawn checks, at most 265 m out (the parked cars' fill, out to 300 m,
settles each car on the ground at its spot, `restOn`; a herd's middle, drawn 90–140 m out, asks
for the farms within 250 m of it, which `farmsNear` reads from the tiles its 64 m cells reach,
454 m from the player at most), and a station's way off and a train's doors there, worked out only
for a station whose middle lies within 163 m (`PEDESTRIANS.despawn` and `WAIT_REACH`): over its
whole platform and out 80 m to a walk edge, its walls read 33 m past that, 481 m out at most by
Aulla Lunigiana's 410 m platforms ([Passengers](../gameplay/trains-passengers.md)). Before sending `SetPlayer` the host
brings in the target's square too. After the step that applies a jump the old place's tiles may
go: `LeaveBehind` has taken its people beyond 250 m (`PEOPLE_BEYOND`) and its animals beyond 500 m,
and its vehicles are frozen (a walker's next-edge choice reads up to about 300 m past its node,
within `STEP_REACH` from 250 m but not from 500 m; the people it leaves within 250 m are taken by
`Populate` at its next half second, having read only tiles in memory). They go at the
next frame's update, not the jump's: that frame's render and audio still read the ground and the
walls where its earlier steps left events (a skid's mark, a crash's material).

## The vectors in the tiles

**The vectors in the tiles** (`src/sim/map/vectors.ts`): every road line, river, barrier, building
and area lies whole, with its index in the whole map's list, in every listed tile it comes within
`HALO` (32 m, `src/sim/map/kinds.ts`) of. That is more than any carriageway, walkers' verge or
river bed reaches off its line (13 m at most, a river's bed; the build throws past the halo), so
every feature that can touch a point is in the point's tile, and a lookup at a point reads that
tile alone (`placeAt` in `src/sim/map/tiles.ts`): the ground, the surface, the water, a road's
line, a building by its index. A box over buildings (`buildingsIn`) reads every tile its 64 m
cells reach and answers in the whole map's order, each building once. What a lookup builds from a
tile (a building broad phase, road and river buckets) it builds from that tile alone, on first
use, and drops with it (a river polygon's reaches, the same from each tile that holds it, are
worked out once for those in memory: `riversHere` in `src/sim/water/rivers.ts`), so residency
stays unobservable: `vectors.map-test.ts` checks that each tile holds exactly the features within
the halo of it and that `buildingsIn` answers as one broad phase over the whole map did, and
`ground-slice-N.map-test.ts` that the ground, the surface and the water answer as the whole map's
lookups did. A large area lies whole in every tile it comes near, so the build cuts the UCS's
woods on 500 m squares. Readers far from the player, where no tile need be in memory, read the
copies the global file keeps instead (`MAP.derived`, [Where state lives](state.md)).

## What it asks for

Each animation frame `update(player, extra, wanted)` asks, most urgent first, for the tiles a step
reads round the player and round `extra`, then every listed tile within `NEAR` (1000 m) of the
player, the renderer's `wanted()` tiles and those within 1000 m of `extra`. At most 3 downloads run
at once, and one more for a tile a step reads while none of them is one, so the player never waits
for a slow download of a tile merely near. One that brings fewer than 16 kB (`PROGRESS`) in 15 s
(`DEADLINE`) is cancelled and counts as failed, and one nothing needs any more is cancelled with no
failure, so the urgent tiles get the slots. A failed one is tried again after 0.5 s, the wait
doubling with each failure up to 16 s (`console.warn` names the tile), and a failure nothing needs
any more is forgotten once its wait is over. A tile that can never come is `gone` and tried no more
(`console.error` names it): the server has no such file (HTTP 404 or 410, as when a new build has
replaced the site since the page loaded, every tile's hashed name changing with the build hash), or
`provideTile` refuses it (a tile from another build). `main.ts` then puts the title card back up
with "The map changed since this page loaded … reload to play on." and a reload button. At most one
downloaded tile a frame goes into memory, the most urgent first (see [Decoding off the main
thread](#decoding-off-the-main-thread) and [A tile the game stands still
for](#a-tile-the-game-stands-still-for)); a download
nothing needs any more when it lands is let go unread, and so is one half put together.

## Decoding off the main thread

Decoding a tile takes 22 ms in one block (median of 142 of Lunigiana's tiles in Node, 29 ms at
most), and 130 to 140 ms in the whole game in Chrome with the CPU slowed 4×, so a tile that streams
in is decoded by the tile worker (`src/tile-worker.ts`, which the first such tile starts, never the
start of the game) with the same `decodeTile`. It posts the tile back in parts (`split` in
`src/tile-parts.ts`): the dense layers and all the vectors' coordinates as transferred arrays, the
rest of the features as JSON text in chunks. The page puts the features together again (`assembled`)
for 2 ms a frame (`SLICE`), or an eighth of the time since the last frame where they come slower, 8
ms at most, and `provideDecoded` takes the tile into memory. A plain structured clone would not do:
the clone of a dense town's features cost the page nearly as much as decoding them (17.7 ms for
Sarzana's tile). What comes out is `decodeTile`'s tile to the bit, and its objects and arrays have
the same hidden classes to the engine: put together from mapped arrays and the clone's own objects
instead, it made each step after a crossing about 4% slower. All of a tile's work on the page is 2.5
ms (8.3 ms at most) in steps of 0.3 ms. In a drive at 120 m/s in Chrome (4 cores, no GPU; medians of
5 runs or more on each of two lines, Sarzana and Pontremoli) the longest piece of it went from 130
and 139 ms to 8 and 10 ms at 4×. In exchange a tile is in memory later after it lands, as its slices
wait for frames: 0.7 s instead of 0.3 s at 4×, where a frame took about 90 ms, and 0.4 s instead of
0.1 s unslowed (with 2 ms a frame alone). No step waits for it ([A tile the game stands still for](#a-tile-the-game-stands-still-for)). The longest frame
of the drive is shorter only once the rivers' index is no block of 230 to 260 ms (#283): with that,
at 4×, it went from 305 to 197 ms on the line through Sarzana and from 256 to 175 ms on the one
through Pontremoli (medians of 8 runs), and the frames over 200 ms from 4 and 5 a drive to none. The
worker holds 23 to 66 MB while it decodes and 4 MB once idle; the page's own heap stays as it was.

## A tile the game stands still for

**A tile the game stands still for** (one the next step reads round the player, or that the last
`ready` found missing) goes to `provideTile` whole, on the page, the frame after it lands, as every
tile did before the worker: no frame is there to spoil, and it never comes later than it did. That
holds for one the worker is still busy with, since the page keeps the file until the tile is in.

## When the worker fails

**When the worker fails** (no workers, none of modules, a script that does not load because the
connection is down or a new deploy replaced it, a crash, no answer in 5 s) it is ended for the
visit, and `provideTile` decodes every tile on the page from the files it still has; no tile is
downloaded again for it. A file the worker could not decode goes to `provideTile` too, whose error
alone decides whether the tile is `gone`.

## After a dropped connection

With no answer (the connection was down, or the server refused it) the browser's `online` event ends
the waits: each tile that failed so may start 0.5 s after its last failure, with its waits counted
from the first again, so a link that flaps starts a tile twice a second at most. The event is not to
be relied on (behind a VPN or a captive portal the connection comes and goes without it), so a tile
the next step reads, for which the game stands still, waits 2 s at most (`RETRY_URGENT`) after such
a failure, event or not. A server that answers with an error (a 5xx) keeps the whole backoff through
both, as `navigator.onLine` stays true through its outage and every player it stopped would come
back at once. The stream listens for `online` only while a failed tile the player still needs waits,
and no more once a tile is `gone`. Measured on the real `src/stream.ts` in simulated time over the
built map's tiles (40 m/s from Sarzana towards Aulla, 1.5 MB/s, 100 ms), the connection refused for
60 s at 24 places (the renderer's own tiles left out): from its return until the player moves again
took 8.3 s in the median and 16.1 s at most with the backoff alone; it takes 0.7 s and 1.4 s with
the event, 1.3 s and 2.4 s without. The whole stop goes only from 35.7 to 27.9 s on average, since
most of it is the drop itself. In the whole game in Chrome, a player sent to tiles not in memory got
there 14.1 s after a 35 s drop with the backoff alone and 1.4 s now (one run each); after a 30 s
drop, whose end fell just before a retry, 2.9 s and 1.7 s. A 10 min outage of a server that answers
503 brings 82 requests from a stopped player, as before; of one that refuses the connection 327,
where the backoff alone made 82.

## On a slow connection

A download goes on for as long as it moves, since cancelling one throws away what has come.
Cancelled after 15 s whatever had come, as it once was, a tile over 250 kB (321 of the 419) could
not land while three downloads shared 50 kB/s, unless the browser kept the part it had and went on
from there. In the whole game in Chrome, a jump into Sarzana at 50 kB/s with the browser's cache off
had not landed after 75 s and 16 downloads, where it now takes 33 s and 4; with the cache on it took
38 s and 9 downloads, now 33 s and 4 (one run each). In the simulated drive, which keeps no part,
the player stopped for good after 0.8 km, and now covers 30.8 km of its 36, with 16 stops of 7 to 12
s. A respawn's 375 kB tile asked for 3 s into three slow background downloads comes after 27 s at 50
kB/s in simulated time (37 s with no fourth slot, never with the old cut). The bound is on the
bytes, not on silence alone, as a server that sends a byte every 14 s would hold a slot for good: 16
kB in 15 s is 1.1 kB/s, which three downloads sharing 5 kB/s pass and at which the largest tile (0.7
MB) takes 11 min, the longest a slot can be held.

## What it keeps and drops

A tile goes only once it lies outside [player ± `KEEP`]² (1500 m), the view does not want it and it
is not within 1000 m of `extra`, at two updates running (the frame's render and audio read the
events of steps run round where the last update found the player), so walking back and forth over a
seam never fetches a tile twice. The world hears of each change: `tileProvided` once a tile is in
memory, `tileDropped` before `dropTile` ([Rendering](render-schedule.md)). A tile in memory is its decoded
arrays (walls and trees decode to 8-byte numbers) and its vectors, plus what lookups build from it
once they reach it and the world's pieces and tree buckets. `pnpm playtest drive` reports, for a
drive across tile seams, the tiles in memory, the slowest frame within 1 s of each seam and the heap
at its end; a PR that adds a part or changes the tiles quotes that drive. A seam costs no frame over
30 ms (the [render standard](../standards/render.md)'s limit), and the heap stays under the 150 MB
budget. Off the seams, drives before the hour's bells were picked without walking the way to every
tower show a frame of 33–83 ms every 60 s of play, one game hour ([audio.md](../audio/hearing.md#voice-caps)).

## Unlisted tiles

The listed tiles need not fill the box round them (a region of parts in an L leaves its notch
unlisted, [map.md](../map/files.md)). A terrain or land-cover lookup in an unlisted tile reads the
nearest node or cell of the listed tiles round it, and a wall, tree or vector lookup over it reads
them all (the build keeps there what lies in the notch: an outline wall on its side, a house wall
over it, every vector near it; a point lookup there reads their vectors merged), so `tilesOver`
names those for a box over it, and `isResidentAt` there answers whether they are all in memory. The
coarse grid holds the same ground and cover there, so a host that falls back to it while they are
not finds what the tiles give. Cesena lists every tile of its box. Lunigiana's parts list their
tiles by rectangles, which leave notches of unlisted tiles in its box ([map.md](../map/files.md)).
A later part fills a notch when its rectangles cover it.

## `ready(player, extra)`

Whether every listed tile a step reads round the player, and round `extra` when given, is in memory;
`main.ts` pauses the game while it is not ([Host loop](host-loop.md#host-loop)).

## `settled()`

Whether the next update for the same player, `extra` and view would do nothing: every tile the last
one asked for is in memory or `gone`, none that arrived waits to be handed over, and it has none to
let go. The paused loop may then rest ([Host loop](host-loop.md#host-loop)), so any other wait added between a
download and `onProvided` must count here too.

## The extras

While the player is dead `extra` is the respawn point: its tiles download from the moment of death,
and the game waits for them only in the last second before `Respawn` (`PlayerView.respawnIn`, the
steps left, ≤ 60), so dying far from the start never freezes the death itself. A dev teleport,
`gta.teleport(x, y, angle)` or a click on the full map, is the `extra` until the player stands
within 2 m of its goal: the game waits until the goal's tiles are in, then moves the goal to the
nearest spot within 60 m that the player, or the car they drive, fits clear of every wall and out of
every building (`clearSpot` in `src/sim/body.ts`), so a teleport never leaves them inside a house;
once that spot's tiles are in too (nearly always the same tiles) `main.ts` sends `SetPlayer`. With
no such spot it is dropped, with a console warning.

## Its host

The tile store comes in through `TileStreamHost` (`tilesOver`, `residentTiles`, `provideTile`,
`dropTile`, `STEP_REACH`, the decoder), so `src/stream.ts` imports no sim module: `boot.ts` shares
its download and gunzip (`fetchFile`, `gunzipped`) before the map is loaded, and
`src/__tests__/stream.test.ts` runs it on fakes. Each map's `tileUrl(key)` in `src/maps.ts` is a
template, ``new URL(`./sim/map/<name>/${key}.bin`, import.meta.url)``, which Vite turns into a
lookup over the directory's files: every tile is a hashed asset (the smallest 42 kB, past Vite's 4
kB inline limit), and it resolves with `pnpm build --base=./`, as GitHub Pages serves the game.
