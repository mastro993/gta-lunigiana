# HUD

The HUD (`src/hud`) is plain DOM over the canvas, with its markup in `index.html`. It reads only
the `PlayerView` and `SkyView` inspectors (`src/sim/views.ts`, `hud.update(view, x, y, angle,
yaw, sky, dt)`) and the map; the handling store also reads the `HandlingView` inspector, the dev
sky store `SkyView`, and the dev trains store `TrainView`:

## View models

- `PlayerView` returns a `PlayerViewModel`: previous and current pose, velocity, mode (`foot`,
  `driving`, `down`, `dead`), the driven vehicle's label and speed (a car's `model`, for the dev
  teleport's `clearSpot`; `kind: "train"` for a train, its speed toward the active cab's way), the
  player's `Footing` (`z`, m a.s.l.: on foot the ground they stand on; driving a car the ground
  under it on its wheels' ground, `wheelsAt`; driving a train the rail head under the active cab),
  the vehicle or train in reach (label, occupied by a driver, stolen), and the view's quarter turns.
  It includes health when below full and distinguishes a knockout from a fatal incident. In a
  game with guns `gun` holds the gun in hand (or held before), its name, rounds and stock, whether
  it is drawn or reloading, what is in the four slots, the one held, the wheel of guns while it is
  open and, while the gun can be used, its `aim`: where the crosshair stands, the spread's radius there,
  whether it is at full range, held up and on a person (`gunView`). The `Score` is not in it: the
  HUD shows no score until its design is settled.
- `TrainView` (`src/sim/rail/view.ts`) returns a `TrainViewModel` for the dev trains store, which
  the debug menu's Trains area and `gta.trains()` read: per line the seconds until its next train
  may enter (null when none is due) and the end it enters from; per train its id, label, line, s,
  speed, facing, its AI driver's state, the station it calls at next (or stands at), who drives it
  (`ai`, `player` or `none`) and whether it is stolen; per crossing its centre, road, whether it is
  a foot crossing, its phase and what it shows (`crossingAt`).
- `SkyView` returns a `SkyViewModel`: the game time (`seconds`) and `rate`, the Rome wall clock at
  that time (`local`), the `Weather` value, its seed and day plan included, and what the rivers
  carry (`flow`, m³/s per km² of catchment). Host code calls the
  sim's pure sky functions on it itself (`conditionsAt`, `sunOver`, `describeWeather`, `regimeAt`,
  `untilChange`), so the HUD reads the weather as the physics and the sound do; the day's odds
  are module content, which the menu reads with `oddsAt` at `place()`'s latitude.
## Clock, death and loading screens

- The clock and weather readout (`src/hud/clock.ts`) stand in the minimap's top corners
  (`#hud-sky`), the weather left and the time right, where GTA VI shows it: small white text in
  the map names' face with a dark outline and no panel (the user's choice, 2027-01-02).
  `#hud-clock`, a `<time>`, shows Rome's time as a 24-hour "HH:MM" (`clockText`). The weather is
  an icon for the sim's weather where the player stands (`weatherReadout`, its shapes in
  `WEATHER_ICONS`: [which weather shows which](../weather/look.md#the-hud-and-the-dev-menu)),
  labelled with the Italian word for screen readers, and the air's temperature at the ground under
  them, to the whole degree ("9°"). The ground's height is looked up with the place names, after 2
  m of movement; the DOM is touched only when something changes; neither is a live region, so
  screen readers are not told every minute.
- Killed (mode `dead`), the HUD darkens the screen, the minimap included, and shows "Sei morto"
  (`#hud-wasted`, an alert, so screen readers announce it), fading in over 1 s (at once under
  `prefers-reduced-motion`), until the player is back at the start; the touch controls hide all but
  ↺ and ↻, as on a keyboard only Q and E still act on the game; the full map (M, Select, or a tap on the
  minimap) and the settings (Esc or Start) still open.
- The health meter (`#hud-health`), shown while the player's health is below full, stands at the
  bottom centre, and over the minimap in windows 640 px wide or less, where the minimap would cover
  it; the combat captions there stay above the meter.
- While the player's last input came from a gamepad (`PlayerView`'s `gamepad`) the prompt names its
  buttons (`PROMPT_KEYS` in `src/hud/hud.ts`: Y, B, D-pad ↑ for F, G, I). The class `gamepad` on
  the page has hud.css show its hints on the full map and on Resume, and a ring round the control in
  focus in the settings.
