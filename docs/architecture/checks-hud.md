# Checks: controls and HUD tests

The tests of the controls and of the HUD (`src/hud/__tests__`, and the outings scripted on each
device in `src/sim/__tests__/controls.test.ts`), beside the simulation's in [Checks: simulation and
streaming tests](checks-sim.md):

## The controls

- `src/sim/__tests__/controls.test.ts`: the same outing scripted on the keyboard, a gamepad and a
  touch screen (10 m at 30° to the screen's axes, the keys at 45°, half speed at half push, a sprint,
  50 m in a car with a turn, and out); `driveOf` over the triggers, the stick and a key beside them;
  the train horn's low tone on a control of its own on each device; an outing recorded on the keyboard
  and a gamepad replaying to an equal save.
- `src/hud/__tests__/gamepad.test.ts`: a scripted pad dismissing the title card, working the settings
  and the map and pausing the game as it is unplugged (not while the keys play), the steps a held
  stick takes, the one in play of two dropping out, a stick or a trigger held as the map opens, whose
  buttons the hints name, and a stick behind the title card or a button held through a menu doing
  nothing in the game.

- `src/hud/__tests__/aim.test.ts`: the ground a point of the picture shows drawn back at that point,
  the aim of a pointer and of a stick, the left mouse button firing while the right one is held, the
  buttons let go off the page, Ctrl+R left to the browser, each burst of the mouse wheel one step
  a notch with Shift counted where it comes sideways, Ctrl with the wheel left to the browser, where the crosshair lies and its ring widening with
  the spread however close; `touch.test.ts`: the aiming stick in the place of the blows' buttons, and
  a tap that makes no click; `gun.test.ts`: the corner's silhouette and shells, and the wheel of guns
  with the place it rings.

## The HUD

