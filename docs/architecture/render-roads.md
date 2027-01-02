# Rendering: roads at grade, bridges' railings, city walls and lifts

## Roads at grade

A road at grade is a ribbon on its road's surface, where the sim stands wheels and feet (the higher
of its profile and the terrain mesh, plus `ROAD_LIFT`: `surfaceY`), and a main road's painted
lines lie 2 cm over that ribbon as it is drawn (`roadPieces` in `src/render/lines.ts`; `strips` in
`src/render/ribbons.ts`; `drape` and `layOver` in `src/render/drape.ts`).

### The ribbon

A mitred section every 2 m and at each vertex, each quad two triangles through its corners, which
alone read the surface. Where the mesh folds up between them (a ridge along a cell's diagonal, a
node far off its neighbours), a triangle the terrain would stand more than 2 cm over (`DRAPE_POKE`)
is cut along the mesh's cell sides and south-west to north-east diagonals and where the profile
meets the terrain, each piece on the surface (`drape`). `drape` reads the mesh at its nodes inside
the triangle and where its sides cross a fold, where alone it folds, and at none when every node of
the cells round it stands that little or less over the plane through its corners. A side the mesh
stands no higher than that over stays straight, as the triangle across it draws it: cut along such a
side too, a triangle stepped off its whole neighbour, 1.35 m on Cesena's trunk 23130070, and the
terrain showed through the crack. 2 cm, as the decals' polygon offset pulls a ribbon a texel's depth
toward the camera: the 1.1 cm the mesh stood over the SS63's ribbon at Fivizzano's junction shows at
none of the game's zooms nor at 40 texels a metre, and cut there, the ribbon drew the kink of the
junction's blend as a dark crease across the road. A ridge where the mouth's hold behind Sarzana's
service tunnel 376037643 (`mouthClaim`, [The mouth's level](../map/profiles-tunnels.md#the-mouths-level))
left a node at the bore's floor beside nodes it did not hold stood 0.56 m through the footway
1462688623. Round Lunigiana's 427 mouths (12 m, every 0.125 m) the mesh stood more than 2 cm
through a ribbon at 21,904 points (342 m²), up to 4.03 m, and now at none. Every road at grade is
drawn so, not those by a mouth alone: over the whole of Lunigiana, read at their corners alone,
4,017 of the 3,249,670 ribbon triangles had a node of the mesh inside them more than 2 cm
through (3,883 farther than 40 m from a mouth, on 1,573 roads: 109 over 0.5 m and 21 over 1 m),
and now 1 of 3,507,996, by 2.0 cm. Where a bank stood through a road's edge the road now shows
whole (the primary 157169406's carriageway, the tertiary 1571048637's dashes), and where the
ground under a way's vertex is far off its neighbours the ribbon follows it: the path 1235787900,
whose vertex 38 lies 51 m down a pit in the terrain between vertices at 1,003 and 1,017 m, now
runs down the pit's face, as the sim walks it, where the face hid it (6.41 m through it; the
data's: OSM maps the path across the pit).

A section whose corner lies past the corner of the mitre at either end of its segment, on the inner
side of a sharp bend, is left out: kept, the quad between them folded back over itself, and its
triangle reached across the mitre over the next segment's ribbon and over that segment's painted
lines, which read their own segment's ribbon alone (`under`). 7.3 m out of the mouth of Via
Tavolara's tunnel 205903868, where its approach 205903866 turns 87° on a 10% fall, the quad before
the bend stood 9.6 cm over the centre line past it. Over Lunigiana, 134 of the lines' 1,415,126
triangles had no piece of their line over their own ribbon at their centroid, on 13 roads, and now
74, on 8: two of them at hairpins of 154° and 157°, where the mitre is clamped and the carriageways
overlap.

### The ribbon's colour

A ribbon takes the colour of the surface the sim reads its road as (`roadHex` in
`src/render/lines.ts` over `roadSurface` in `src/sim/map/surface.ts`), so what a player sees is
what the tyres grip and the steps sound: asphalt dark on the main and residential roads and worn
on service roads, tracks and paths (`asphalt`, `asphaltWorn`), stone dark (`cobbleDark`), gravel
light (`stoneLight`), dirt brown (`dirtTrack`) and sand as the beach (`sand`). A flight of steps
is light stone, as an untagged one (the build's `unpaved`) is drawn, unless OSM tags its treads
dirt or sand. The minimap and the full map draw the roads by class instead ([The full
map](hud-map.md)). On the build of 2026-12-31 (Lunigiana 22a4ded88494c588), drawn by the drawing's
own list of four OSM surfaces, 1,145 of the 25,540 roads the sim reads as stone or asphalt were
drawn as dirt, among them 351 `paving_stones` (the brown bands across Sarzana's paved square), 414
`concrete`, 124 `paved`, 115 `sett` and 43 `wood` (the piers), and now none are
(`road-colours.map-test.ts`).

### The painted lines

**The painted lines** lie on the ribbon as drawn, or on the road's surface where that stands
higher: read at its corners alone, the ribbon stands over the surface between them where the
terrain under one of its edges stands over the profile and under the rest does not, and a line on
the surface sank under it. Each line triangle takes its corners 2 cm over the ribbon's triangles
along the same segment, or over the surface, the higher, and is cut along the ribbon's triangles'
sides where it would come within 1 cm of one (`layOver`). The surface keeps a line at a junction
where it showed before, over another road's ribbon standing higher than this one's (round
Fivizzano's west mouth another arm's ribbon covered the Y at 20 points of a 0.125 m lattice over
its own ribbon alone, and covers it at 12). The ribbon hands each segment's triangles to its
lines as it draws them (`drawnBySegment`), so a line reads no neighbouring segment, which a chunk
draws with its far mitre unmade, and a chunk still equals its cut of a whole-map build. Read on
the surface alone, the SS63's centre lines at its junction by the west mouth of Fivizzano's
underpass 145347886 sank 0.13 m under their ribbon, which the corners held 3.7 m behind the mouth
tilt across the carriageway; round the 427 mouths a line lay under its own ribbon at 5,619
points (88 m²), up to 2.06 m, and now at none. At a junction another road's ribbon still covers
a line where it stands higher (a line reads its own ribbon alone, as a chunk draws no other
road's segments for it): 320 points (5.0 m²) round the mouths of the 5,860 hidden before, up to
0.27 m (by Sarzana's 178397573's mouth, where its approach 521733181 dips toward the mouth 0.33 m
under the tertiary 1337771220 it meets), 12 and 13 round Fivizzano's two mouths, up to 1.1 cm,
where the arm 1509747143's ribbon, read at its corners, stands 7.8 cm over its own surface across
the Y's centre. Over the whole map, at the centroids of the lines' triangles, another road's
ribbon stands over 4,744 of 849,105 (0.56%, on 448 roads, up to 1.59 m), where at its corners
alone it stood over 5,126 of 804,876 (0.64%, 504 roads, up to 1.73 m). Laid on its surface both
ways (a ribbon cut wherever it stands more than 2 cm over its surface too), the ribbons drew 3.0
times the decal triangles read at their corners; within a carriageway's width of a road's ends
alone, 20.1% more (7.5% now), which left Fivizzano's Y whole but uncovered 9% of those points; so
neither is done.

### Cost

**Cost** (2026-11-21): over Lunigiana's 14,783 roads at grade the ribbons and lines draw 4,357,165
decal triangles, 7.5% more than read at their corners alone (4,054,610; the lines 849,169 of them,
804,940). Built one an update in Node, the 393 chunks round Fivizzano's SS63, 376037643's mouth,
Aulla, Sarzana and (0, 0) hold 288,929 decal triangles (280,423) and take 2.16–2.18 ms on average,
1.24–1.28 ms at the median, 5.1–5.3 ms at p90 and 19.7–24.0 ms at worst, against 1.67–1.71,
0.88–0.91, 3.3–3.7 and 19.6–31.7 ms on the build before (three runs each, in turn). Handing a
segment's ribbon to its lines without a sink a quad and a sort a lookup moved none of that
(2.12–2.18 ms on average), so it is not done. In headless Chrome (dev build, `pnpm playtest drive`
at 40 m/s, one run each in turn) the 4,349 m from Sarzana's centre past 378473973's mouth to
376037643's draw at 16.8 ms at p99 with two frames over 30 ms (33.4 and 83.3 ms, where the build
before drew three: 33.4, 116.7 and 249.9 ms) and 246 MB of heap at the end as before, and the
1,206 m over Fivizzano's SS63 junction none over 16.8 ms (239 MB, 238 before); `pnpm playtest
heap` standing at 376037643's mouth reads a first frame at 0.64 s and 228 MB (0.71 s and 230 MB
before).

## Bridges' railings

A road bridge has a low railing along each side of its deck, 0.25 m past its carriageway, where the
map's parapet walls stand ([Collision walls](../map/walls.md)). The railing opens where a road joins the
bridge (`railingsAlong` in `src/render/railings.ts`).

- **Where it opens**: where the carriageway of a road within 1 m of the deck's top lies under the
  railing, as that carriageway is drawn: square at its ends, and filling the outside of its bends
  (`carriagewayCorners` in `src/sim/map/carriageway.ts`, which the map's walls open by too). That
  is a road that joins the bridge, the next piece of the same bridge, or the deck's own next segment on
  the inside of a sharp bend. Its height is its profile's: at a few footpaths the terrain lifts the
  drawn path to within 1 m and the railing stays.
- **A road farther under or over the deck opens none**, also one that joins the bridge elsewhere: the
  deck hides the one under it, and the one over it hides the railing. Within `ONE_LEVEL` (2 m), as the
  map's walls open, the A15 by Sarzana lost 43 m of railing over two service tracks that join its
  decks, but have sunk 1.5 to 1.8 m under them where they cross the railings.
- **A road alongside opens none**: one that turns less than 15° from the deck and shares no vertex
  with it, such as the A15's other carriageway or a footpath beside the deck. Where two decks overlap,
  each keeps its inner railing, which then stands on the other's carriageway: 9.7 km over Lunigiana
  and 1.6 km over Cesena (measured on 2027-01-02), and 0.2 and 0.05 km more beside roads that are no
  bridge.
- **Its ends** are closed and stand clear of the carriageway. A stretch under 0.5 m beside an opening
  is left out.
- **The map's walls open in more places** ([Walls with a level](../map/walls.md#walls-with-a-level)):
  between two decks side by side, by any other road alongside whose carriageway lies under the railing,
  and by a road up to 2 m over or under the deck, as the game reads its surface. There a car still goes
  through a railing. At a bridge's end the wall stands wherever the railing does. Within 0.7 m of a
  joining road's carriageway a wall may stand with no railing.
- **The railway's bridges** open theirs beside another track's deck on their level and beside a
  platform (`railDeckRailings`); **the footbridges** keep whole railings.

Before this, 583 of Lunigiana's 980 bridges that cars can drive on and 201 of Cesena's 626 had a railing
on a joining road's carriageway, 1 m of it or more on 184 and 108. Now none has
(`railings.map-test.ts`). Finding the openings adds under 0.1 ms to a bridge's draw in a chunk's
build, 0.9 ms at worst, and keeps nothing in memory.

## Bridges' supports

Under a deck stand the supports the map build laid out ([Bridges' supports](../map/supports.md));
`drawSupports` in `src/render/supports.ts` draws them with the deck, each in the chunk it stands in.
Before, every deck hung in the air.

- **Piers, abutments and columns** are blocks from the deck's underside to 0.6 m under the terrain at each
  corner, so none shows light under it on a bank. A shaft narrows upward by 0.015 m a metre, to 0.65 of its
  foot at most; over 1.8 m high under a concrete deck it carries a cap 0.9 m deep. Columns stand under one
  beam.
- **An arch** is twelve flat facets with the spandrel walls over them, cut where the whole arch is, so its two
  halves meet across a chunk's seam or a joint of two pieces.
- **Colours** are the deck's: concrete, or the masonry of the railway's, the local roads' and the footbridges'.

## City walls

A `city_wall` barrier ([City walls](../map/features-roads.md#city-walls)) is drawn as a plain wall
of stone (`cityWallPiece` in `src/render/city-walls.ts`). Its top stands the wall's height over the terrain on its line, read every 2 m, and its foot 1
m under it. It is 0.7 m thick, twice `PERSON_RADIUS`: the collision wall is the line itself, so
someone pressed against it stands against the face. Corners are mitred, a ring's first and last too,
and each end is closed. It goes in the solid layer, so it casts shadows and the see-through cut
takes it, and a wall across either sight line opens the cut (`crossesWall`,
[When](render-cut.md#when)).

## Garden walls, fences and hedges

The enclosures ([Garden walls, fences and hedges](../map/enclosures.md)) are drawn as the city walls
are, one piece a line in the solid layer (`enclosurePiece` in `src/render/enclosures.ts`): bands over
the terrain on the line, each a box along it (`wallLinePiece` in `src/render/wall-line.ts`, which
draws both).

- A **garden wall** is 0.25 m thick under a wider cap, in one of seven plasters and stones. A
  **fence** is a low concrete kerb with an iron post every 2 m and two rails, seen through between
  them: bars would be thinner than a texel. A **hedge** is a clipped box 0.6 m wide in one of three
  greens. The colours come from the place its line starts at, so every chunk and session draws the
  same.
- An enclosure of a hedge's height or less never opens the see-through cut, as the player's head stays
  in view over it. A wall or a hedge OSM tags taller does, like a city wall; a fence never does, as it
  hides no one.
- **A breach** is drawn as a gap: each piece asks which stretches of its segments stand (`standing` in
  `src/sim/breaches.ts`). A segment is cut in the same steps whatever stands of it, so a breach changes
  only the steps it reaches. When the sim's list changes, `World.breach` builds the one or two chunks it
  touches again and swaps them in the same frame, so a car never drives through a fence still drawn.

## Lifts

The aerialways of the Zum Zeri ski area (`MAP.lifts`, built in `src/tools/lifts.ts`,
[Pistes and lifts](../map/features-ski.md#pistes-and-lifts)) are static: ropes on masts with a station at each end (a
mast where the lift's `stations` flag is off, because a building stands there, so the ropes end on
something), no chairs, and a magic carpet a belt on the ground. `liftPieces`
(`src/render/lifts.ts`) makes one global piece for each, last in `globalPieces` (`pieces.ts`, after
the stations' pieces; the tiles' lamps draw after every global piece), so a chunk draws it in the
whole map's order with the very triangles a whole-map build sends it. A span's primitives go in the
chunk that holds their middle: a rope is cut into beams of at most 12 m (`SUB`), and the mast and
the station at a span's start belong to that span alone, so none is drawn twice (`lifts.test.ts`
cuts a lift into chunks and counts the triangles). A piece reads the ground only at its pylons, or
along a carpet's belt, inside its segments' box + 50 m, and only when a chunk draws it; a rope more
than 50 m over a chunk's terrain (`HEADROOM` in `chunks.ts`) would appear late, which the Zum Zeri
spans do not reach. The masts and stations go in the solid layer through
`solidMaterial`, with its weather variant and stand-in, and the ropes in the buried one
(`sink.buried`), the same material that casts no shadow: a rope is 0.16 m thick, about a texel on
foot, so it draws as a line, and the shadow map's texel is 0.3 m at its widest (Shadows Normal;
0.15 m at Sharp), where a rope's shadow would flicker. So lifts add no mesh kind, material, program or light, and nothing glows at
night ([Render standard](../standards/render.md): the crisp texel look stays). The see-through cut and
the sightline ignore masts and stations. The line keeps a tree-free corridor
(`LIFT_CUT_WIDTHS`: 13 m under a ropeway, 6 m under a tow or carpet), so no tree grows under a
rope. A rope reads as a dark line 1 px wide at
the game's zooms, 5 to 8, and breaks into dashes at zoom 3 and under, outside what the game shows.
`lifts.map-test.ts` demands every rope stand at least 2 m over the ground under it on the shipped
map, so no rope dips under a crest. The chunk build times near the lifts were not measured.