- Waiting for a tile ([Host loop](host-loop.md#host-loop)), after 300 ms `hud.loadingMap` shows "Loading map…"
  (`#hud-loading`, `role="status"`, so screen readers hear it politely), in the prompt's panel above
  the prompt; the frame is not drawn meanwhile, so the HUD keeps its last text.
## The prompt and the place name

- `boardingAt` (`src/sim/rail/boarding.ts`: the vehicle in reach by `vehicleInReach`, else the
  nearest train door in reach, each only on the level of the player's
  `Footing`, `onOneLevel`) answers both the HUD prompt and the `EnterExit` action, so the
  prompt never offers something the key will not do; so does `boardable` for getting out of a
  train, which only slower than 1.5 m/s lets the player out. The touch controls' action button
  shows the prompt's verb (`actionFor` in `src/hud/hud.ts`).
- Location (`src/hud/location.ts`): the name of the road the player is on or nearest, within 15 m,
  if it has one, and the district disc from `districtAt`. Tracks are skipped. A path (footways and
  pedestrian lanes are paths: Via Buca in Equi Terme) or a flight of steps is named by its name
  alone, never by its ref, which on a CAI path is its trail number; one with no name, or with only a
  code for one ("291", "37B"), is skipped, so the road beside it is named (`nameable`): on the steps
  375205230, which no address names, Via Aurelia Sud, 14 m off. A class the build does not emit is
  never named. The road is searched among the roads of the player's place (`placeAt`: the tile's
  vectors, every road within 32 m of it), with their names from `MAP.roads`, in the whole map's
  order, so a tie goes to the lowest road index, then its first segment; where that place is not in
  memory, which never happens under the player, it names none. It is told the player's `Footing`
  (`PlayerViewModel.z`, `roadOn`): a bridge or a tunnel `ONE_LEVEL` (2 m) or more over or under it
  where its line runs nearest is passed over, even where it comes down to their level farther on,
  and for a player that far off the ground at grade (on a deck, in a bore, on a
  train's bridge) so is a road at grade. Someone on a deck or in a bore, out to its verges or its
  bore's walls and not past its road's ends, is on that road, whatever other line lies nearer in
  plan: by the nearest line alone a car by the kerb of the A15's Galleria Albiano read "Via Serra",
  the road over the hill (issue #269). Where two decks or bores overlap (a twin's edge, a fork), it
  is the one they lie deepest in as a share of half its carriageway. Looked up again only after
  moving 2 m, up or down too.

## The minimap

- The minimap (`src/hud/minimap.ts`) is blitted around the player, 16:9 like a game's radar, 533
  m across and 300 m tall on foot ([wider while driving](#the-minimaps-zoom)), turned with the
  view so that screen-up is up, from offscreen canvases of one 2 km tile each. hud.css shows it at
  240 × 135 CSS px, 0.45 a metre (`BASE`), and its canvas holds two pixels for each of those each way
  (`SHARP`: 480 × 270, 0.9 px/m, so on foot the blit is 1:1 and smoothed), which keeps its lines and
  buildings crisp on a high-density screen and their edges smooth on any other; lines are sized in
  CSS px. In mobile mode it shows at 176 × 99 CSS px, where the top row starts right of it. A tile's
  canvas is 1804 × 1804 px: its 1800 px and 2 px past each side, so neighbours overlap under a turned
  blit instead of leaving a seam (3.3 MP, 13 MB). One canvas of the whole
  region would pass Safari's 16.7 MP limit as the map grows (Lunigiana's was already 2340 × 3000 px,
  7 MP). A tile is painted from that tile's own vectors (`tileLayers`: its areas (the lakes and
  river polygons over the land, the gravel bars over those and the sea, in `mapSea`, last, its
  pieces as one fill, as they meet edge to edge on the tile lines; a beach in `mapSand`), water,
  roads and buildings, every one within the tiles' 32 m halo of its square, in the whole map's
  order, the roads' attributes from `MAP.roads`) and the global rail whose boxes reach it (± 1 CSS px
  and 20 m, the widest stroke's half, inside the halo, so the tile holds every feature its canvas
  can show), in the minimap's look (`src/render/map-style.ts`, which the full map's overview and
  detail share: a stylised game atlas in the maps' own colours, `PALETTE.map*`, which the user chose
  over the land cover's colours, as those read as a satellite picture: open land sage, fields olive,
  parks and scrub lighter and woods deeper green, the towns' ground blue-grey under slate buildings,
  rivers and lakes cyan, the sea deep blue, and roads by class, `mapRoadHex`, cream with motorways
  and trunk roads white and tracks grey-green; water opaque and at least 1 px wide, since a faded
  stream showed darker wherever two strokes overlapped, and a stream under a pixel wide in a muted
  blue-green, `mapStream`, since in cyan the mountains' thousands of streams drowned the map; a road
  in a tunnel dashed in its own look along its whole line, its dashes and the gaps between them each
  twice its width and 2 px long from its first vertex, `dashesOf`, so the SR445 reads unbroken
  through its tunnel by Groppoli; a path in a tunnel, as every path, left out), on open land over
  the play area and clipped to it (`MAP.outline`: an area reaches the built terrain's box, an L's
  notch included). It is painted once the player comes within 600 m of it along either axis and the
  tile is in memory (`residentTile`): one a frame, nearest first. The minimap never asks for a tile;
  the stream fetches every listed tile within 1 km of the player (`NEAR`) anyway, so painting waits
  only for the download. Only listed tiles are painted (`isListed`), so an L's notch shows the dark
  background. Past 900 m it is let go before the next is painted (its canvas set to 0 × 0, since
  Safari caps the memory of all canvases), so at most 4 are kept (52 MB).
  The blit draws the tiles within 306 m, the turned
  rectangle's half-diagonal (408 m driving). Painting a tile takes 6 ms with the GPU's work
  for Monzone's village tiles (-1_0 and 0_0) and 4 ms for -1_-1 and 0_-1, 1 ms more than at 0.3 px/m
  (medians of 8 in headless Edge on an RX 9070 XT, 2027-01-02); from its own vectors it paints the
  fills and strokes the whole map would, in the same order (`minimap.map-test.ts`). A click or tap on
  the minimap opens the full map.
- Over the map, the minimap draws the [blips](hud-map.md#blips) within its view, upright as the map
  turns, each 12 CSS px across (9 in mobile mode) and clear of the player's arrow and of each
  other. None stands under the weather and the time (`CORNER_ROOM`).

### The minimap's zoom

- Driving (a car or a train), the minimap zooms out to 711 × 400 m, 0.75 of its scale on foot
  (`DRIVING_ZOOM`), since a driver needs to see further ahead than a walker (the user's choice,
  2027-01-02); it is the step the view itself takes in a car (33.75 m of height to 45). Getting in
  or out, it eases at the view's rate (`ZOOM_RATE`, 3/s: 95 % of the way in 1 s), and under
  `prefers-reduced-motion` it changes at once. The same tile canvases are drawn smaller, roads
  with them; the arrow and the blips keep their size.

## Settings and their stores

- The settings (`src/hud/settings.ts`), in every build: Esc opens and closes them, except that
  Esc closes the full map first while it is open, and does nothing on the title card. In mobile
  mode the pause button (`#hud-pause`, II, top right) opens them, and Resume
  closes them. A gamepad's Start opens and closes them too, its D-pad or stick steps the focus
  through their controls, passing a disabled one over (`step`), and A clicks the one in focus
  (`pick`, [The gamepad's menus](host-loop.md#the-gamepads-menus)). The pause button gives up focus before the dialog opens, so closing it does not leave
  focus on the button for Space (the handbrake) to click again. The title stays at the top and
  Resume at the foot, and the body between them (the sections and the data credits) scrolls when
  the screen is short, so Resume is always one tap away (a touch screen has no Esc): on an
  844 × 390 screen the body overflows, and mobile mode sets it in smaller type. They pause
  the game as the map does, the last frame drawn dimmed behind them (drawn again when the window
  is resized or a graphics setting changes: the sky host's draw, the blob shadows, then the view).
  Their Gameplay section holds "Vehicle physics": a radio button for each preset
  (`HANDLING_PRESETS`, with its description), the current one checked, and none with a Custom note
  when the knobs match no preset ([gameplay.md](../gameplay/handling.md#presets)). Their Graphics section
  holds a radio button for each graphics preset (`GRAPHICS_PRESETS` in `src/render/graphics.ts`,
  with its description) and under it a row per graphics switch, each level with its "what you
  see" line: Shadows' radio buttons (Off, Normal, Sharp: [Lights](render-sky.md#lights)), then an Effects
  checkbox for each on/off switch (`EFFECT_ROWS`: Ambient occlusion, Edge highlights, Distance
  haze: [Post pass](render-post.md#post-pass); Surface detail: [Surface
  detail](render-surface.md#surface-detail); Shine: [Surface weather](render-surface.md#surface-weather); Reflections,
  Golden hour: [Post pass](render-post.md#post-pass); Bloom: [Bloom](render-post.md#bloom); Sun shafts: [Post
  pass](render-post.md#post-pass); Lamp beams: [Night lights and glow](render-sky.md#night-lights-and-glow); Ground cover: [Ground
  cover](render-ground-cover.md); Ambient life: the falling leaves, the fireflies, the chimneys' smoke and the [birds](render-birds.md), under `DrawEffects` in
  [Rendering](render-schedule.md)), then Weather
  detail's radio buttons (Off, Low, High: the rain splashes in [Post pass](render-post.md#post-pass), the trails
  in [weather.md](../weather/look.md#what-it-looks-like)). With Shadows Off the Sun shafts checkbox is
  disabled, and its line says it needs Shadows (`whyBlocked`). A set of switches no preset sets
  checks no preset and shows a Custom note.
- The graphics store (`src/hud/graphics.ts`) holds the player's graphics switches and applies them
  (`applyGraphics`: the sky host's Shadows level and its Sun shafts and Lamp beams switches, the
  blob shadows, the post pass's depth effects, water reflections, rain splashes, distance haze and
  golden hour, the lit materials' `uSurfaceDetail` and `uShine`, the bloom's switch, the trails' and
  the cold's Weather detail level, the world's ground cover (`World.groundCover`) and the ambient
  life (`AmbientLife.show`)) at once and on every change. It keeps them in `localStorage` under
  `gta-lunigiana/graphics`: a preset's name while the switches match it, else the switches. No two
  presets set the same switches, so the preset shown is the one the switches
  match (`presetOf`): High with Ambient occlusion unchecked is Medium. A first launch starts at
  Medium in mobile mode (a coarse pointer) and High elsewhere; a stored choice it cannot read (an
  unknown preset, a missing or unknown switch, a value of the wrong kind) falls back to that preset
  switch by switch; where the browser blocks storage the choice lasts until a reload. It is host
  state, never in a save.
- The handling store (`src/hud/handling.ts`) holds the player's handling for the settings and the
  debug menu, so both show the same choice: it sends each change as `SetHandling` events and
  keeps it in `localStorage` under `gta-lunigiana/handling`. A preset is stored by its name, so a
  preset retuned in a later build reaches the player; knobs set by hand are stored as the knobs.
  At load it sends the stored handling before the first step.
- The combat subtitles checkbox keeps its on/off choice in `localStorage` under
  `gta-lunigiana/combat-captions`. With storage unavailable it lasts until a reload.
  Subtitle timing follows the AudioContext clock so both speech and text pause together.
## The crosshair and the gun's corner

In a game with guns (`html.guns`, which hud.css reads for the title card's hints too):

- **The crosshair** (`src/hud/crosshair.ts`, `#hud-crosshair`) shows while the gun can be used and
  the mouse points it, it is held up, or the last device used is a gamepad. While the pointer is
  within range it lies at the pointer's own pixel, in the frame being drawn, and the cursor hides;
  else it lies where the sim has the gun point, moved with the player as drawn between two steps
  (`crosshairOn`). Its ring is the spread's radius on the ground at the view's scale, drawn as a
  circle on the screen. Near the player that is a few pixels, which would lie under the dot, so 6 px
  are added to it in quadrature: every cause still widens the ring there, and past 20 px it is less
  than a pixel too wide. White with a dark edge, so it reads by night and on snow; red while a
  person the player can see stands in it; and a cross for 0.12 s once a bullet strikes a person, an
  animal, a vehicle or a train (`Gunfire.struck`).
- **The corner** (`src/hud/gun.ts`, `#hud-gun`) stands over the speedometer's: the name, the rounds
  in the magazine and in the class's stock (a dash while a magazine reloads; a gun that loads by
  shells counts them in; red at none) and the gun's
  silhouette, on foot only. Put away, it fades after 3 s, showing the gun held before. In mobile
  mode only the name shows there, over the two buttons that take its place.
- **The wheel of guns** (`src/hud/gun.ts`, `#hud-wheel`) shows while the sim has it open: the four
  slots and hands free on a circle round the middle of the screen, clockwise from the top (`WHEEL`),
  each with its gun's silhouette and name, an empty slot faint. The place the stick has picked, else
  the one held, is ringed. On a touch screen its places are the buttons (`touch.ts`), and while it is
  open every other button but the gun's icon goes, and the minimap lets taps through to them
  (hud.css). A tap on the game makes no click, which would otherwise press what lies under a place
  once the wheel has shut beneath the finger. The three
  silhouettes are symbols in `index.html`.

## Pausing

- While the full map or the settings are open, or a tile the next step reads is still downloading
  ([Host loop](host-loop.md#host-loop)), the host pauses the game: `pausable`
  (`src/hud/hud.ts`) skips the sim update and `main.ts` skips the frame
  (no world render, so actors do not jitter between `PrevPose` and `Pose`, and no audio tick) and
  suspends the AudioContext (`speaker.pause`). With no update the game clock stops too. Each
  skipped update drains the controls' press edges, every device's, and so does waking the loop, which
  rests while a paused frame has nothing to do, so a key tapped on the map (F,
  Enter) does nothing on resume, while a key held through the pause is still held
  (a gamepad's button must be pressed again).
## Dev builds: the debug menu and its stores

- The debug menu exists in dev builds only: `main.ts` loads it inside its `import.meta.env.DEV`
  block, beside the Ritmo monitor, so production builds leave it out. P or the Debug button beside
  the Ritmo monitor's (over the minimap, which keeps the bottom left corner; under it in mobile
  mode, off the touch controls and the place's name) opens and closes it, and keys pressed inside
  it do not reach the game.
  `src/hud/debug.ts` is the shell (the panel, its keys and styles, focus on the first control at
  open); it holds four areas, each a `section` under an h3 heading, whose readouts refresh in an
  animation-frame loop that runs only while the menu is open and never moves a focused slider or
  date input:
  - Time (`debug-sky.ts`): the rates Stopped, Normal (a game minute a second), ×10 and ×60, a
    time-of-day slider, a date, and Sunrise and Sunset buttons from the sim's `sunTimes`, with the
    sun and moon read out.
  - Weather (`debug-sky.ts`): Auto and a button for each regime (`REGIME_SPECS`), "Settle now",
    readouts of the regime (and when the day's plan next changes it, `untilChange`), the air, the
    ground, the snow line, the wind and the sky where the player stands, and the weather seed in
    hex (`seedText`); then an Odds group, an h4 headed with Rome's date ("Odds (22 October)"), a line
    naming the map's latitude, and one row per `DayOdds` field from `oddsAt` through `oddsReadout`,
    snowfall at the player's ground height ([weather.md](../weather/look.md#the-hud-and-the-dev-menu)).
    Over the paused map a regime sent but not yet taken reads "(on resume)".
  - Handling (`debug-handling.ts`, [gameplay.md](../gameplay/handling.md#handling)): a button for each preset,
    Custom shown when the knobs match none, and a control for every knob. It reads the handling
    from the store, not from the game: the game applies a `SetHandling` event only on its next
    step, and not while the full map or the settings pause it, so reading the game could show and
    store a stale value. What it sets goes through the store, so the settings show it and a reload
    keeps it.
  - Trains (`debug-trains.ts`): "Call trains now" (`#debug-trains-call`, the trains store's
    `call`), then readouts of each line, named by its first and last stations ("Equi Terme –
    Gragnola"), or, where those are one, by its one station and the compass points its ends lie
    toward ("Aulla Lunigiana, north – south": `endsOf`), with when its next train is due (in real seconds) and the end it enters
    from, named the same way ("the Gragnola end", "the north end");
    each train by its entity id, with its model, line, km along it (on a run-out, how far short of
    its start or past its end), speed forward or backing up, the end it faces, who drives it (an
    AI driver and its state, the player, or no one), whether it
    is stolen and the station it calls at next or stands at; and each level crossing by its road,
    with its phase, its arms' share down, its road light and its bell. Nothing in it names a line,
    a station or a crossing of this map: they come from `MAP.railway`, `LINES` and `TrainView`.
- The sky store (`src/hud/sky.ts`, dev builds only) holds the clock and the weather for the debug
  menu and for `gta.sky` in the console, so each shows what the other set. It checks a request as
  the sim does (`setClock`, `isRegime`), sends `SetClock` or `SetWeather`, and shows what it sent
  only until the game has stepped (the game takes requests on its next step, and not while
  paused), then the game's own state, whoever set it: the host holds the clock behind the title
  card, so it reads Stopped there. `heading()` is the regime the weather moves toward: the one held,
  else (Auto) the game's, or, while a hand-back to Auto has not been taken yet, the day's plan's
  regime now (`regimeAt`); "Settle now" sends one request, `{ regime, settle: true }` with the
  regime held, or in Auto `{ regime: null, settle: true }`, which hands the weather back to the
  day's plan settled on its values. It stores nothing: the clock and the weather are saved sim
  state.
- The trains store (`src/hud/trains.ts`, dev builds only) holds the railway for the debug menu's
  Trains area and for `gta.trains` in the console: `now()` reads `TrainView`, and `call()` sends
  `SetTrains`. Until the game has stepped (the view reads saved state only, so it changes only on a
  step) `now()` shows the call taken, each line it reaches with its next train due now, by the rule
  `ApplyTrains` applies (`takesCall` in `src/sim/rail/dispatch.ts`); so over the paused map the
  menu shows the trains called. It stores nothing: the service is saved sim state.
## Mobile mode and touch controls

- Mobile mode: an inline script in `index.html`'s head marks the page `touch` when a touch screen is
  the main pointer (`(pointer: coarse)`), before the first paint, so the title card shows right.
  hud.css then shows the touch controls and a smaller HUD (the minimap top left, the pause button
  top right, the speedometer and the full map's credits between the left controls and the right
  ones) and hides the key prompt: the action button shows its verb, without the vehicle. The card
  trades its key list for three touch hints (four in a game with guns) and "Tap to play", and hides
  on the tap's click, not its press, so the click cannot land on the minimap under it. The keyboard
  and a gamepad keep working. In headless Chrome emulating an 844 × 390 phone at 3× on an M4 Pro,
  the view was 633 × 293 texels (270 texels tall) and ran at 60 fps with no frame over 30 ms while
  the stick was held. Since [ADR 0016](../adr/0016-a-picture-540-texels-tall.md) that phone draws
  1266 × 585 texels, four times as many, which no phone has been timed at; no real phone has been
  measured.
- Touch controls (`src/hud/touch.ts`, `#hud-touch`): Ritmo's `Touch` tracks the fingers on the
  canvas. On foot, a thumb on the left half brings the stick under it (full tilt at 56 px), and Run
  shows on the right. With a gun in hand (`data-gun`, which `draw` sets) another stick on the right
  half takes the place of Strike, Heavy and Guard, and aims, firing at its edge; the rounds and the
  gun's icon, left of ↺ and ↻, are buttons that reload and open the wheel of guns, the icon fainter while the gun is
  away. The aiming stick lets go while the game is paused. In a play area under 352 px tall Grab and
  Insult stand left of those two buttons, which they would cover. In a car the stick goes, and
  buttons take its place: ◀ and ▶ on the left steer, Gas and Brake take the bottom right, and Hand
  brake, the action button and Horn a row above them. In a train, which has no steering, ◀ and ▶
  hide (`draw` sets `data-vehicle` to the view's vehicle `kind`, and hud.css hides `.steer` under
  `train`), and Low horn shows where ◀ was (`.train-only`); the rest stay. The action button shows
  only when it would act; ↺ and ↻ only out of a car (driving, the view follows it). Grab and Insult
  move left on short play areas to clear the turn and pause buttons, including when the page is
  rotated. The zones are read from the drawn buttons on every snapshot and every new touch, so they
  follow hud.css, the mode and the vehicle: a control they hide is `null`, and `Touch` lets go of it
  under a thumb that stays down, so its button releases once and the stick reads 0. They are one of
  the devices merged into the player's input ([Input](host-loop.md#input)).
- Landscape only: a phone held upright lays the page out sideways (`width: 100dvh`, the height
  Safari's toolbars leave) and turns it a quarter clockwise, to be held sideways (hud.css). The
  renderer and the full map size to the page's box, not the window, and each touch is turned back
  through the inverse of the page's transform about its origin (`unturn`) before `Touch` reads it.
  The settings dialog opens in the top layer, which the page's turn does not reach, so it turns
  on its own.
  On the first tap's click, `holdLandscape` asks for the full screen and then locks the screen to
  landscape, which Android grants; iPhones grant neither to a page, so the page turns itself there.
  It waits for the click because the full screen uses up the tap's user activation, which the
  speaker needs first, on the `touchend`, to start the sound.
