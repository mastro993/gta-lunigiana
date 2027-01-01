# Wet ground, snow and grip

## The ground: wetness, snow and meltwater

The `Weather` resource keeps two ground values for the whole map, `wet` and `snowLine`, and
`groundAt` (`src/sim/sky/local.ts`) turns them into what a wheel or a foot meets at a point: how wet
and how snow-covered the ground is there, each 0 to 1.

### Wetting

Rain reaching the ground wets it with a time constant of 10 game minutes from 2 mm/h, proportionally
slower in less (`WETTING`, `PRECIP_FULL`): settled rain on dry ground gives 0.63 after 10 game
minutes and 0.95 after 30. One value serves the whole map, because a regime's rain falls on all of
it.

### Drying

The time constant runs from 6 game hours (cold, grey, calm) down to 2 (warm, sunny, windy): 6 h ÷ (1
+ 0.08 × the °C on the map's floor + the sun's share + 0.15 × the wind in m/s), the sun's share
being (1 − cloud) × the sun's elevation over 30°, at most 1. After rain on the shipped map, with the
day's air mass at the normal, a clear October noon leaves 0.61, 0.37 and 0.22 after one, two and
three game hours (the fastest, 2 h); a clear January night from 22:00 0.79, 0.63 and 0.51 (about 4.3
h; 0.79, 0.64 and 0.52 on the 213.6 m floor before Fosdinovo's part, whose air ran 0.2 °C colder).
Nothing dries while 0.05 mm/h or more falls (`DRIZZLE`), less while it drizzles.

### Drizzle

Where wetting and drying balance the ground settles: overcast's 0.03 mm/h damps dry roads to 0.08
after a game hour and 0.27–0.30 after six, toward a balance of 0.36 (22 October, 08:00) to 0.41 (15
January, noon).

### The snow line

**The snow line** is the lowest level ground with snow cover (`NO_SNOW`, 6000 m, when none
lies); north faces hold snow below it and south faces only above it (the next item). While more
than drizzle falls and the freezing level lies under the line, snow settles from the line where
one lies (over the map's top it can still whiten north faces), else from the map's top (its tiles'
highest node, `MAP.tiles`: 2018.3 m on the shipped map), down toward the freezing level at 150 m
per game hour for each mm/h, × `orographic` at the line (`SNOWING`). Otherwise it rises by a
degree-day melt of 1 m per game hour for each °C above 0 at the line, twice that under rain
(`MELTING`), and once over the map's top by the day's reach (`snowReach`: the steepest face that
holds snow, under the day's aspect, at the edge's highest reach; 221 m in mid-March, 762 m in
mid-December) no snow is left. It never falls below the map's lowest ground less 50
m (−66 m on the shipped map, whose lowest node is −16.0 m, the sea's floor off Lerici in the
coast's tiles, −11.0 m in the Gulf of La Spezia in tile −12_−5 before them), so all the map can lie
white. The rates are design values fitted to
Capozzi et al.'s snow-cover days ([Snow](calibration.md#snow)).

### Aspect and slope

The line stands lower by the season's snow aspect (`snowAspect`, `climate.ts`) for each unit of
the ground's normal that points north, higher on a south face: 901 m a unit in mid-December, 197 m
in mid-March, so a 30° north face (its normal 0.5 north) holds snow 450 m under level ground's line
in December and 99 m under it in March, a 30° south face as far over it. North faces see less sun,
the less the lower it stands, and the snow lasts there: MODIS over Lunigiana measures it month by
month ([The season's snow line](#the-seasons-snow-line)).
Faces steeper than about 50° (the normal's up part under 0.64, `ROCK_NORMAL_Y`, which the terrain
paints as bare rock) hold none, and it thins out from about 37° (0.8, `SNOW_SETTLES`). Which way the
ground faces is the terrain mesh's own triangle (`facingAt`, `src/sim/map/ground.ts`, the cell split
as the renderer draws it); a road, a bridge deck, a platform or a tunnel's floor counts as level.
The wheels (`VehiclePhysics`, the traffic's caution and the tyres' trails and sound, through
`underfoot`, `src/sim/sky/underfoot.ts`: `groundAt` with `facingAt` and the day's aspect bound,
reading the map's tiles at the point, so only where they are in memory) and the footsteps' crunch
and prints (`snowyUnderfoot`) read it, both out of [shelter](#shelter); the rail, the HUD's readout and the
sounds' ambience take level ground. A face too steep for the snow takes the weather's wet where it
shows bare.

### The ragged edge

Snow covers ground above the line's edge, fading in over ±10 m of height (`FEATHER`). The edge
wanders by two octaves of value noise, ±45 m over 80 m cells plus ±15 m over 20 m cells (`EDGE`),
locked to the world and the same every game. Its lattice hash uses only 32-bit integer arithmetic,
so the renderer's shader draws the same edge (within 2 mm on the GPU) and the white line on screen
is where the grip drops, north faces and steep ones included.

### Meltwater

Below the edge, a band 100 m deep (`MELT_BAND`) runs wet with meltwater where the air at that height
is above 0 °C, fully from 1 °C (`MELT_FULL`), wetter toward the snow. Snowmelt wets only that band,
never the map's `wet` (the lead's call): sunny valley roads 1000 m under the snow stay dry. On a
clear 15 January on the shipped map, a new game's (seed 1) settled clear, from the season's 880 m
snow line, the map's `wet` stays 0 all day; by 11:00 (the line at 3.8 °C) the band wets the mountain
roads within 100 m under the line, while the line climbs through the afternoon. In a frost the band
stays dry.

### Shelter

Where something stands over the ground no rain or snow reaches it: `underfoot` gives dry, bare
ground (`sheltered`, `src/sim/sky/underfoot.ts`) on a road tunnel's floor from mouth to mouth
(`boreAt`), on a building passage's road under its house from end to end, and under a bridge's
deck, its slab as drawn (the carriageway and 0.4 m either side, `DECK_SLAB`), more than 2 m
(`ONE_LEVEL`) over the ground. The house's wall stands square across a passage's end that opens
onto the street, so the street past it gets the weather however wide the road; where another
passage carries on from an end, the corner between them stays covered. The hill over a bore and
the deck a wheel stands on get the weather. So the grip, the traffic's caution, the tyres' trails
and sound and the footsteps' crunch and prints find dry ground in the SR445's tunnel by Groppoli, in Via
Casola's passage and under the SR445's viaduct by Gragnola, whose deck stands 6 m over the road
below, as a train finds dry rail in its tunnels
([Train physics](../gameplay/trains.md#train-physics)). Only wet or snowy ground looks for a
shelter over it: a look costs about 160 ns in Node against 11 ns for the open ground's (24,112
wheel points round Monzone station and Gragnola on a wet day, 2026-12-31).

### Where it falls short

One wetness and one snow line serve the whole map, and a shelter keeps off all of them or none: the
rain and the snow fall straight down, so none blows in at a tunnel's mouth or under a deck's edge,
and a deck keeps the ground under it dry however high it stands, a viaduct over a valley as an
underpass does. A rail bridge shelters no road under it. The renderer still draws a bore's road, a
building passage's and the ground under a deck wet and white
([Rendering: road tunnels](../architecture/render-tunnels.md#limits)). A road takes the level line
where the slope it cuts across holds snow lower or higher.

### The rivers

**The rivers** take the same precipitation: it fills their catchments and they rise and fall
with it ([water.md](../water/flow.md#the-rivers-flow-1)).

`conditionsAt(t, weather, x, y, z)` gathers it all for one point: the air's temperature, the rain
and the snow falling (mm/h of water, the precipitation at sea level × `orographic(z)` split by
`snowShare`), the ground's wetness and snow cover, and the fog.

## The season's snow line

The snow a new game starts with, and the line Settle brings back, is what the season leaves on level
ground on that date (`seasonSnowLine`, `climate.ts`), measured over Lunigiana from space, with the
aspect fit `groundAt` and the renderer apply.

- **The measure.** NASA's MODIS snow cover (the normalised difference snow index of MOD10A1 and
  MYD10A1, Terra and Aqua) through NASA's GIBS imagery: every second day from 1 November to 31 May
  of the 23 seasons 2002/03–2024/25, 4,763 images of 156 × 116 pixels over 9.62–10.32 E and
  43.98–44.50 N, crossed with a 100 m elevation model averaged over 500 m. A pixel is snowy at an
  index of 10 or more, and a half-month counts where snow was seen at least once in it. The line is
  the height where half the seasons saw snow, straight between the 100 m bands of land (5 pixels
  or more each) from the lowest that reaches half.
- **Which seasons.** Each counts both satellites: with Terra's looks alone, half as many, snow is
  seen less often, and the ten seasons' December line stands 406 m higher (1274 m against 868), so
  2000/01 and 2001/02, before Aqua, are left out. A season's half-month counts where it has 10
  images or more: GIBS serves no readable image for most of December 2022 to March 2023, so that
  winter's December to March is left out, as is early April 2022 (7 images).
- **Level ground and the aspect.** In each half-month the line is found in nine classes of the
  slopes' north part (the unit normal's horizontal north component; ninths of the land's pixels,
  −0.32 to +0.29 at the classes' means) and fitted straight: its value at 0 is level ground's line,
  its slope the aspect. Where fewer than seven classes reach half, level ground's line is every
  slope's at once.
- **The table.** `SNOW_SEASON` holds level ground's line at mid-month, the mean of the month's two
  halves, and the line runs straight between the months' middles:

  | Month | First half, m | Second half, m | `SNOW_SEASON`, m |
  |---|---|---|---|
  | November | 1542 | 1214 | 1378 |
  | December | 743 | 841 | 792 |
  | January | 951 | 757 | 854 |
  | February | 980 | 1239 | 1109 |
  | March | 1116 | 1357 | 1237 |
  | April | 1560 | 1719 (every slope at once) | 1640 |

  In late April only the four classes facing north reach half, and every slope's line just does
  (49 % in the band from 1600 m, 50 % from 1700 m). In May no band reaches half (the 1700 m band
  20 % and 21 %), and no image covers October: May's 2600 m and October's 2400 m are design values
  that carry the line off the map's tops (October's meets early November's 1542 m early on the
  11th; it stands 93 m over it on the 8th, the half's middle), and June to September lay none
  (`NO_SNOW`). On the shipped map the season's snow can lie on some face from 16 October to 8 May
  (on lucido alone, under its 1799 m top, from 21 October to 30 April).
- **Against the ten seasons before.** The ten seasons 2015/16–2024/25 alone, with every half-month
  counted, give the earlier table back within 9 m a month (1365, 868, 931, 1339 and 1409 m from
  November to March, against 1357, 859, 926, 1333 and 1407) and early April's 1767 m (1762). The 23
  seasons lie 67–230 m lower from December to April, as the earlier record's note of a poor decade
  expected, and 21 m higher in November.
- **The aspect.** Each half-month's fit gives its slope too, m lower for each unit of north;
  `SNOW_ASPECT` holds the mean of the month's two halves, and `snowAspect` runs straight between the
  months' middles:

  | Month | First half | Second half | `SNOW_ASPECT` |
  |---|---|---|---|
  | November | −240 | −764 | 502 |
  | December | −890 | −912 | 901 |
  | January | −903 | −695 | 799 |
  | February | −456 | −258 | 357 |
  | March | −215 | −178 | 197 |
  | April | −321 | too few classes | 321 |

  It is deepest in December and January, when the low sun leaves north faces in shade all day. In
  late April only the four north classes still hold snow, too few to fit, so April takes its first
  half's; the months that lay no snow hold the nearest month's (May to July April's, August to
  October November's). One slope with an intercept per half-month, over November to March, gives
  −551 over the 23 seasons and gave −436 over the ten (the 440 the game held all year before),
  missing the months' own by 190–350 m a unit in five of the six months with snow. The ten seasons
  2015/16–2024/25 give issue #16's table (the lowest 100 m band on the line by region and aspect
  class) to the band.
- **The pistes** (issue #26). `groundAt` reads the height, the aspect and the slope and no land
  cover, so the Zum Zeri pistes ([Pistes and lifts](../map/features-ski.md#pistes-and-lifts): grass cleared of its
  woods, inside the window the snow was measured over) whiten with the line as the ground round
  them does, and the renderer draws them white by the same shader: a new game in mid-January finds
  them white, one in mid-July or on the default start (22 October) bare (`zum-zeri.map-test.ts`,
  [tests](tuning-tests-limits.md)).
- **Elsewhere in Italy.** This is the climate model's one table fitted to a place. A map at another
  latitude gets the line moved by as much as its 0 °C line (where the day's mean normal is 0 °C)
  stands above the one at 44.24 N, the window's middle: on the shipped map 28 m higher in
  mid-January, in Sicily (38 N) about 1.3 km higher.

## Grip

Wet ground and snow cover take grip from the tyres, in the saved simulation, and the handling's
`weatherGrip` knob scales how much. The tables are in [gameplay.md](../gameplay/driving.md#the-body).

- **Per wheel.** `VehiclePhysics` asks `groundAt` for the wet and the snow at each wheel's contact,
  with the air worked out once a step (`airAt`) for the meltwater. Each surface's grip goes from dry
  toward its wet grip by the wetness, then toward packed snow (peak 0.3) by the snow cover, the
  difference from dry × `weatherGrip` (`weathered`, `src/sim/tyres.ts`).
- **What it costs.** At 1 (Simulation) a wet road keeps 0.72 of its dry peak and packed snow 0.27: a
  Panda braking from 50 km/h stops in 10.8 m dry, 14.2 m wet and 33.2 m on snow. Balanced takes 0.6
  of the loss, Arcade 0.3, and 0 drives as on a dry day.
- **Steering.** The lock at speed shrinks with the grip the wheels have left, so a held key on snow
  does not ask the tyres for more than they hold; braking, the handbrake or more speed in a bend
  still slide the car. The user approved this.
- **Traffic** drives slower by the square root of the grip left and looks and keeps further ahead
  ([gameplay.md](../gameplay/traffic.md)). People on foot are not slowed.
- **`Skid`** carries `snow`, the snow cover at that wheel, so the renderer lays slush ruts and white
  spray on snow.
