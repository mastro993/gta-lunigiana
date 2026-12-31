# HUD: the full map

## Opening and closing

The full map (`src/hud/worldmap.ts`, `#hud-map` in `index.html`): the key labelled M toggles it
(matched by the character it types, so AZERTY works; non-Latin layouts fall back to the key's
position) and Esc closes it; repeats and Ctrl/Cmd/Alt chords are ignored. A click or tap on the
minimap opens it, one on the map closes it, but a click that ends a drag or a pinch of the map
(one that moved more than 6 px, `TAP_SLOP`) leaves it open. In dev builds a click or tap on the
play area teleports the player there first, keeping their heading (`pickOnMap` in `hud.ts`,
`pointAt` in `worldmap.ts` and `mapPointAt` in `map-view.ts`, the same jump as `gta.teleport`,
where the map is zoomed to), and the header says so; one in the margins, the header or outside the
outline only closes it. The click's offset is read in the dialog's own box, so it lands true on a
phone held upright too.

## Showing the area

The map shows the whole area north-up in its own box (the page's, which a phone
held upright lays out sideways), fitted inside its margins, in a frame round the bounds.

## Zoom and pan

The map zooms
and pans (`src/hud/map-view.ts`): the mouse wheel zooms about the cursor (e^(−deltaY / 500) a
notch, a trackpad's pinch, which Chrome sends as a wheel with Ctrl, e^(−deltaY / 100)), a pinch
zooms about the fingers' midpoint and pans with it, and a drag with the main button or one finger
pans; the header names the gestures. Each opening shows the whole map again. Zoomed in, the map
fills the room inside the margins and never pans past its own edges, and along a side where it
still fits it stays centred; the frame is drawn round the part on screen, the north arrow and the
scale bar stand at that part's corners, and only the places on it are named, so zooming in names
the ones the whole map leaves out. The most zoom is 2 px/m (`MAX_SCALE`: 1 km 2000 px). The scale bar is 1 km, or, once that
passes 160 px, the longest of 500, 200, 100 and 50 m that does not. A gesture repaints at the next
animation frame, the overview's part under the frame drawn alone. hud.css gives the dialog
`touch-action: none`, so a desktop touch screen's pinch and drag move the map and not the page.
The overview's lines are baked as wide as the whole map needs them (a road at least 7.5 overview
px, tens of metres at the whole map's scale), so zoomed in they would grow wider than the villages.

## The detail over the overview

Once the frame shows 64 km² or less (`DETAIL_AREA`, 16 tiles' worth: from 0.107 px/m at 1280 ×
720, 0.058 on the phone and 0.167 at 1920 × 1080), the detail (`src/hud/map-detail.ts`) paints the
tiles under the frame over it from their own vectors, in the overview's look at screen resolution
(`paintMap` with `overviewRoad`: roads 1.6 times their width, or `OVERVIEW_MIN` px, whichever is
wider), each clipped to its own square on whole device pixels so no seam shows the overview
through. A tile in memory lends its vectors (`residentTile`); any other is downloaded (`tileUrl`,
the stream's own files, which the browser caches) and only its JSON line and its first section,
the vectors' coordinates, read (`tileFileVectors` in `src/sim/map/tiles.ts`, which refuses a tile
from another build as `provideTile` does), the vectors kept while the map is open (past 16,
`KEPT`, those off the frame go first) and let go when it closes. The detail is painted once for
the frame as it stands and again 120 ms (`SETTLE`) after the map last moved or a tile came; in
between, it is drawn moved and scaled with the gesture over the overview.

## The overview picture

The map itself is
the build's overview, a picture of the whole play area (`overview.png` beside the map's tiles,
[map.md](../map/files.md#the-overview)): drawing it from the vectors would need every tile's at once, and
the game holds only those round the player. The overview is painted in the minimap's layers and
order (`paintLayers` in `src/render/map-style.ts`, on open land over the play area and clipped to
it, transparent outside it), but roads opaque and at least 1.5–3 px wide by class (`OVERVIEW_MIN`: 3
motorway and trunk, 2.5 primary and secondary, 2 tertiary) so the network reads; both paint the
roads narrowest class first, so the main roads lie on top at junctions and overpasses. Its look is
that of a map about 820 CSS px on its long side, painted at 5 overview pixels a CSS pixel
(`OVERVIEW_RATIO` 5 in `src/tools/overview.ts`, about `OVERVIEW_SIDE`, 4096 px, on its long side),
and it is drawn scaled to the fit and smoothed (`imageSmoothingQuality` "high"). So its lines are as
wide as the live paint drew them before the overview on a map that long, scale with the map
elsewhere (narrower in a 1280 × 720 window, wider in a 1920 × 1080 one), and are antialiased where
the live paint drew them crisp at screen resolution.

## Downloading the overview

The first time M opens, the small overview downloads and is shown
([map.md](../map/files.md#the-small-overview)), then the overview's own file downloads behind it
(`overviewPicture` in `src/hud/overview-bitmap.ts`, which holds both pictures): 777 kB, then 8.0 MB. From the key to the picture took 0.76 s at 1.5 MB/s and
100 ms of latency and 2.46 s at 0.4 MB/s and 400 ms, against 5.69 and 20.68 s with the overview
alone (one run each at 1280 × 720, headless Chrome on a 4-core machine with no GPU, 2026-12-25).
The overview is decoded and takes the small one's place only once the map is shown at more than 1
device pixel for 1.5 of the small one's (`SHARP`): zoomed in past 2.3 times at 1280 × 720 and 1.4
at 1920 × 1080, or at once in a window whose map is over 1,280 device pixels wide. If the small
one does not come, the overview is shown as soon as it does; if the overview does not, the small
one stays. A failed download is tried again at the next opening; the overview's also at the first
zoom that wants it, if it failed before the map was shown that large, so on a map that wants it
from the start only the next opening does. Each is decoded with `createImageBitmap` at each
opening that shows it and released when the map closes (`overviewBitmap`): decoded, a picture
holds 4 B a pixel, 63 MB for Lunigiana's overview and 15.7 MB for its small one.

## Labels

The frame, the labels, the
north arrow, the scale bar and the player are painted live at screen resolution over it. It names
the OSM towns, villages and hamlets (`place=*` POIs, localities left out), then the peaks inside a
HUD landmark district of their name (Monte Sagro, Pizzo d'Uccello...), once per place: two of one
name within 1 km (`SAME_PLACE`) are one (OSM's two Argigliano nodes, 198 m apart), farther apart
two (Sarzana's village Castello and Bagnone's hamlet: once per name, the hamlet's lower OSM id had
taken the village's label). A peak is named only inside its own landmark's disc (`PLACES` in
`worldmap.ts`): OSM names five peaks Monte Grosso, and read by the landmark's name alone,
Sarzana's Monte Grosso (issue #20) would have put its label on the first of them, Fivizzano's. The
names look like a game map's (the user's choice, 2026-12-31): white, bold and condensed (Barlow
Condensed Bold, `NAME_FONT` in `src/hud/map-font.ts`, bundled in `src/hud/fonts/` under the SIL
OFL), with a 4 px dark outline, as written in OSM (no capitals), and with no dot. A town's name is
18 px, a village's 15 px and a hamlet's 12 px; a peak's is 12 px in pale stone (`limestone`). A
name stands centred on its place, else above it, below it, right or left of it; a town's or a
village's may also take the corners round it (above or below it, to the right or the left), which
the dense villages of the plains need. A hamlet's or a peak's keeps the four sides: with the
corners too, more names fit, but round Monzone the hamlets take each other's room and Campiglione,
which the user asked for, goes. No dot is drawn, but each place keeps the room round its point a
dot took (6 px square for a town or a village, 4 for a hamlet or a peak): its own name may cover
it, another's may not, since a name over a place reads as that place's. A name slides across to stay
inside the frame. Where that leaves out a town, a village or the player's place and the whole map is
narrower than the room within the margins (`room` in `map-view.ts`'s fit), the names are placed
again with theirs free to slide out into the side margins, and that stands if it leaves fewer of
them out. A hamlet's or a peak's name always stays inside the frame across (sliding them into the
margins too, the phone drew Monte Borra Grande, Cima Belfiore and Monte Tondo wholly outside it).
Zoomed in, the frame fills the room across. The places the user asked the map to name (`ASKED` in
`worldmap.ts`: Monzone, Equi Terme, Gragnola, Colognola, Campiglione, Viano, Vinca, Ugliancaldo,
Tenerano, Monte Sagro and Pizzo d'Uccello) are placed with the majors, ranked between the towns and
the villages (`VILLAGE − 0.5`), and a hamlet's or a peak's name among them may take the corners
round its point as a village's does (the user's choice on issue #21): placed after the villages
(`HAMLET − 0.5`, issue #22's rank), Colognola found no side free of the villages round it at 1920 ×
1080 on a taller map. The majors among them keep their own ranks.

## Names and blips by zoom

As on a game's map, the full map shows more with the zoom (the user's choice, 2026-12-31: zoomed
out, the big places alone, so the map is not crowded). Each kind of place and blip shows from a
zoom in px/m, not in times the fit, so every screen is as crowded at a zoom (`MIDDLE` and `CLOSE`
in `worldmap.ts`):

| From | Names | Blips |
|---|---|---|
| any zoom | cities and towns, and the player's place | stations |
| 0.03 px/m (1 km 30 px) | villages and the places the user asked for | fuel, pharmacies, banks, post offices, landmarks, viewpoints |
| 0.08 px/m (1 km 80 px) | hamlets and peaks | food and drink, shops |

Fitted, the whole map is 0.019 px/m at 1920 × 1080, 0.012 at 1280 × 720 and 0.0054 on an 844 ×
390 phone, so it names Lunigiana's 8 towns alone on every screen; the villages come from 1.6, 2.5
and 5.6 times the fit, and the hamlets from 4.2, 6.7 and 15. Smaller labels were not the answer
for a small screen (the user's choice on issue #22): there too the names come with the zoom.
Zoomed on any village or asked-for place, the frame names it from three times the fit at 1920 ×
1080, four at 1280 × 720 and 1280 × 800, and nine on a phone, where the towns and the villages
round it can crowd it out before (`worldmap.map-test.ts`).

## Placing the labels

The
placement lives in `src/hud/labels.ts`, which reads no map: `worldmap.ts` hands it each place as
a `Label`, its rank (the order labels are placed in, the player's place first), whether it is a
major (the player's place, a town or a village) and whether it is a first (`first`: the player's
place or a town), its point's box (`dot`) and the boxes its name may take, best first, the one that
may stand on its own point (`onDot`) among them. `placeLabels` places the majors first, together:
the place named after the player's district (the one the header shows), the towns and the villages,
the label with the fewest free sides next (the earlier on a tie), so a name with room to spare does
not take another's last side. A side is free when it overlaps no name or point placed, the north
arrow, the scale bar, its own point (but on its `onDot` side) or the point of a major still to place
(a name over a place reads as that place's), and of its free sides a major's name takes the one that
takes the least room from the hamlets and peaks (`roomTaken`: each of their sides it overlaps, and
all of a place's when it covers its point), the earlier on a tie. When that leaves out a town or the
player's place, the majors are placed again rank by rank, the player's place, the towns, then the
villages, each name on its first free side clear of its rank's points still to place, and that
stands if it names the player's place where together did not, or, both naming it or neither, more of
the towns, so a crowded map (a phone) names the place the player is in first, then the towns, before
the villages. With the zoom tiers, a phone's whole map names the towns alone, and a player in Romito
Magra, Trebiano, Ressora, Molino del Piano or Colombiera-Molicciara, among the plain's towns, found
their place named only rank by rank, at the cost of a town's name (2026-12-31). A village left out
alone, or a player's place no order names, keeps the majors named together: sending them all rank by
rank then left out more villages. The hamlets, then the peaks, always go after, rank by rank in the
same way. A place with no side free, or whose point lies under a name or point placed, the north
arrow or the scale bar, is left out. The side that leaves the hamlets the most room is seldom the
one above: taking each major's first free side instead named fewer names, and Tenerano, which the
user asked for, went at 1280 × 720. The names go one by one, each on the side best then, so where a
placement naming every village exists it can miss it, and a small screen showing the whole map
leaves villages of the plain unnamed; zoomed in, it names them. A player elsewhere can cost villages
their names, as their place's name joins the majors. Cima Belfiore's point lies under the north
arrow, so it is not named even for a player on it (the header names it). Chrome measures and draws a
canvas's text with the canvas's CSS letter-spacing, so hud.css gives the map's canvases none: with
the HUD's 0.06 em each name was 0.9 px a letter wider than the tests measure it, so the game named
fewer places than the tests check. `placeGroup` (`labels.ts`, which places one group: the majors
together, or one rank) counts the free sides once a group and keeps the counts up to date: counted
afresh at every step, the placement took ten times as long. It files the boxes by the 16 px rows
they cross (`filed`), tests each only against those level with it, and drops at once the places
whose point something taken covers, with their sides. A zoom or a pan places the labels again every
frame. With every box tested against every other, placing the whole map's 626 places took 42.1 ms at
844 × 390 and 40.7 ms at 1280 × 720 in Node (medians, on a 4-core container, 2026-12-26); it takes
6.2 ms and 8.8 ms. A name's width is the sum of its letters' advances in the bundled face
(`nameWidth`, a table in `map-font.ts`, the canvas drawing with kerning off), so the tests and the
game measure alike and the map measures nothing a frame. The face loads at its first use: the map is
painted again once it is in (`document.fonts.load`), as painted before it came the names showed in
the fallback face.

## Blips

The full map and the minimap mark the places a game map marks with blips (`src/hud/blips.ts`): round
coloured icons, each kind with its own hand-drawn glyph, from the map's OSM points of interest
(`MAP.pois`), a place mapped as an area included where the build keeps what it is: an amenity
(`area:fuel`, `area:hospital`, `area:restaurant`...) or ruins (`area:ruins`). The castles, museums
and shops mapped as areas come as `area:named`, `area:yes` or the like and get none (20 of the 28
castles in Lunigiana's data, Fortezza della Verrucola among them). Most important first, where blips
would crowd: stations and halts, fuel, pharmacies and doctors, banks and ATMs, post offices,
castles, ruins, manors, museums and attractions, viewpoints, food and drink (restaurants, bars,
cafés, fast food, pubs, ice cream), and any shop but a vacant one (the user's choice of the four
groups, 2026-12-31). A blip is drawn only where it covers no name, the north arrow, the scale bar or
a blip drawn before it (`placeBlips`, on a grid of its diameter), so zooming in shows more, as do
the kinds that come with the zoom ([Names and blips by zoom](#names-and-blips-by-zoom)): placing all
of Lunigiana's 1,404 at the whole map's scale at 1920 × 1080 took 0.5 ms in Node (median of 30,
2026-12-31). On the full map a blip is 16 px across (`BLIP_R` 8), drawn after the names; on the
minimap, 12 CSS px across (8 in mobile mode), upright as the map turns, on their own canvas over the
map at three times its resolution, clear of the player's arrow. The full map's legend lists each
kind's blip with its Italian name and its English one down the left margin, where the margin is 150
px wide (`paintLegend`; a phone's is not).

## The player and repainting

The player is a red
arrow in a red ring (no label is red), drawn on its own canvas over
the map, which a timer shows and hides every half second ([Host loop](host-loop.md#host-loop); steady under
`prefers-reduced-motion`; zoomed away from the player, it
is not drawn), with a scale bar and the player's district in the header. It is repainted on open,
on resize, when the pixel ratio changes, when either overview arrives while it is open, and at the
next frame after a zoom or a pan. The dialog takes focus when it opens, so screen readers announce
its title and the district. The data credits (`.credits`) show along its bottom edge; hud.css
hides them while the map is closed, so play keeps a clear screen.