- `src/hud/__tests__/handling.test.ts`: the handling store (what it stores, restores and
  sends); `src/hud/__tests__/settings.test.ts`: the settings' keys (Esc on to the router, every
  other key kept from the game) and the preset they show (Custom for a hand-set mix);
  `src/hud/__tests__/hud.test.ts`: the prompt by key and by gamepad button, the Esc and M routing (`overlayKey`), the pause, the loop's rest
  and its waking (`restingSource`), and a train's prompt offering to get out only below
  `BOARD_SPEED`;
  `src/hud/__tests__/minimap.test.ts`: the minimap turned screen-up to the top at every yaw, the
  tiles its turned square can reach, nearest first and none off the map, Monzone's tile canvas,
  painted from only its own vectors, getting every fill and stroke (points, colour, width,
  opacity) the 3 × 3 tiles round it would draw on it, in order (`tile-paint.ts`), and a tile
  painted only once it is in memory, nearest first, the minimap never asking for one, a
  jump letting the far tiles go before it paints a near one, and the
  minimap 16:9, 480 × 270 canvas px, 300 m tall on foot and easing out to 400 m driving and
  back; `blips.test.ts`: each point of interest's blip, the most
  important kinds first, a blip over a name or an earlier blip left out, each kind's own look, and
  Lunigiana holding a blip of every kind;
  `src/hud/__tests__/location.test.ts`: the road named in a tunnel under a road, beside another
  bore and by its mouth, on a deck and under it, and a path named by its name, never its ref, on
  hand-built roads; Via Buca, a pedestrian lane in Equi Terme, named; on a grid round Monzone and
  at every road vertex in it, away from bridges and tunnels, the old answer over every road near
  them, in two residency orders, and none where the tile is not in memory (every named tunnel and
  bridge of the built maps in `location.map-test.ts`); `src/hud/__tests__/worldmap.test.ts`: the places the user asked
  for, one place each, each in play and in the HUD district of its name; zoomed in, only the
  places on the frame named, inside it, some the whole map leaves out among them; the whole map's
  names inside the room within the margins; the names coming with the zoom (the towns alone, the
  villages and asked-for places from 0.03 px/m, the hamlets from 0.08, the player's place at any
  zoom); and the
  full map's canvases free of the HUD's letter-spacing, a name centred on its place as wide as
  the names' font measures it, every place spelled in characters the font's table holds, and the
  player marker's blinking, which ends with the map's closing; `labels.test.ts`: the labels (ranks
  in order, the fewest free sides first, each name on its first free side and never over a dot but
  its own on its `onDot` side, a dot under a name going with its label; the majors named together, a
  town's name taking its second side to leave a village its only one, on the side that leaves the
  hamlets the most room, rank by rank, the town first, when together they leave out a town, the
  player's place named rather than a town that wants the same room, and together still when a
  village or the player's place no order names is left out; crowded, where the same rule tested on
  every pair of boxes puts them, and twice as many for about twice the tests); `map-view.test.ts`:
  the fit inside the margins, centred, north up and its aspect kept, and the room within the
  margins, a point on its screen the map point painted there, the zoom about the cursor, the pan
  never past the map's edges, and the gestures; `overview-bitmap.test.ts`: the overview's download
  (once, and again after one that failed while the map was shut), decode (at each opening) and
  release (at each closing, a late one included), and the small overview shown before it, kept where
  it is as sharp, and shown alone when the overview's download drops, the overview alone when the
  small one is missing, drops or does not decode, one decode however often the map is zoomed, and
  nothing held once it closes; `src/tools/__tests__/vite-overview.test.ts`: the small overview's
  size, palette and clear ground, and the plugin that emits and serves it
  (`vite-overview.long-test.ts`: a build with the project's config holds both maps' under hashed
  names, listed in `sw.js`); `src/tools/__tests__/overview.test.ts` and `paint-raster.test.ts`: the
  overview's size under Safari's 16.7 MP, the full map's look in it (open land on the play area
  only, roads by class narrowest first, a tunnel dashed, buildings on top, the sea's pieces with no
  seam on the tile lines between them), the same bytes every run, and the raster painter's fills,
  strokes and clips; `src/render/__tests__/map-style.test.ts`: the areas in the land cover's order,
  the water opaque, and a road in a tunnel dashed in its own look from its start, half its line
  drawn, a path in a tunnel left out, and every fill and stroke in the maps' own colours
  (`PALETTE.map*`), none of the land cover's; `src/hud/__tests__/touch.test.ts`: a hidden stick or
  button letting go, and in a train only ◀ ▶ hidden and, only there, Low horn shown (read from
  hud.css and index.html, and marked by `draw` on the controls, `data-vehicle="train"`).
- `src/hud/__tests__/combat-captions.test.ts`: the subtitle choice surviving reloads both ways,
  blocked storage, and captions following the audio time across a pause;
  `src/hud/__tests__/debug.test.ts`: each kind of knob read its own way (a scale as ×, a share as a
  plain number, a switch as On or Off), the menu's sections following the knob table, and P opening
  the menu by the character it types, never as a repeat or a chord;
  `src/hud/__tests__/map-detail.test.ts`: the detail painting the listed tiles under the frame and
  none past the map, a road painted about as wide as it is, and the 64 km² threshold, further in on
  a small screen than on a big one.

- `src/hud/__tests__/trains.test.ts`: the trains store (a call shown taken until the game steps,
  by `takesCall`, and over a real game read as the game holds it after the step);
  `src/hud/__tests__/debug-trains.test.ts`: the Trains area's texts (lines and their ends named
  by their stations, or by compass points where a line calls at one station alone, waits, trains,
  crossings).
- `src/hud/__tests__/clock.test.ts`: the clock's text, and the weather's icon (the sun by day, the
  moon by night), Italian word and temperature;
  `src/hud/__tests__/sky.test.ts`: the sky store (clamped as the sim clamps, what it sent shown
  until the game steps, Auto heading for and settling on the day's plan, the title card's hold);
  `src/hud/__tests__/debug-sky.test.ts`: the menu's rates and readouts, the odds and seed texts,
  the odds readout equal to `oddsAt`, and the regime's countdown;
  `src/hud/__tests__/title.test.ts`: the clock held behind the title card while the world moves
  on.
