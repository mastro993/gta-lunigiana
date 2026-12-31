# Weather tuning, tests and known limits

## Tuning

Where each part of the weather is set:

| Where | What |
|---|---|
| `src/sim/sky/place.ts` | `REFERENCE_PLACE`, the place without a map; how the floor and the slope are worked out (`placeFrom`) |
| `src/sim/sky/climate.ts` | the temperature normals (`SEA_LEVEL`, `LAPSE`, `RANGE`, `RANGE_MIN`), the sky tables shared with the odds (`RAIN_DAYS`, `CLEAR_SHARE`, `CLEAR_OF_CLEARISH`, `OVERCAST_DRY`), the air mass (`AIR_MASS`, `WET_OFFSET`), the cooling under rain (`COOLING`), the day's cycle (`WARMEST`, `NIGHT_DECAY`, `rangeShare`, `usualShare`), `snowShare`, `NO_SNOW`, `orographic`, the season's snow line (`SNOW_SEASON`, `SNOW_SEASON_LAT`) |
| `src/sim/sky/odds.ts` | `HEAVY_SHARE`, `RAINSTORM_SHARE`, `THUNDER_YEAR`, `THUNDER_SHAPE`, `FOG_DAYS`, `STRONG_WIND`, `WINDY_DAY`, `WET_PERSISTENCE`, `COLD_OUTBREAK`, `RAIN_SWING` |
| `src/sim/sky/plan.ts` | the day plan: `CALM_START`, `LEAD`, `CONVECTIVE`, `AMOUNT`, `HOURS`, `HEAVIEST`, `RUNS_ON`, `WINDY_HOURS`, `FOG_FORMS`, `STRATUS` |
| `src/sim/sky/regimes.ts` | `REGIME_SPECS`: each regime's targets; `RAINS_FROM` |
| `src/sim/sky/weather.ts` | `EASE`, `TOWARD`, `BREEZE_TURNS`; wetting and drying (`WETTING`, `PRECIP_FULL`, `DRYING`, `DRIZZLE`); the snow line (`SNOWING`, `MELTING`); the storm (`UPWIND`, `DRIFT`, `FLASHES`, `BOLTS`, `SCATTER`, `OVERHEAD`, `IN_VIEW`, `STRIP`, `REDRAWS`) |
| `src/sim/sky/local.ts` | the snow edge (`EDGE`, `FEATHER`), its aspect and slope (`SNOW_ASPECT`, `ROCK_NORMAL_Y`, `SNOW_SETTLES`, `SNOW_REACH`), the meltwater band (`MELT_BAND`, `MELT_FULL`), the fog (`FOG_TOP`, `BASE`, `CLOUD_FOG`), the wind's growth with height above the sea (`WIND_UP`) |
| `src/sim/sky/readout.ts` | the readout's thresholds |
| `src/sim/tyres.ts`, `src/sim/handling.ts` | wet and snow grip (`WET`, `SNOW`), the `weatherGrip` knob and its presets |
| `src/render/sky/` | the look: `light.ts` (dimming, lamps, night), `post.ts` (fog, grades), `surface.ts` (snow, `CANOPY_SNOW`, wet, clouds, the wind in the crowns: `SWAY`, `LEAN`, `GUSTS`, `GUST_FRONT`, `BENDS`), `precipitation.ts`, `lightning.ts`, `lamps.ts`, `night-lights.ts` |
| `src/sim/sky/leaves.ts`, `src/render/sky/season.ts`, `src/render/trees.ts`, `src/render/tree-models.ts`, `src/render/palette.ts` | the woods' leaves: `LEAF_OUT`, `LAG`, `FALL`, `COLOURING`, `FLOWERING`, `DRAW`, `ASPECT`; `FRESH`, `TURNING`, `BLOSSOM`; `MARCESCENT`, `CHESTNUT`; each model's bare tree; `bareCrown`, `oakDead`, `litter`, the autumn colours, `blossom` |
| `src/sim/water/flow.ts`, `src/render/tree-species.ts`, `src/render/sky/season.ts`, `src/render/palette.ts` | the drought and the snow's weight: `DROUGHT` and its window (`DRY_WINDOW`); `LOW`, `SOUTH`, `SHELTERED`; `HEAVY`; `drought` |
| `src/render/ambient-life/` | the ambient life: the falling leaves (`leaves.ts`: how many a tree gives off, `RATE`; the gusts' share, `GUST`; how a leaf falls and lies, `FALL`; its size, `SIZE`; how its landing is found, `MARCH`) and the fireflies (`fireflies.ts`: their season, `SEASON`; their hours, `HOURS`; their weather, `NIGHT`; their flash, `FLASH`; their flight, `FLIGHT`; their light, `LIGHT`) |
| `src/render/tree-shape.ts`, `src/render/trees.ts`, `src/render/tree-models.ts` | the site shapes: `STEEP`, `HIGH`, `CREST`, `FLATTEN`, `DOWNWIND`, `EDGE`; the most a tree leans (`LEAN` in `trees.ts`); how far a model's trunk runs under its crown (`DEPTH`) |
| `src/audio/director/sky.ts` | how the time of day and the weather move the sounds |

## Tests

The simulation's quick weather tests, 56 of them, run in about 1.5 s; its 6 long ones
(`pnpm test:long`: the 30-year calibration, the 300 years of plans and the seed after a storm) in about
5.3 s, most of it the calibration:

```sh
node --test src/sim/sky/__tests__/*.test.ts src/sim/__tests__/sky.test.ts
node --test src/sim/sky/__tests__/*.long-test.ts src/sim/__tests__/sky.long-test.ts
```

- `calendar.test.ts` and `astro.test.ts`: the calendar, Rome's summer time, and the sun and moon
  against JPL Horizons and USNO at the reference site.
- `climate.test.ts`: the normals give the national tables back, the day's cycle (coldest at
  sunrise, warmest at 14:30, a clear calm day wider than an overcast one, no jump at night), the
  phase rule, the freezing level, `orographic`, the cooling under rain, and the season's snow line
  (MODIS's at mid-month, moved with the 0 °C line elsewhere, none in summer).
- `odds.test.ts`: the table at 42 N, thunder at 40 a year under the rain days with the north's
  summer peak and the south's autumn one, snowfall growing with height and northward and never at
  sea level in summer, and Rome's calendar month.
- `plan.test.ts`: the calm start, the same seed giving the same days, a wet and a dry day's shape,
  rain at any hour and through midnight, clock jumps, the first day and the summer-time days;
  `plan.long-test.ts`: 300 years at three latitudes against the table.
- `calibration.long-test.ts` (`pnpm test:long`): the weather as it falls against the table, the
  daily range, and snow
  ([Calibration](calibration.md#calibration)).
- `weather.test.ts`: the regimes' words and targets, the requests (Settle laying the season's snow
  line), easing, the stopped clock's new day, wetting and drying, drizzle, the snow line and
  meltwater, snow lower on north faces and none on steep ones (which take the rain), the season's
  snow lasting within `SNOW_REACH` over the top, fog, the cloud bases, wind, the storm cell and
  lightning, and the readout; `underfoot.test.ts`: a wheel on a north face near
  Monzone takes the snow it holds where level ground lies bare, and the SR445's tunnel by Groppoli
  (every 2 m of its first 120 m from its east mouth), three building passages (Via Casola's, the
  A15 junction's 14 m wide one at Aulla and a path that curls round a courtyard off Largo Alfiero
  Spinelli, every metre of each), the outside of the corner where one passage turns into another
  in Pontremoli and the road under the SR445's viaduct by Gragnola lie dry and bare in rain and in
  snow, while the road 3 m out of the tunnel's mouth, the street 0.5 m and 2 m past each
  passage's ends, the hill over the tunnel, the road 12 m along from under the deck and the deck
  itself are wet and white.
- `mapfree.test.ts`: the modules the schema and the HUD import decode no map, and the place once
  the map is decoded; `bake.map-test.ts` (`pnpm test:map`): the place fitted again over every node
  of the map's listed tiles; `place.test.ts`: the fit over the listed nodes alone, a notch holding 0
  moving neither the floor nor the slope.
- `season-snow.map-test.ts` (`pnpm test:map`): a new game started in the snow season whitens Monte
  Alto's north face (15 January and 1 March, over 80% of the 4 m nodes within 500 m north of its
  summit) and a summer one (15 July) leaves it bare: issue #23's acceptance, which the user chose to
  check over the season rather than on `DEFAULT_START`'s 22 October, when the line stands at 2222 m
  and Monte Alto is bare.
- `zum-zeri.map-test.ts` (`pnpm test:map`): issue #26's snow criterion, as Comano's: a new game
  started on 15 January 2027 whitens over 98 % of the Zum Zeri pistes' cells, 15 July none, and
  `DEFAULT_START`, 22 October, none either, which Comano's check did not assert.
- `src/sim/__tests__/sky.test.ts`: the clock and the weather in a runtime, requests applied before
  the first update, a forced storm's lightning, the weather seed kept and replayed, the seed alone
  planning the days (`sky.long-test.ts`), `WeatherRng` kept apart from `Rng`, and a longer braking
  distance in the rain.
- Elsewhere: `handling.test.ts` (wet and snow braking, the lock following grip), `walls.test.ts`
  (traffic on a wet road), `index.long-test.ts` (`pnpm test:long`: determinism and saves at rate 600
  with a forced storm),
  the render's `src/render/sky/__tests__/*.test.ts` (the sun and moon over the loaded map's place,
  the shader's snow against `groundAt` on faces of every slope and aspect, the melt band's line
  against `celsiusAt`, the buffers at 30 mm/h, the crowns' bend in the wind against a mirror of its
  GLSL: by each vertex's height in whole texels, by kind and leaves, the storm's cap, the gust front
  running downwind and swinging round the player as the wind turns),
  `src/sim/map/__tests__/ground-model.test.ts` and
  `src/render/__tests__/terrain.test.ts` (`facingAt` the terrain mesh's own faces, level on roads;
  the litter out of leaf at each cell's phase height), `src/sim/sky/__tests__/leaves.test.ts` (each
  front's days by height against MeteoSwiss's fits, the draw, the share of a wood in leaf, the
  turn of the year and the leap year), `src/render/sky/__tests__/season.test.ts` (the tree and floor
  shaders' season against a mirror of their GLSL: in leaf as the sight lines have it every day at
  every height, the fresh green, the autumn colours face by face, the blossom, the oak's dead
  leaves, the tint, the floor, the drought by exposure and the evergreens' bow under heavy snow;
  `surface.test.ts` a crown's snow on a south face and a north one as the ground's),
  `tree-species.test.ts` (each tree's phase height and face from its 20 m square; the site shapes'
  slope lean, flattening and edge lean), `tree-shape.test.ts` (each wood's tree's edge against a
  pair-by-pair count, from any box round it, and by the west edge with its mirrors), the water's
  `flow.test.ts` (the drought's threshold on the 30 summers' soil lows, its hold through a shower,
  its eased edges and the 30 years' browning), `trees.test.ts` (each
  tree's phase, face and exposure, its shadow dropping its leaves and bowing with it, the crowns a
  sight line meets by the season, a flattened crown lower and wider with its height kept, the leans
  held within 4°, `inCrown` holding the shaped crowns and their mirrors), `chunk-tiles.test.ts` (a
  chunk reading the tiles of the trees round its trees), the sky host's `host.test.ts` (the woods'
  dryness from DrawSky to the trees on its draw), `sightline.test.ts` (the cut through a
  chestnut in July and in January from the sky host's day), `world.test.ts` (the clock moved across
  the seasons, no chunk built again), the audio's
  `director/__tests__/weather.test.ts` (the wind's height law above the sea, whatever the map's
  floor, the usual wind against the weather's own; a bare wood's wind and rain only in its
  evergreens), and the HUD's `clock.test.ts`, `sky.test.ts`
  (Auto heads for and settles on the day's plan), `debug-sky.test.ts` (the odds and seed text, the
  odds readout equal to `oddsAt`, the regime's countdown) and `title.test.ts`.

`pnpm check` runs them all.

## Known limits

What the model leaves out, or matches only roughly:

### The climate and the day's plan

- **Same latitude, same climate.** The place enters only through its latitude and heights, so two
  maps at one latitude share a climate apart from height: Lunigiana (44.16 N) and Cesena (44.14 N,
  PR #37) get the same odds. The Po plain and the Adriatic's colder winters, their roughly halved
  rain, much more fog and the Bora are lost: SCIA's January mean is 3.3 °C at Bologna Borgo
  Panigale (49 m) and 4.0 °C at Cervia (10 m), against the model's 5.3 and 5.8. Tyrrhenian valleys
  run warmer in winter (Pontremoli depuratore, 290 m: 5.5 °C against 4.5), inland Apennine basins
  1–2 °C colder and the Ligurian Riviera up to 5 °C warmer than the national fit.
- **Fog is set by the place more than the latitude.** The Po plain has 46–91 fog days a year
  (Milano Linate 91), breezy coasts 0.4–12 (Palermo 0.4), inland basins and plateaus 30–72 (Gioia
  del Colle 72). The table interpolates lowland airports by latitude, so a northern coast gets the
  plain's fog and a southern basin too little. The counts are 1971–2000, and fog has fallen since.
- **Strong wind** is one national lowland row: exposed coasts, capes and the Bora's gulf blow more
  often than the game's 13 days a year.
- **Snow.** Mountain snowfall is about 0.65 of Capozzi et al.'s at 42 N and snow cover 0.65–0.82;
  wet days do not rise with height, as one plan serves the whole map. The Po plain's lowland
  snowfall (5.8 a year at sea level, 8.0 at 250 m) is above the design's 2–5 and awaits the user's
  call; a lever that meets both is a lapse rate steepening toward the moist-adiabatic 6 K/km while
  it rains, which would break the one-rate-a-month fit.
- **The day runs a little cold**: nothing makes up the cooling under rain, so the air on the low
  ground averages 0.2 °C under the normal.
- **One event a day.** A wet day's rain falls in one window inside its day (steady rain may run on
  through midnight; thunderstorms never do), and a frontal day stays overcast and drizzly after its
  rain until the next day's plan.
- **The tables step by calendar month**: the odds change on the 1st, while the temperature is
  interpolated between mid-months.
- **Thunder days** are a design value (40 a year): no licensed source counts them. Where they would
  outnumber the rain days they are capped, so a year gets 38–39. The Aeronautica Militare's
  cumulonimbus shares depend on the observer, so only band means are used.
- **Monthly rain amounts** are not SCIA's: a day's total comes from its class (national design
  values the same at every latitude and month), so a month's total follows its rain days and
  classes.
### The snow and the ground

- **One wetness and one snow line** for the whole map, kept off all at once by a road tunnel's
  hill, a building passage's house or a bridge's deck: none blows in at a mouth or under a deck's
  edge, a deck shelters the ground under it at any height, a rail bridge shelters none, and the
  renderer still draws the sheltered roads wet and white ([Shelter](ground.md#shelter)).
- **The season's snow line** counts snow seen at least once in a half-month, so it sits lower than
  the snow lying on a given day, and 2015–2025 was a poor decade (a long-term mean puts the lines
  100–200 m lower). It is the one place-fitted table, moved to other latitudes by the 0 °C line
  alone; late April's line, May's and October's are extrapolated.
- **One aspect all winter**: MODIS measures −850 m a unit of north in December and January and
  about 0 in March, the game −440 all year, and a fresh snowfall lies 440 m lower on north faces at
  once. A road takes the level line across a slope that holds snow lower or higher.
### The woods

- **The woods' leaves**: the broadleaf greens on the chestnut's date though its hop-hornbeam greens
  with the beech, the beech may green up to 6 days late at its own heights (the model's spring there
  runs about 1 °C warmer than the Swiss stations'), and every year is the normals' (years vary by
  about 7 days in spring and 9 in autumn). Each tree's leaves come and go on one day, the whole crown
  at once; the colouring and the blossom go face by face. The fresh, autumn, blossom, bare and dead
  crowns' colours are design values. The colouring hangs 23 days off the leaf fall, so it comes
  about 7 days after the beech's fit at every height (inside its stations' 9.1-day spread) and with
  the chestnut's on average. The wood floor's litter follows the wood's middle tree (no draw), a cell
  at a time, at its own cell's facing: on a broken slope most cells within a day and a half of the trees
  over it. The sound reads the broadleaf's day at the ears' height, not each kind's (a beech wood's
  rustle goes and comes with the chestnut's), and counts as evergreen only the conifers of the
  conifer and mixed woods: a broadleaf wood's few conifers and pines (3–10%) and its oaks' dead
  leaves fall quiet with it.
- **Snow on the crowns** takes the face of the tree's 20 m square, the ground under it the face of
  its own triangle, so on a broken slope a crown's edge can stand a few metres off its floor's; an
  olive takes the level line. The bow reads the line at the tree's base without the edge's ragged
  wander (±60 m), so by the edge a crown can hold a little snow unbowed or bow a little (at most a
  fiftieth of its height) with little on it. The sight lines' crowns (`inCrown`) stand unbowed, the
  drawn tips at most a tenth of the crown's height lower.
- **The wind in the crowns** is the focus's, one wind for every tree on screen, and its gust front
  crosses the woods at 10.8 m/s whatever the wind's speed. The shadows and the sight lines
  (`inCrown`) keep each crown's rest pose: in a storm a broadleaf's drawn top swings up to 1.2 m
  off them at a gust's peak, an evergreen's 0.6 m, and a bare tree's branches, which hide nothing,
  1.8 m.
- **The site shapes**: a crown flattens and widens with its tree's height kept, on the flat canopy
  too, where the heights are not the real ones and a crest's or the treeline's tree could stand
  lower. The crest is read over the 4 × 4 corners round the tree's 20 m square, held inside its
  tile, so by a tile's rim it is read up to 20 m inward. The edge looks 14 m round, not the
  spec's 8 m: the lattice's jitter left a gap round half the trees well inside the woods at 8 m
  (0.1% at 14 m), so a clearing or a road through the woods narrower than that makes no edge, and a
  short row or a lone pair leans out as an edge does. The downwind lean is the tramontana's
  whatever today's wind, and an olive takes no site shape.
- **The drought** reads one soil store for the whole map, the catchments' at their mean height
  (667 m), so a wet valley floor and a dry ridge brown alike over their exposure; its threshold is
  the 30-year run's, so a year's drought comes from its own weather. The colour, the exposure and
  the window's edges are design values. The season's low is not replayed over a jump of the clock
  (the rivers stay where they are, [water.md](../water/flow.md#the-rivers-flow-1)): a jump back, or into
  another year, starts it again from the soil as it stands, so a jump into the middle of a drought
  shows the soil's level then, not the dry weeks the jump skipped; a jump forward within the year
  keeps the low it had. The low runs from May to the end of November, wider than the
  June–September one the threshold is set on, so one summer in thirty shows a hair of browning
  (under 0.01) beside the two that dip under it. An evergreen's browning, which no autumn colour
  covers, fades out over the three weeks from 10 November.
### The storm cell and the readout

- **Storms on smaller maps.** The storm cell is placed by the player, so a smaller map drops more bolts
  off its edges; the bolt rates above are the shipped map's.
- **Lightning needs a player**; without one the cell does not move and nothing flashes.
- **The readout's temperature** is at the ground under the player: on a bridge that is the ground
  below, a few metres off.
- **The readout's words are English**, beside the HUD's Italian score labels.
