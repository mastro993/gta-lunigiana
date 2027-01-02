# Rendering: track, stations, trains

## Track and stations

The railway's static parts are chunk pieces like the roads: the track and the crossings' fixed
parts (`src/render/rail.ts`), tunnel portals (`portals.ts`), platforms (`platforms.ts`) and the
stations' furniture (`stations.ts`), all in the solid, decal and glow layers, so they add
no kind of mesh, material or program (5 of the 106 chunks the line runs through gain a solid mesh,
for the ballast bed or a portal: a draw call and a shadow cast each); only the moving parts are host
nodes ([Trains and crossings](#trains-and-crossings)). Where the furniture and the platforms' lamps
stand is `station-places.ts`', which draws nothing: the map build reads it to bake the lamps, so a
change to how a board or a canopy looks rebuilds no map.

### Drawn widths are reading widths

The camera drew 5 texels/m above 16 m/s, where a driven train lives, when these widths were
chosen; at 540 texels tall it draws 10, and 6.7 in a 1280 × 720 window (360 texels tall), so they
read the more easily now. Ground lengths along the screen's vertical shrink by sin 30° = 0.5. At 5
texels/m a real sleeper every 0.6 m would be 1.5 texels a period
there, under the 2 a pattern needs, and crawl in a moiré as the zoom eases; a real 0.07 m rail head
would flicker, and at 0.18 m, 0.9 texel, the rails broke into dashes that crawled from frame to
frame. So the sleepers are 0.6 m every 1.2 m (3 texels a period) and the rails 0.24 m wide (1.2
texels), both decals, the sleepers prestressed concrete (wooden on a siding) at 0.07 m and the rails
at the rail head (`RAIL_LIFT`, 0.12 m over the bed's profile, where the sim's trains ride). A dashed
ribbon is cut where each dash starts and ends (`ribbon` in `src/render/ribbons.ts`), so every
sleeper is exactly 0.6 m: with even steps alone they ran 0.3–0.9 m.

### The ballast bed

**The ballast bed** is 3D: a top 3.2 m wide 0.02 m over the profile and shoulders sloping to
2.1 m out, down to the terrain where the line runs on a bank (to a near-vertical face where it
falls away, as beside the Caldanella road). Its top stands 0.15 m or less over the terrain on
90 % of the line at grade, because the sim's ground has no track: someone walking over it keeps
their feet in sight. On a bridge the deck stays, the ballast a flat strip on it, and that deck is ground
([On a rail deck](../gameplay/trains-player.md#on-a-rail-deck)). Every `MAP.rail`
piece is drawn this way, loops and sidings included; tunnels are not.

### Past the terminals

**Past the terminals** (`src/render/drawn-runs.ts`): the track runs on over each line's drawn run
(`DRAWN_RUN`, 192 m), drawn from `LINES` as its trains ride it (the map's track on beyond the
terminal, straight on past where that ends, [The service](../gameplay/trains.md#the-service)), in stretches
of one level at the bed under the rail head. The first stretch, on its terminal piece's level,
carries that piece's own polyline on, so their strips meet mitred; a bridge or a bore on beyond
is a piece of its own, and a terminal two lines share is drawn once. Before, only a terminal on
the map's bounds had track past it, run straight across the apron as a road is
(`throughApron`), so none was drawn past Rometta's, on Fivizzano's west edge since Fosdinovo's
part grew the box, where the trains ran on straight and level, 16.75 m under the hill 192 m past
it. `checkDrawnRuns` (`rail-checks.ts`) finds both rails drawn every metre of every drawn run out
of a tunnel, at the rail head within the bounds, on every line's drawn run past a terminal but
where it lies in its bore beyond the play area (portals stand at `MAP.rail`'s mouths alone).

### Buffer stops

**Buffer stops** (`src/render/buffers.ts`, issue #19): at the end of every line that ends at a
terminus inside the map (`bufferStops`: today Aulla Lunigiana's track 4, the Lucca–Aulla line's),
a chunk piece drawn with the track: a beam of rail steel across the track at the height of a
train's buffers (`BUFFER.beam`, 1.065 m over the rail head, 3 m wide, wider than a train), on two
posts standing on the rails, and a red board over it facing the train coming in, the stop signal
a terminus track ends at. It reads no ground, standing on the line's own profile, and its face is
where the sim's driven train stops dead (`buffersOf` in `src/sim/rail/collisions.ts`).
`src/render/__tests__/buffers.test.ts` checks it.

### Level crossings

**Level crossings** (`MAP.railway.crossings`): nothing 3D stands in a box, its road's
carriageway (the bed stops a metre short of it), since the road ribbon floats 0.06–0.16 m over
its profile and hides decal rails. Over the road, the box's piece lays a 2.6 m concrete panel
under each track and two polished rails, 2 and 3 cm over the road ribbon drawn there (the
nearby roads' own triangles, drawn again for the box by `surfaceNear` in `ribbons.ts`: the
sim's `drawnZ` sat up to 11 cm under them at Via Castel dell'Aquila), and per approach a 0.5 m
white stop line across its lane at the sim's stop line. The ribbons it lies over are the road and
river pieces of the tiles round its point (every one within the tiles' 32 m halo of it, more than
the 16 m it looks round, `BOX_REACH`), which come with the tiles, so the piece is global but
works out its `reads` box (the ground under those ribbons, from `surfaceReads`, which picks the
pieces as `surfaceNear` does) when first asked, once its chunk's base tiles are in, and its parts
on its first draw; both are kept for the piece's life, the world's, and copied, however the tiles
come and go. The stop lines and the road's half width come from `BOXES` (`track-index.ts`), the
road line the global file keeps beside each box (`MAP.derived.crossings`) and the road's width in
`MAP.roads`. A road's centre dashes, as high over it as the panels, stop under them
(`underPanel` in `src/render/track-index.ts`): in a box, within
half a panel and a metre of a track centreline (at three tertiary crossings they cut through the
panels and broke their rails). Beside each arm (render/crossings)
stand its white barrier housing (the TD96/2's 0.6 m box) on the traffic's side of the arm's
plane, the arm hinged on its face, the road light's black back plate between the arm and the
lens with a hood over it, on a grey pole, and one grey equipment cabinet per box; all 1.59 m or
more off every track centreline. A foot crossing, and a box over track no line runs (a yard's siding
or loop alone: the record names no line), gets the panel and rails only.

### Tunnel portals

**Tunnel portals**, at each end of a tunnel piece that no other tunnel piece carries on and that
is not within 0.5 m of the play area's edge, where the line runs on past it (`outlineDistance`;
8 on this map): a stone face wall 10 m wide and 7.5 m over the rail head with a cornice, the
open mouth of a single-track tunnel (4.8 m wide, an arch in three steps to 5.8 m) in its face
(`railPortal`, through `portalRound`, which shapes the road tunnels' portals too:
[Road tunnels](render-tunnels.md)), and behind it a lined throat 6.4 m wide and 6.2 m tall that runs
into the hill until the hill
stands over its centreline (3–40 m): the map's ground over the first 5–15 m of a tunnel is too
low to hide a train. Through the mouth the track is seen running in under the lining, and a
train going in, as far as the dark across the whole mouth at the throat's far end: a tunnel's
track is drawn all through it, on its profile, with dark walls 2.4 m either side (`railBorePiece` in
`src/render/bores.ts`; none between two tracks side by side), under the hill until the
[earth section](render-underground.md) opens over the player's train; the
terrain inside the throat is not drawn, as at a road's.
Where the hill falls away across the throat it still shows: at the 271 m tunnel's east mouth
(s 5575) the cover over the rail head every 4 m in from the mouth is −0.7, −1.6, 0.3, 4.7 and
6.9 m against the throat's 6.2 m, so seen from the opposite quarter its downhill side stands out
of the slope as a dark block about 16 m long; the home view's hill hides it. Ending the throat
where its downhill side's cover reaches its height, or the tunnel piece where the cover reaches
about 4.5 m in the map, would hide it. The map holds a double track's tunnel as two, their
mouths 3–7 m apart, where each single-track portal's face wall would stand in front of the
other's mouth: mouths heading the same way (within 25°) nearer than 7.4 m across and along
(`SIDE_BY_SIDE`, a face wall's half width and a mouth's) stand in one portal (`standing`), its
face wall on the outermost mouth's line, its mouth widened by the spread of their centrelines
(springing as high, its crown as much higher as half the widening), its floor the lowest rail
head. In Lunigiana 96 mouths stand in 60 portals, 32 of them round two tracks or more (spread
3–12.5 m).

### Platforms

**Platforms** (`MAP.railway.platforms`): each ring (holes included, from the copy of its area the
global file keeps, `MAP.derived.platforms`, so no tile is read) is triangulated, then cut
into strips every 2 m along the platform's axis, each corner at the map's platform top over it
(the rail head beside it + 0.25 m, the ground the sim stands people on), so the top follows the
rail profile within 2 cm (Monzone's rises 0.5 m along it; a flat slab was up to that wrong at one
end). Cut points are computed from each edge's ends in a fixed order, so neighbouring triangles
share them exactly (no cracks). A concrete kerb runs down to the ground under every edge, and on
a platform (not a rail-level walkway) a 0.2 m yellow line lies 0.45–0.65 m in from the edges
beside running track or a loop: only along an edge piece whose two ends both lie by such track
(since issue #19). A platform is built whole on its first draw (it reads the ground
under its whole rim) and kept, and each triangle goes into the chunk of its middle.

### Name boards

One per platform people wait on, RFI blue with a white rim, as long as the station's name (0.16 m a
character, 2–6 m), its words as white bars on both faces (lettering does not read at this pixel
size), on two posts 1.8 m back from the track-side edge near the platform's middle, 2.1–2.6 m up.
The track-side edge is found along the normal from the platform's axis (the line its top follows),
within 25 m of it (`EDGE_REACH` in `src/render/station-places.ts`), across a station's other tracks: Santo
Stefano di Magra's platform by its loop stands 17–20 m from that line, and got neither board nor
lamps while the search stopped at 15 m. The platform's side of its axis is where it first lies out
from it at that point (a long platform on the outside of a bend has the middle of its rim across the
axis: Pontremoli's 307 m platform, 5.9 m wide beside a line that bows 20 m, got neither board nor
lamps), and a board stands no more than half the platform's width back from the edge, so
Villafranca-Bagnone's west strip (329 m², 1.15 m wide on average) has one.

### Canopies

**Canopies** come from the map alone: a station's building (the first `station` building of
its name, which the global file keeps a copy of: `MAP.derived.stations`) gets a flat grey metal
canopy like Gragnola's along its wall facing the track where a
platform or walkway runs along that wall (its rim, holes left out, covers 80 % of the strip
0.5–2.5 m out from the wall: a platform wrapping round its building has the eaves' footprint as
a hole), along the whole wall, 4.5 m deep and 3.4 m up on posts (the roof's height read in its
first draw), keeping 1.95 m off the nearest
track centreline (a train's half width, 1.44 m, and a margin). On this map that is Gragnola's,
Minucciano-Pieve-Casola's, Fivizzano-Gassano's, Fivizzano-Rometta-Soliera's and, since Sarzana's
part, Vezzano Ligure's, a platform running along its building; Santo Stefano di Magra's and
Sarzana's platforms run along none of theirs, and Aulla Lunigiana's on the map stop north of its
building, where the 24C60 survey ends, so they have none (`stations.map-test.ts`). Monzone's
real canopy, a small green one over the door of a wall with grass between it and the platform,
is not drawn: the CTR maps canopies (code 0208, 653 over the sheets, one 7.5 m
from Monzone's building), but the map keeps no canopy yet (`ctr.ts`).

### Stairheads

**Stairheads** (`src/render/stairheads.ts`, where the sim has them:
[Stairheads](../gameplay/trains-passengers.md#stairheads)): a flat grey roof 2.3 m up on a 0.9 m
concrete parapet with dark glass over it, along both sides and the far end, open at the mouth, over
treads that darken from the mouth in. The platform's top stays whole under them: at the camera's 30° a
roof 4.5 m deep hides where the stairs would be down. Each is 94 triangles in the chunk's solid
layer, so they add no draw call.

### Platform lamps

**Platform lamps** (`platformLamps`): a grey pole every 18 m along each platform people wait on, 1
m in from its track-side edge (as far in as 0.3 m from its far side on a platform under 1.3 m
wide, and none under 1.0 m: the bracket would hang the lantern into a train's width;
Villafranca-Bagnone's west strip is 1.15 m wide on average), clear of its name board and 1.5 m
from a canopy, the lantern 4 m over the top on the same 0.6 m bracket as a wall lamp, reaching
toward the track. A pole that would stand past the platform's end, or where it is too narrow (the
rim of a platform a stair cut short, or one that bends away from its axis: Luni's, whose third
pole fell off it, leaving one) moves in toward the platform's middle to its first place on it,
unless another stands within 9 m. They join the street lamps (`bakeLamps`, each in the tile that
holds it), so the glow and the lamp field read one list.

### Near the chunk only

A chunk's tests ask only what is near them: the boxes are bucketed by their reach (`boxAt`) and the
track's segments in a grid (`trackNear`, which the platforms' track-side edges, the stations' walls
and the crossings' panels read too), both in `src/render/track-index.ts`. Each rail chunk's build is
measured in Node (median of 15 builds, on lucido alone on 2026-10-29, its chunks counted from
lucido's own corner): 0.84 ms on average, 1.38 ms at p90 and 2.17 ms at worst (chunk 3623); with 300
more crossings far off the map 0.87, 1.36 and 2.22 ms, where scanning every box took 1.52, 2.69 and
4.72 ms, past `STREAM_BUDGET_MS` (4).

### Cost

**Cost** (lucido alone, 2026-10-29; not measured again as Fivizzano's line and stations joined):
76 chunks hold railway, 1,240 triangles a chunk at the median, 2,216 at p90 and 5,539 at
the worst (Gragnola's two tracks, platforms and canopy; a chunk's terrain is 2,048); 35,098 solid
and 66,562 decal triangles over the map, against about 4,000 and 48,300 for the flat ribbons and
slabs before. The platforms' and crossings' geometry is built on its chunk's first build, since
`new World` reads no tile: in Node the 5 crossings' fixed parts take 7.7 ms in all, at most 2.8 ms
for one, and the 6 platforms and canopies 11.6 ms, at most 5.1 ms for one, which can take that
chunk's frame past `STREAM_BUDGET_MS` once a page; copied again they take 0.2 and 1.0 ms in all.
Before the tiles, when `new World` built them (245–251 ms, 225–237 without them), 785 chunk builds
swept along the line and through Monzone after the spawn view took 0.47–0.49 ms on average
(0.43–0.44 without the platforms and crossings), 0.94–1.03 ms at p90 (0.93–0.96) and 4.5–8.6 ms at
worst (4.1–7.4, garbage collection), over five runs. In headless Chrome (M4 Pro, 1280×720, dev
server, seed 7, a clear noon) a 40 m/s sweep over the stations and crossings builds 132 chunks in
0.79–0.84 ms on average and 2.9–3.9 ms at worst (0.74–0.81 and 3.1–4.2 ms before), at 60 fps with
no frame over 16.8 ms; "Press any key" at 0.76–0.85 s (0.82–0.99 s), the JS heap after GC
229.6–229.8 MB after the sweep (225.6–226.2 MB), and a frame at Monzone's platforms 58–59 draw
calls and 60,437 triangles (56–57 and 53,215 before), still 19 programs.

## Trains and crossings

Trains are actors with a node per car, and each level crossing's barriers and lights are host
nodes set from the sim's cycle; both draw with materials compiled before the first frame.

### Trains

**Trains** (`src/render/train.ts`): a `TrainNode` is a group of `TrainCar`s (each an `ActorNode`:
a body and a lazily built x-ray box) from the active cab back, placed by `PlaceTrains` (above)
while the group itself stays at the origin, so three culls each car on its own. A model's cars
come from its livery (`LIVERIES`, a `Record<TrainModel, …>`): a cab car (its cab at +X) and a
middle car, built from each car's length, a cab's head and tail lamps, and the head lamps'
height. Car 0 and the last car are cab cars, the last one's body turned about, so a train drawn
with its cab facing either way along the same stretch is the same three cars. Bodies and lamps
are merged once per model and car and never freed; `TrainNode.dispose()` frees only the cars'
x-ray boxes.

### The ATR 220 in DPR livery

**The ATR 220 in DPR livery** (`src/render/atr220.ts`, the colours `dpr*` in `palette.ts`): three
cars of 19.5, 16.5 and 19.5 m, 2.88 m wide; silver sides with a dark window band from 1.5 to
2.45 m, the blue cantrail band and roof, the cab's front raked back 1.6 m at the roof (a red band
under the windscreen, the glass and the dark dome in the middle, the blue hood wrapping either
side and sweeping down over the cab's flank round its side window), a yellow swoosh over a blue
one rising from each end car's door to the nose, a yellow line over a blue one along the rest of
the low floor, lime doors (one a side a car), the roof's air-conditioning unit, cooler and
exhaust stack, and the dark bogies, power pack and gangway bellows. Each body stops 0.35 m short
of its Jacobs joint, where a dark bellows fills the gap, and rides 1 m up over the Jacobs bogies,
0.85 m over the powered bogie under each cab and 0.45 m along the low floor. The livery's
patches stand 1.2 cm out of the side (a door 2.4 cm, over the band it cuts).

### Lamps

The leading cab's three white head lamps (two at the windscreen's lower corners, one at its top) and
the trailing cab's two red tail lamps, on `signalLampMaterials`, which shine by day as well: a train
runs lit in daylight. They are on while an AI driver or the player drives, off on a train left
alone. The beam is the sky's (`DrawSky`, above): no light of its own.

### The x-ray

**The x-ray** on the driven train: one box per car, trimmed 0.3 m at each Jacobs joint and open
there. A whole-car box cut into its neighbour's at the joints, and seen along the train (the
follow camera's view) the next car stood in front of a box's end face, which showed as a yellow
block at every joint. On the line's sharpest curve (151 m in radius) no box reaches into its
neighbour's.

### Crossings

**Crossings** (`src/render/crossings.ts`): `makeCrossings`, called by `makeEffects`, builds for
each road box of the sim's `CROSSINGS` (whose road lines are the global file's copies,
`MAP.derived.crossings`, so making them reads no tile: `world.test.ts`) a barrier per approach on
the pivot the sim gives (on the post right of the way in) and one mesh of road lights per box, for
the page's life; the host hands
them to the schedule as the `Crossings` service (`Lunigiana/CrossingNodes`). Each box stays hidden
until the ground under every way in is in memory (`terrainResident`), when `DrawCrossings` stands
its posts and lights on the road and shows them; the stand-ins compile their programs (the actor
material, the signal lamps) before the first frame, so a box shown later compiles nothing. A
barrier is the arm (red and white 0.5 m stripes from the tip, 0.26 m tall with its top 1.18 m over
the road, a counterweight behind the pivot), three red lamps along it, and the skirt (*grembiale*,
0.6 m) whose bars stay plumb as the arm rises (a sheared matrix: its x along the arm, its y
vertical), so it folds flat against the standing arm. The road light is a 0.45 m red lens 2.25 m
over the road, facing the traffic coming in. The posts, the cabinets and the light's housing are
the track's chunk pieces. `DrawCrossings` reads the `LevelCrossings` resource and asks
`crossingAt` (`src/sim/rail/barriers.ts`) what each box shows at the drawn moment, step plus
alpha: the arm's share down turns it from standing (0) to across the road (1), and `lit` (from the
warning until the arms stand up again) puts the arm lamps and the road lights on
`signalLampMaterials.on`. A train asking for the box while its arms rise lowers them from where
they stood, since the saved state carries the arms' share down at the phase's start (`from`). A
foot crossing shows nothing. Arms and skirts use `actorMaterial`, so no snow lies on the stripes;
only the arms cast shadows.

### Cost

**Cost**, measured in headless Chrome (M4 Pro, ANGLE Metal, 1280×720, dev server, seed 7) by
counting every `renderBufferDirect` by owner: a train in view takes 10 draw calls (3 bodies, 4
lamp meshes, 3 shadow casts), the driven one up to 3 more for its x-ray boxes; a road box in
view 9 (2 arms, 2 skirts, 2 arm-lamp meshes, its road lights, 2 shadow casts). Still 19 programs
at "Press any key" and after trains, lit crossings, a driven train's x-ray and a night drive;
60 fps with no frame over 16.8 ms with a train or a lit crossing in view.

### Measured with every host wired

**Measured with every host wired** (`main.ts`, the same browser and seed, two runs): a frame at
Via Riolo with a train standing over its closed box takes 80–87 draw calls and 85k triangles at
noon (72–80 with no train and the box open) and 63–75 at night (55–69), the train adding 5–11;
60 fps over 10 s with no frame over 16.8 ms, by day and at night. At the spawn, a fresh Chrome
profile per load (12 each), "Press any key" comes at 0.94–1.10 s (0.91–0.93 s before the trains
were drawn and heard; the first four),
the JS heap after GC 5 s into play is 108.9–112.1 MB (105.7–108.6 MB), and a frame takes 78 draw
calls and 54k triangles (73 and 45k); 60 fps over 10 s, with one frame of 33.4 ms in one of the
12 loads and none over 16.8 ms in the others (the build before showed one of 33.3 ms too, in a
reused tab).
