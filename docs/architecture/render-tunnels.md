# Rendering: road tunnels

Every road in a tunnel is drawn as the sim drives it, at its tunnel's floor, with dark walls through
the hill and a portal at each mouth the hill stands over, or an underpass's head wall where the bank
is too low for a portal (`src/render/bores.ts`, `src/render/portals.ts`); a building passage gets
only its road, under its house. Where each mouth is and what stands there is decided by
`src/render/mouths/`, which the map build runs and render draws from, with no drawing of its own.

## The road

`roadPieces` draws a road in a tunnel's ribbons and painted lines as a deck's, on its profile and
`ROAD_LIFT` (`surfaceY` with `lifted`), where `groundZ` stands wheels and feet, never on the hill
over it, and the terrain hides them by depth. A ribbon builds one mitred section a vertex, both its
corners at the vertex's height; where a bend's mitre skews a section on a sloping line, its corners
sit ahead of and behind the vertex, and a whole quad's two triangles tilt off the profile along the
centreline by about g · s · d / (L + d) (the slope g, s from the vertex, the skew d, the quad's
length L), whichever diagonal. So a ribbon that holds its road's profile, a tunnel's or a deck's
(`profile` in `src/render/ribbons.ts`), draws each quad as two halves meeting on its own line, an
edge they share, which holds the profile exactly; water is drawn whole, and at-grade ribbons whole
but where the terrain would stand through them ([Roads at grade](render-roads.md#roads-at-grade)). Drawn whole,
Giucano's path 1335936010, 48% through a 60° turn, lay 10.3 cm off its floor, two of Lunigiana's
bridges (1062529400, 232588086) 2.75 cm and Cesena's tunnel 166880971 5.2 cm. Lunigiana's 59 roads
in tunnels (1,186 m) draw 3,012 decal triangles and its bridges 18,640, Cesena's 64 (5,264 m) 20,344
and 21,780, twice what whole quads drew; the halves add 0.66% to Lunigiana's road decal triangles
(1,640,208 to 1,651,034) and 5.3% to Cesena's (400,770 to 421,832).

## The bore

**The bore** (`borePiece`, the road's second piece, where a bridge's is its deck): a dark wall
(`tunnelDark`, in the chunk's buried mesh: the solid's material, casting no shadow, as the terrain
over it casts none; in the solid mesh a low sun threw a wall's shadow through the hill onto lit
ground past it) along each side of its cross-section (`boreOf`: the carriageway and 1 m each
side), from 0.3 m under the road up to the springing (OSM's `maxheight`, 4 m untagged, and 0.5 m),
or 0.25 m under the terrain over it where that is lower. Each segment's wall is cut at most every
2 m and wherever its line crosses a fold of the terrain mesh (a 4 m cell's side or its south-west
to north-east diagonal, `foldsAlong`), its top meets the springing or it runs out under the
ground, so between two cuts the ground over it is straight and its top runs straight 0.25 m under
it: a wall never stands out of the hill, between its corners as at them (cut every 2 m alone, a
top crossed folds between its ends and stood up to 0.59 m out of the grass). It reaches on to
where the hill meets the floor, and none stands where the ground over a road under a bridge is
lower still. No roof and no lamps. In the bore, and from two to three seconds before its mouth,
the see-through cut opens over it and takes everything over its floor between its mouths, so it
shows the road, the cars on it and its walls' stubs on the hill's rock
([See-through cut](render-cut.md)). A building passage (`passage`, OSM's
`tunnel=building_passage`) has no bore: its house hides its road, and the cut shows it
(`tunnels.map-test.ts` counts the bores and their triangles). The walls follow the ground over a
bore's sides, so a change to the terrain by its mouths changes them. The cars meet them: the map
build stands a bore wall on the floor's level wherever one is drawn over the floor, and the floor
reaches 0.8 m past it
([map.md](../map/walls.md), issue #265).

## Portals

At each road tunnel mouth (`MAP.derived.mouths`, which the build bakes:
[What is baked](../map/profiles-tunnels.md#what-is-baked))
with a portal, the railway's shape round the bore (`portalRound`): the mouth as wide as the bore,
its arch springing at the springing and rising half the bore's half width over it in three steps,
the face wall 2.6 m past the mouth's sides and 1.7 m over its crown with its cornice, and the lined
throat 0.8 m past and 0.4 m over; the railway's single-track portal is the same shape round a 2.4 m
half width springing at 4.6 m, and a double track's as much wider as its tracks lie apart ([Track
and stations](render-rail.md#track-and-stations)). The mouth is open (the user's choice, 2026-12-20, on PR #267):
the face wall and the throat stand round it, so the road is seen running in under the throat's
lining and a car going in with it. The throat's sill falls into the hill with its floor: one plane
from 0.3 m under the floor at the mouth, at the least grade that keeps it under the floor all along
(`measured`'s `fall`, read every metre off the bore's floor or the tracks' rail heads). Level, it
covered a road or a track that falls into the hill; where a floor rises the sill stays level, and so
does the lining's arch either way. At the throat's far end the dark stands only over the bore's
walls (the arch's steps over its springing, over the floor there), where nothing else is drawn under
the hill, and the road runs on between the walls under it; a head wall's opening, no higher than the
walls, has none unless its floor falls. The terrain inside a throat is not drawn (`src/render/throats.ts`,
the terrain's `CLIP_THROATS`): the map's ground over a tunnel's first metres stands lower than the
throat's top (why the throat is there), and its surface would run through the throat over the road.
A portal records its throat when it is drawn, its length read off the ground; the terrain (and the
ground cover laid on it, drawn as the terrain) is clipped from the throat's sill at its lowest to
its top, so where the hill falls away under a throat its ground still shows. The 16 throats nearest
the camera's focus are clipped among those in sight (their face within twice the view's reach, the
ground foreshortened from 30° up, and a throat's 41 m past it), picked again once the focus moves 8
m, the view's reach changes or a portal is drawn; the terrain's fragments loop only over those,
often none. The mouth's sides stand 3 cm inside its arch's steps, in front of the bore's walls on
the first step's plane, which flickered through the lining. Against the commit before (2026-12-20,
production builds on one loaded machine, 7 alternating runs each): the phone's first frame 6.30–6.56
s (median 6.39) against 6.23–6.55 s (6.35), its longest task 266–313 ms against 260–298 ms, 4.941 MB
before it against 4.927, heap 130–131 MB against 129–130; on the desktop by the Galleria Albiano's
mouths 60 fps, p95 16.7–16.8 ms on both. It is concrete (`plasterGrey`, a `limestone` cornice) on
the main, provincial and unclassified roads and old stone on the rest, as their bridges
(`bridgeHex`). A portal stands where the ground over its tunnel rises, somewhere along it, as high
over the road as the springing and the face wall (`leastCover`: 6.2 m untagged); under a lower hill
than its arch needs (an underpass through an embankment) the arch rises only as far as leaves its
face wall under that ground (the east mouth of the 16 m underpass under the SS63, OSM 145347886: its
crown 5.41 m, the railway's proportions giving 6.25 m). The throat runs in from 3 m, a metre at a
time, until the hill stands 0.5 m over its top, at most 40 m and never past the tunnel's middle, all
baked: the SR445's 12 and 13 m, the 196 m track's south mouth 6 m and its north mouth 40 m, where
the ground over the first 50 m of the tunnel stands 2.7 m over the track at most, so its throat
stands out of the slope as a lined gallery.

## Clear of the roads round it

No part of a portal stands on another road. The build tests its footprint (the face wall under its
cornice, which stands 0.2 m proud of it all round, and the throat; `clearance` in
`src/render/mouths/clear.ts`) against every road's carriageway but those of its own tunnel, and the
track's bed (2.1 m either side), at points every 0.25 m along them, from the portal's foot to its
top, but where a road carrying on out of the mouth fills the arch (the bore's width). A throat stops
short of a road over it; a portal whose face wall would stand on one (its mouth at a junction, or a
road crossing just in front of the hill) stands back into its tunnel along its line a metre at a
time (`back`), facing out along it, at most 40 m and short of the tunnel's middle, and with no spot
clear a head wall is tried. On Lunigiana the 87 m path under the line at Equi Terme stands back 7 m
from the tertiary road its south mouth opens onto (whose face wall stood 7 m over it) and 1 m from
its own steep approach at the north mouth, whose throat stops at 3 m, short of the track over it (40
m before); the west mouth of a 16 m underpass under the SS63 (OSM 145347886), where the SS63 passes
over lower than a portal's top, gets a head wall. On Cesena Via Spadolini's two mouths, whose
portals would stand on its cycle path's own tunnel 7 m beside it, get head walls; the Secante's west
throat stops at 6 m, short of Via Santa Rita da Cascia (33 m before).

## Head walls

**Head walls** (the user's answer to PR #97's second open question): where no portal stands, under
a lower bank, an underpass's head wall: the portal's pieces (`portalPiece`) in a shape of its own
(`headWall`), a plain face wall 1 m past the bore's sides over a flat-lintelled opening as wide as
the bore and as high as its clear height (OSM's `maxheight`, 4 m untagged), a 0.5 m lintel over it
(the bore's headroom, so it reaches where a portal's arch would spring) under a coping (the
portals' cornice, 0.3 m), and its throat behind it, lined round the opening as a portal's (0.8 m
past its sides, 0.4 m over it), coloured as the portals (`bridgeHex`). One stands where the ground
over its end of the tunnel (its road's line, run on along the roads of its tunnel that go on from
it, 40 m in, short of the middle) rises as high over the road's surface as its coping and the 0.25
m the bore's walls keep under the terrain (`leastWall`: 5.05 m untagged): an opening of the clear
height, the lintel and coping over it, never standing out of its bank. It stands clear of the
other roads and the track as a portal does (`clearance`, above), and its throat runs in from 3 m,
a metre at a time, until the hill stands that high over the road, and must get there short of any
road in its way and of the tunnel's middle, so its top always stands under the bank it meets; it
never stands back (in a bank lower than a portal's, its road would run under the ground in front
of it). Lunigiana's include Pieve San Lorenzo's 29 m underpass under the station, at its south
mouth, in old stone under Via della Stazione (its coping 1 m under that road's surface). Cesena
has 4: Via Spadolini's two (concrete, their throats 10 and 11 m, the bank 5.10 and 5.13 m), the
Sottopasso Cervese's east mouth, buried before its approach cut it, and, since issue #20, the car
park ramp 68296970's north mouth, 6 m under the access road since the ramp keeps its clearance
under Via Piazzale Sanguinetti (`tunnels-cesena.map-test.ts`). The L has none, the coast 1. The
shape is the user's answers to issue #111: the flat lintel stays on old stone too (a segmental
arch rising 0.5 m read as 1–2 texels of step at Pieve San Lorenzo and lifted its coping under Via
della Stazione's deck; rising 1 m it opened the mouth), the 0.5 m lintel stays (a thinner one
opened no mouth on any region), the box may run in up to 40 m (capped at 8 m, Via Spadolini's two
would open onto a bare cutting), and a head wall never stands back (allowed to, the cycle path
beside Via Spadolini got walls 9 and 10 m in, with 3.05 and 3.30 m of ground over the path in
front of them and nothing leading into them).

## Open mouths

At the rest, for one reason the tunnels map tests find again by geometry (`whyOpen` in
`src/render/mouths/__tests__/mouth-checks.ts`): the ground at the mouth itself already stands the
bore's clear height (4 m untagged) over the road's surface, buried (its ramp is not in the map's
ground, so a face there would stand inside the ground, seen only through the see-through cut; the
user's answer to issue #111's fifth question, for portals and head walls alike: Vezzano Ligure
station's stair stubs 1419380924 and 1419380925 are buried under the stairs over them); a house
stands over the way within the mouth's end of the tunnel at its level, the ground under its lowest
corner (`z0`) less than the bore's clear height over the road (a covered way, which the house hides
as it hides a building passage: Cesena's arcades and covered ways, and Via Gioco di Sopra's west
mouth at Gragnola, where OSM draws the tunnel 4.5 m north of the road, through the garage beside it:
[Via Gioco di Sopra at Gragnola runs through a garage](../map/limits-accepted.md#via-gioco-di-sopra-at-gragnola-runs-through-a-garage); a house on the hill over a bore keeps its mouth's portal);
the ground over that end never rises to `leastWall` (a road under a rail bridge, whose deck stands
over the lowered ground, or under a cover the map's ground does not hold: Via S. Nicola's 19 m in
Gragnola, and Pieve San Lorenzo's north mouth, which runs under the rail decks, the ground over its
end 4.83 m at most); or no room for either (another road or the track in the way of the wall or its
throat: Cesena's cycle path beside Via Spadolini, where a service road on its bank, 3.2–3.4 m over
its floor about 7 m in, stops each throat at 4 m, short of the bank, and the A15's twin bores at
Barbarasco, each face standing on the other carriageway). A path's or steps' tunnel meets the ways
at grade at its ends on their level, and where OSM maps its ramp inside the tunnel, the ramp dips in
the bore from the mouth: Cesena's Sottopasso del Mare between two ends of Via del Mare, and the
Sottopasso Ravennate from Subborgo Federico Comandini, each under the rail. Their mouths open under
too low a bank or for want of room (issue #127: held at the rail's clearance where a road at grade
set their level, those ends stood 5.4–5.8 m under that road, buried, and the bore stepped down at
the node it shares with it). Each region's tunnels map test (`tunnels.map-test.ts` and its regions'
twins) pins how many mouths have each. Before Sarzana's part, which brought 304 mouths (issue #20),
Lunigiana's 123: 24 portals, 3 head walls, 96 open (none buried, 27 under a house, 63 under too low
a bank, 6 for want of room). Before Aulla's part, and the paths' approaches that cut some of
Cesena's (issue #19), Lunigiana's 56: 12 portals, 2 head walls, 42 open (none buried, 14 under a
house, 28 under too low a bank), and Cesena's 77: 6, 2, 69 (7, 47, 13, 2). Fosdinovo's part brought
24 tunnels, all its villages' covered passages and footways (in Giucano, Pulica, Fosdinovo, Bardine,
Castelpoggio, Caniparola, Ponzanello, Canova and Ceserano): 9 building passages and 28 open mouths,
13 under a house and 15 under too low a bank, as the ground the map holds stands at most 2.21 m over
any of their floors (every 0.5 m along them, in Fosdinovo's 1503940160; 1.95 m while each road was
cored at its chain's widest piece), short of an untagged head wall's 5.05 m (`leastWall`). Before
the head walls Lunigiana had 16 open of its 28 mouths then, Cesena 68, the L 9.

## Why baked

A mouth is an end no other road in a tunnel goes on from or runs through (a way ending where another
runs on through the bore is a junction inside it, as Aulla station's ramps 1408285960 and 1408285964
meet its underpass 1387000572), and the road that would can lie in a tile that does not hold the
mouth's own piece (the far end of a 196 m tunnel), so a mouth found tile by tile would depend on
which tile came in first, and a chunk build would stop matching a whole-map build; whether a portal
or a head wall stands clear reads every road round it too, and whether a house stands over the way
the buildings round it. Baked like the lamps, each portal and head wall is a global one-point piece
where it stands, after the railway's, reading only the terrain under its face wall's ends (within 10
m; `REACH` is 50); a bore reads the terrain along its own segments. Lunigiana's 12 portals are 504
solid triangles and its 2 head walls 76, Cesena's 6 portals 252 and its 2 head walls 76 (42 a
portal, 38 a head wall).

## Measured

**Measured** (2026-11-06, Node and headless Chrome on an M-series Mac under other work, dev
build, `?seed=7`): the chunks within 200 m of the SR445's tunnel build in 0.66–0.68 ms each on
average (44 chunks, the median of five builds, two runs), those by Monzone station 0.59–0.60 ms
(46); standing by its east mouth (the bot's heap mode, now `pnpm perf --at=-2228,4365`, two runs) the first frame
came at 0.47–0.73 s, the slowest frame was 16.8 ms and the heap after GC 151 MB, and a 40 m/s
drive through it (`pnpm playtest drive --route=-2185,4334,…,-2453,4487`, 309 m along the SR445)
had no frame over 16.8 ms, at most 4 tiles in memory and 157 MB at its end. By Pieve San
Lorenzo's head wall (`--at=5039,3598`, 2026-11-07, two runs) the first frame came at 0.43–0.45 s,
the slowest frame was 16.8 ms and the heap after GC 156 MB; the 15 chunks whose square comes
within 200 m of it build in 1.00–1.04 ms each in Node (the World's own build, the median of five
builds of them all, two runs), 0.99–1.02 ms with the head wall left out, against 1.04–1.06 ms for
the 14 so near Monzone station and 0.58–0.59 ms for the 22 so near the SR445's tunnel, counted
the same way that day.

## Limits

Inside a rail tunnel's throat the train is hidden behind its lining from a view that does not look
into its mouth, since the cut opens there only where the terrain, a building or a tree hides the
player; through the mouth it is seen as far as the dark at the throat's end. A road tunnel's cut
opens over its throat before the car goes in ([See-through cut](render-cut.md)). Past the 16
throats in sight nearest the focus the terrain is drawn in a throat again: a 17th mouth in view
shows the hill in its arch. Where a road's bore bends inside the throat its walls, which follow the
road, cross the lining. At the A15's twin bores (3 pairs, their mouths 13.8–14.4 m apart) the end of
one portal's face wall stands 0.35–0.77 m inside the other's mouth, over its shoulder: the bake
places each clear of the other's road, not of its mouth. Through the cut the bore's road lies in the
sun as the road outside, the hill and its walls casting no shadow on it (before the walls left the
solid mesh, the sun-side wall shaded part of it; by the SR445, whose hill is gentler than the
shadows' 20° floor, that was all their shadows reached, 2026-11-06). The bore's road is drawn with
the snow and the wet of the road outside, as are a building passage's and the road under a deck,
though the sim keeps them dry and bare ([Shelter](../weather/ground.md#shelter)). Between a mouth
and a portal stood back from it the road runs on as the map's ground lets it, so where the hill
already stands over the floor there it is hidden (the 87 m path's north mouth lies 1.6 m under the
terrain). A mouth open for want of room shows its road running into the bank (Cesena's cycle path
beside Via Spadolini, 2 mouths). A head wall's throat runs in until the bank stands over the wall,
so where the bank rises some metres in, its roof shows above the ground in between (Via Spadolini's
south throat, 10 m, over the cutting it starts in), as a portal's throat does on a low slope. A head
wall under ground the map holds at the mouth (Cesena's two path underpasses, whose ramps it does not
hold) shows only through the cut.
