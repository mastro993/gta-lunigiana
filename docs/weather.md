# Weather and the time of day

The game keeps a clock and a weather in its saved state, and pure functions turn them into the sun,
the moon, the air's temperature, the rain and snow falling, the wet and the snow on the ground, the
fog and the wind at any point of the map. The physics, the traffic, the renderer, the audio and the
HUD all read the weather through those same functions, so a road grips, looks and sounds as wet as
it is. The weather is Italy's, from national statistics: it works unchanged on any Italian map,
which enters only through its latitude and its heights ([The map's place](#the-maps-place)); only
the snow a season leaves is measured over Lunigiana, and moved to other latitudes. The woods wear
the season's leaves ([The woods' leaves](#the-woods-leaves)). The code is in `src/sim/sky/` and
`src/sim/systems/sky.ts`; the systems' order and the saved resources are in
[architecture.md](architecture.md#schedules-and-system-order). Heights are metres above sea level,
the map frame is x east and y north, and times of day are Rome's.

## The game clock

`GameClock` holds the game time and how fast it runs: `seconds`, whole Unix UTC seconds, and `rate`,
the game seconds each 60 Hz step adds.

- **A game minute a real second.** At rate 1 each step adds a game second, so a real second is a
  game minute and a game day lasts 24 real minutes: long enough to drive a while in one light, short
  enough to see a dusk and a dawn in one session (the user's choice). `AdvanceClock` adds the rate
  each step; at rate 0 the clock stands still and is not written.
- **The pause stops it.** The full map (M) and the settings (Esc) stop the `update` schedule, and
  the clock with it.
- **A new game starts today at 08:00.** `main.ts` gives `makeRuntime` the browser's local date at
  08:00 in Rome as `start`: the simulation never reads a date itself, or a replay would not replay.
  Without a `start` the runtime begins at `DEFAULT_START`, 2026-10-22 08:00 CEST (1792648800), so
  tests replay the same day. Behind the title card the clock is held at rate 0 (`holdClock`,
  `src/hud/title.ts`) and set going at rate 1 when the card goes, so play starts at 08:00 however
  long the card stayed up; traffic, people and animals move on behind it.
- **Requests.** `SetClock { seconds?, rate? }` sets the time, the rate or both (`setClock`,
  `src/sim/sky/clock.ts`): the seconds are rounded and kept from 2000-01-01 to 2100-01-01 UTC
  (`SECONDS_RANGE`, inside the calendar's summer-time rule), the rate is a whole number from 0 to
  3600 (`MAX_RATE`, a game hour a step), and a request with neither as a finite number is dropped.
  The host sends one to hold the clock behind the card, the dev menu to set the time
  ([The HUD and the dev menu](#the-hud-and-the-dev-menu)).
- **Two kinds of time.** The sun, the moon, the temperature, the day's plan, the wetness and the
  snow line follow the game time. What moves on screen or in the ears (rain falling, clouds
  drifting, lightning, trees swaying) runs on sim seconds, `(Time.step + alpha) · STEP.dt`: game
  time runs 60 times faster and would fling them, and sim seconds stand still in the pause like the
  rest of the game.

## The calendar and Rome time

`src/sim/sky/calendar.ts` turns the clock into dates and Rome's wall clock with exact integer
arithmetic, so every host and every replay reads the same date: the simulation's lint bans `Date`,
and `Intl`'s time-zone data comes from the host.

- **Dates**: Howard Hinnant's `days_from_civil` and `civil_from_days` (`daysFromCivil`,
  `civilFromDays`, day numbers from 1970-01-01) and `weekday`.
- **Rome's offset**: CET (UTC+1), and CEST (UTC+2) from 01:00 UTC on the last Sunday of March to
  01:00 UTC on the last Sunday of October, the EU rule Italy has kept since 1996 (`romeOffset`).
- **Wall clock**: `romeTime` gives the date, hour, minute and second, keeping the fraction of a
  host's fractional time. `utcFromRome` reads a wall-clock time back to UTC: the hour skipped in
  March reads an hour later, the hour repeated in October as its first, summer-time pass.
  `romeDay` gives the Rome calendar day (days since 1970-01-01) and the seconds since its local
  midnight, the clock the day's plan keeps.
- **Checks**: `calendar.test.ts` round-trips every day from 1900 to 2100 and checks the switches of
  2026, 2027 and 2032 against IANA's Europe/Rome.

## The map's place

The sky knows where the map lies only through `place()` (`src/sim/sky/place.ts`): four numbers the
map module hands over once it decodes the map, so the sky modules themselves decode no map and a
new map needs no weather data of its own.

| Field | What it is | On the shipped map |
|---|---|---|
| `lat`, `lon` | the map's origin (`MAP.origin`, degrees north and east): the sun and the moon are worked out for it, and the latitude picks the climate | 44.16175 N, 10.13 E |
| `floor` | the map's low ground, m: the 5th percentile of its heightmap | 10.1 m |
| `downslope` | the way its ground falls, rad counter-clockwise from east: the steepest descent of a least-squares plane through its heights | −2.073 (toward the south-west, 61.2° south of west) |

- **Baked at build time.** The fit reads every height node the map's listed tiles hold
  (`listedNodes`), not the nodes of the unlisted tiles in its box's notches. The game holds them
  only in the tiles near the player, so the build runs `placeFrom` over the heightmap
  (src/tools/tile-map.ts) and writes `floor` and `downslope` into the global file (`MAP.place`). A
  region whose parts leave tiles of its box unlisted, an L's notch, has no ground there, and its
  heightmap joined from the tiles holds 0 ([map.md](map.md#pipeline)). `src/sim/map/global.ts` calls
  `providePlace({ ...MAP.origin, ...MAP.place })` right after decoding, as the host hands the map
  file to `provideMap`.
- **Without a map** (the audio lab, the HUD and sky unit tests) `place()` is the reference site,
  `REFERENCE_PLACE`: 44.16175 N, 10.13 E, floor 10.1 m, downslope −2.07, the shipped map's own
  place rounded (the floor to the decimetre, the grid's own unit: Bagnone's 23.5 m lay half a metre
  from both 23 and 24, outside the test's bound), so a map-free page hears and shows what the game
  does. `mapfree.test.ts` asserts that the sky modules decode no map, and that once the map is
  decoded `place()` is the map's origin and the floor and plane fit the build baked, within 0.5 m
  and 0.005 rad of the reference (the slope's direction compared round the circle, modulo 2π:
  Aulla's part turned it to −3.130 rad, 0.011 rad short of ±π, where a later part may tip its sign
  while hardly turning it, Sarzana's back to −2.911, Bagnone's to −2.519, Comano's to −2.477,
  Pontremoli's to −2.471, the coast's, with it, to −2.458, the Cisa's, with it but not the coast's,
  to −2.329, and the three together to −2.326); `src/tools/__tests__/bake.map-test.ts`
  (`pnpm test:map`) fits them again over the listed tiles' nodes of the
  heightmap joined from the tiles, the floor their 5th-percentile height, and `place.test.ts` checks
  that a notch holding 0 moves neither the floor nor the slope.
- **Absolute or over the floor.** Temperature, precipitation, snow and the wind's growth with
  height follow the height above sea level, so a high map is colder, snowier and windier. What
  relief sets counts from the floor instead, and still moves when a part moves the floor: the
  low-ground fog, the cloud base and the drying air (the air's temperature on the floor), so a
  coastal plain does not sit in the "valley" fog all day. The wind's growth on exposed ground and
  the audio's wind law counted from the floor too until Sarzana's part, whose plain took it from
  98.4 m to 18.5 m and blew lucido's meadow on Monte dei Bianchi 3.1 dB harder. The user chose then
  (issue #20) to count both from the sea, at the heights the 98.4 m floor had put them
  ([Wind](#wind), [audio.md](audio.md#masking-and-proximity)): the earlier parts blow as they did
  before that part, and no later part moves the wind.
- **Why a plane.** The night's drainage breeze blows down the map's slope and the day's breeze up
  it; on a coastal plain the plane's fall is roughly the land and sea breeze. The earlier,
  Lunigiana-only weather took the Lucido's axis (2.5 rad) by hand.
- **A part moves it.** The place is fitted over every listed tile, so a part that joins the map
  moves it for the parts already there ([map-parts.md](map-parts.md#adding-a-part)), and
  `REFERENCE_PLACE` follows the shipped map. A part's low ground lowers the floor, and its high
  ground tilts the plane toward it: the low-ground fog and the cloud base count from the floor,
  while the wind's growth with height and the audio's wind law count from the sea (above), and the
  air's temperature and the rain follow the height above sea level, so none of those three moves.
  The snow line moves only with the map's top and with its floor, the lowest listed ground less 50 m
  ([The ground](#the-ground-wetness-snow-and-meltwater)); the map's top may stand beyond the play
  area, in the tiles past a mask. Fivizzano's lower valleys (issue #17), for one, took the floor
  from lucido's 230.3 m to 213.6 m and turned the downslope from the north-north-west to the west.

## The sun and the moon

`src/sim/sky/astro.ts` places the sun and the moon over the map's origin (`place()`) from the game
time, in degrees: azimuth clockwise from north, elevation geometric (no refraction).

- **Models.** The sun follows NOAA's Solar Calculator equations (Meeus, *Astronomical Algorithms*,
  ch. 25), the moon the Astronomical Almanac's low-precision series with the topocentric parallax
  (about 1°; without it the moon's elevation is off by up to 1.18° against JPL Horizons). Both turn
  to the horizon through Greenwich mean sidereal time; TT − UT (about 69 s) is ignored. `moonPhase`
  gives the lit fraction, the age (0 new, 0.5 full) and whether the moon waxes.
- **Accuracy.** `astro.test.ts` holds reference values from JPL Horizons and the USNO API for the
  reference site (44.16175 N, 10.13 E, whichever map is loaded): the sun within 0.02° on 22 October
  2026 at 09, 12 and 15 UTC; its highest elevation 69.3° on 21 June, 34.7° on 22 October and 22.4°
  on 21 December, to 0.02°; sunrise and sunset within 60 s of USNO on four dates; the moon within
  0.7° in azimuth, 0.4° in elevation and 0.01 in lit fraction at six instants; and the phase at
  USNO's new, first-quarter and full moons of October 2026.
- **Sunrise and sunset.** `sunTimes` (`src/sim/sky/day.ts`) finds them on a Rome calendar day: the
  sun's centre at −0.833° (the disc's radius plus the horizon's refraction, USNO's convention),
  scanned hour by hour from local midnight, then bisected to half a second. At the reference site
  on 22 October 2026 they are 07:42 and 18:24, on 21 June 05:36 and 21:06, on 21 December 07:51 and
  16:43. The dev menu's sunrise and sunset buttons jump to them.
- **The sky stays put when the view turns.** The renderer takes the real direction into three
  space as it is (`keyDirection`, `src/render/sky/light.ts`), whatever the view's yaw: a quarter
  turn, or the view following a car round a corner, moves the camera and never the shadows, the
  settled rule of [render.md](standards/render.md). Which walls are lit depends only on the date,
  the hour and the place: the home view looks south-east, so a morning sun shines toward the
  camera, and a turn shows the other side of the same light.

## The climate model

`src/sim/sky/climate.ts` holds Italy's climate as a small national model: the temperature normals
each month from the latitude, how they fall with height, the day's cycle, the day-to-day air mass,
the share of precipitation that falls as snow, and how much more falls higher up. The place enters
only through `place().lat` and the height asked about. Every number comes from a source in the
[record](#the-climate-sources-record) or is labelled a design value.

### Temperature with latitude, height and month

Each month has a daily mean at sea level that varies with latitude, one lapse rate, and a daily
range that varies with latitude and height (`normalsAt`). A day takes the straight line between the
two nearest mid-month values.

- **Sea level** (`SEA_LEVEL`): ISPRA SCIA's 1991–2020 normals at the stations at or below 800 m,
  each brought to sea level down the month's lapse rate and averaged in five latitude bands (37–39,
  39–41, 41–43, 43–44.5 and 44.5–47 N; 20, 41, 33, 26 and 118 stations), placed at the bands' mean
  latitudes 38.13, 40.08, 41.87, 43.87 and 45.58 N. A latitude takes the straight line between the
  two anchors around it and the outermost row beyond them (`atLatitude`). The table keeps the
  winter's bend that a straight line in latitude misses: the centre runs up to 0.9 °C warmer than
  the line in January.
- **The lapse rate** (`LAPSE`): 4.03 K/km in January, 4.68 in February, 5.19 in March, 5.67–5.84
  from April to September, 5.03 in October, 4.74 in November and 4.08 in December, the
  least-squares fit over the 296 SCIA stations with a complete 1991–2020 normal (36.8–46.9 N,
  0–2210 m), one rate a month and no knee. Winter's is gentler because valley inversions keep cold
  air low; Zandonai et al. (2025) find the same seasons in the Italian Alps (4.7 K/km in winter, 6.7
  in spring). The ICAO standard atmosphere's 6.5 K/km describes the free air and would leave slopes
  1–2 °C too cold at 1000 m in winter.
- **The daily range** (`RANGE`): mean maximum less mean minimum = `at42 + perDegree·(lat − 42) +
  perKm·z/1000`, the least-squares fit over the 328 SCIA stations with both normals (7.0–11.1 °C at
  42 N and sea level, widening 0.1–0.4 °C a degree northward and narrowing 0.4–1.3 °C a km up). It
  never falls under 1 °C (`RANGE_MIN`), which only happens above 5.2 km in any month at Italy's
  latitudes, so `celsiusAt` is a straight line in height over any Italian ground.

`climate.test.ts` checks that the mid-month normals give the tables back: the sea-level mean at each
anchor latitude, held beyond them, the lapse rate and the range's fit. The normals on the 15th,
before any weather (°C, maximum / minimum as the mean ± half the range):

| Month | 38 N, 0 m | 42 N, 0 m | 45.5 N, 0 m | Shipped map (44.16 N), 10.1 m | 1000 m | 1800 m |
|---|---|---|---|---|---|---|
| January | 14.4 / 8.3 | 12.3 / 5.1 | 8.1 / 0.0 | 9.8 / 2.1 | 5.6 / −1.7 | 2.3 / −4.8 |
| April | 19.9 / 11.6 | 19.5 / 9.9 | 19.1 / 8.2 | 19.1 / 8.6 | 12.9 / 3.5 | 8.0 / −0.6 |
| July | 31.5 / 21.7 | 31.4 / 20.3 | 30.4 / 18.1 | 30.7 / 18.8 | 24.5 / 13.5 | 19.5 / 9.2 |
| October | 24.4 / 16.5 | 22.4 / 13.7 | 19.6 / 10.1 | 20.6 / 11.5 | 15.2 / 6.9 | 10.8 / 3.2 |

### The day's cycle

`airAt` places each moment between the day's minimum (−0.5 of the range) and maximum (+0.5) on
Parton and Logan's (1981) curve, closed as Felber, Stoeckli and Calanca (2017) close it, and adds
the weather's anomaly; `celsiusAt` then takes it to a height.

- **By day** a sine rises from the minimum at sunrise to the maximum at 14:30 local solar time and
  falls on toward sunset. Felber et al.'s own fit puts the minimum 0.75 h after sunrise and the
  maximum at 14:43; the game keeps sunrise and 14:30, as designed.
- **By night** the curve decays toward the next sunrise's minimum as e^(−b·x) − x·e^(−b), x the
  share of the night gone: fast just after sunset, slowly toward dawn, as clear air radiates its
  heat away early. It meets the minimum at sunrise with no jump: no 10 s step over a day is more
  than 0.02 °C (asserted).
- **The weather's share of the range** (`rangeShare`): 0.4 under a full cloud cover, 1 under a clear
  sky in a wind, 1.15 clear and calm (calm at 2 m/s or less, windy from 6 m/s), as low ground cools
  most on still, clear nights. The night's decay b is 3.14 × that share: 3.61 clear and calm, 3.14
  clear in a wind, 1.26 overcast. 3.14 is Felber et al.'s generic fit to clear-sky days at Swiss
  stations below 800 m; a cloudy or windy night cools more evenly.
- **Over every sky, SCIA's range.** SCIA's range is the mean over all of a month's days, so the
  swing is the weather's share over the month's usual share (`usualShare`): the share under the
  month's mix of skies at the latitude, its clear-ish days half clear and half fair, its overcast
  days (the rain days and `OVERCAST_DRY` more) and the rest cloudy, each under its regime's cloud
  and wind. A clear, calm day then swings 1.2–1.6 times the normal range (1.5 in winter, least in
  the clear southern summers), a full cover about half of it. Over 30 simulated years the mean of
  each day's maximum less its minimum on the low ground is 0.96–1.04 of SCIA's range, month by
  month, at 38, 42 and 45.5 N and on the shipped map (asserted within 0.1).

On a clear 22 October at the Monzone spawn (209 m, wind 2 m/s, no anomaly; the normals there a
13.9 °C mean and an 8.7 °C range) the air reaches 20.5 °C at 15:33, falls to 18.4 °C at sunset
(18:24), 12.7 °C at 21:00 and 9.6 °C at midnight, and bottoms out at 7.2 °C at 07:44; under a full
overcast it is 14.4 °C at 21:00.

### The air mass and the day's warmth

The weather's `anomaly` eases (time constant 1 game hour) toward the sum of four parts, so a day
runs warmer or colder than the normal as real weather does:

1. **The air mass** (`plan.airMass`), a daily AR(1) drawn with each day's plan: 0.8 of yesterday's
   plus a Gaussian, 2.5 °C in the long run (`AIR_MASS`), so a departure falls by e in about 4.5
   days. Design values, rounded from ERA5 (a cross-check only, see the
   [record](#the-climate-sources-record)).
2. **The day's warmth** (`dayWarmth`): a wet day runs `WET_OFFSET` warmer than the normal, +0.5 °C
   in January, November and December (rain off the sea), 0 in February, −0.5 in March and October,
   −1 in April and September, −1.5 in May and August and −2 in June and July (storm outflow); a dry
   day runs f·offset/(1 − f) the other way, f the month's rain-day chance, so the month's mean stays
   on the normal. Design values, rounded from ERA5.
3. **The regime's own departure**: −2 °C in a strong wind, −2.5 °C in a cold front (the snow
   regime), 0 otherwise.
4. **Cooling under what falls** (`rainCooling`): falling precipitation cools the air toward its
   wet-bulb temperature, melting snow toward 0 °C, a thunderstorm's downdraft most: 1.5 °C from
   0.1 mm/h at sea level plus 0.3 °C a mm/h, at most 3.5 °C (design values). Without it the phase
   rule, applied to the day's air, snowed on the Apennines' 900–1200 m about a quarter as often as
   Capozzi et al. (2025) count. Nothing makes it up, so over 30 simulated years on the shipped map
   the air on the low ground runs 0.23 °C under the normal on average.

### Rain or snow

`snowShare` is the share of precipitation that falls as snow: all of it at or below 0.5 °C, none at
or above 1.5 °C, half at 1.0 °C (`HALF_SNOW`), where Jennings et al. (2018) find the rain–snow
threshold of the Northern Hemisphere's air temperature on average. The rule reads the temperature
only, as the simulation keeps no humidity. `freezingLevel` is the height where the air is at
1.0 °C, half snow, solved from the straight line in height and kept from −1000 to 8000 m. A snow
line of `NO_SNOW`, 6000 m, means none lies anywhere: it stands above every Italian summit (Monte
Bianco, 4808 m).

### More precipitation higher up

Precipitation is set at sea level and grows with height as `orographic(z)`: 0.6 more per km, so
×1.6 at 1000 m, held at ×2 from about 1670 m up. It is a national design value: no national
gradient was fitted, and the earlier Lunigiana fit, +0.95 per km from 250 m through 11 SCIA gauges
in Lunigiana, the Serchio valley and the Apuan Alps, comes from one of Italy's wettest slopes.

The day plan sets how much a wet day brings at sea level ([The day plan](#the-day-plan)). Over 30
simulated years a wet day brings 10.6–10.8 mm on average at sea level, inside SCIA's band normals
of about 8–16 mm a wet day, and a year 795 mm at 38 N, 876 at 42 N and 951 at 45.5 N.

## The national odds

`src/sim/sky/odds.ts` holds Italy's weather as odds: for each calendar month, the chance that a day
brings each event. `oddsAt(t, lat, z)` gives them for Rome's calendar month at `t` (`romeMonth`) at
latitude `lat`, snowfall at `z`; the day plan draws from the same rows and the dev menu shows them,
so each number has one home. The rows that vary with latitude are tables at a few anchor latitudes,
taken straight between them and held beyond the outermost (`atLatitude`).

| Row (`DayOdds`) | What a day counts | From |
|---|---|---|
| `rain` | at least 1 mm | SCIA 1991–2020 rain days at the stations at or below 500 m, five bands, anchors 38.0, 40.1, 41.7, 43.7 and 45.5 N (`RAIN_DAYS`) |
| `heavy`, `rainstorm` | at least 10 mm, at least 20 mm | the rain day's chance × ISPRA's national share of rain days reaching 10 and 20 mm (`HEAVY_SHARE`, `RAINSTORM_SHARE`): medians over 577 stations, 1991–2020, national constants, as the latitudes differ by less than the sites |
| `thunder` | a thunderstorm | 40 a year (`THUNDER_YEAR`, a design value, the user's choice) shared over the months by the Aeronautica Militare's share of observations with cumulonimbus at its lowland airports, four bands, anchors 38.47, 40.98, 43.5 and 45.47 N (`THUNDER_SHAPE`); never more than the rain days |
| `snow` | at least 1 mm of water as snow at `z` | worked out from the temperature model, not a table (below) |
| `fog` | fog on the low ground (mostly a morning's) | the Aeronautica Militare's fog days (visibility under 1 km), lowland airports, four bands, anchors 38.3, 40.9, 43.3 and 45.4 N (`FOG_DAYS`) |
| `clear` | clear-ish: at most 4/8 of cloud at 06 and 18 UTC | the Aeronautica Militare's share of such days, the same airports and bands (`CLEAR_SHARE`, climate.ts) |
| `overcast` | at least 7/8 at 06 and 18 UTC, the sky seen (a fog is its own row) | the rain days plus `OVERCAST_DRY`, 0.08 from October to March and 0.02 from April to September (`overcastChance`): a design value, as no licensed national count exists |
| `windy` | a wind over 20 knots on the low ground | 2 (`WINDY_DAY`, a design value: a one-day gale blows over 20 knots at about 2 of the 4 synoptic hours) × the Aeronautica Militare's share of observations over 20 knots, the mean of its four lowland groups (`STRONG_WIND`): one national row, as exposure sets it more than latitude |

- **Thunder.** No licensed source counts Italy's thunder days, so the total is a design value: most
  of Europe's lowlands have 20–40 a year and northern Italy's mountains over 60 (Morgenstern et al.
  2023). The shape moves with latitude: the north's storms peak in July over land, the south's from
  October to January off the sea, as lightning shows (Anderson and Klugmann 2014). Where a month's
  share would outnumber its rain days it is capped (June to August at 38–40 N, July and August at
  42–44 N, July at 45.5 N), so a year gets 38.3 at 38 N, 38.4 at 42 N and 39.2 at 45.5 N.
- **Snowfall** is a rain day whose air while it falls is under the phase rule's half point: the
  day's mean normal at `z`, the wet day's offset, the air mass as a Gaussian of 2.5 °C widened by
  the hour's swing under a full cover (`RAIN_SWING`, 0.17 of the range; 0.14–0.18 measured), and
  each event's own air and cooling at its usual rate: a thunderstorm, frontal rain or, from December
  to March with the air mass 1.5 °C or more under the normal, a cold front. It leaves out how much
  of a day's water is snow, so it reads the weather's own snowfall days within about a third
  (`calibration.long-test.ts` holds ×0.7–1.4).

At 42 N (the year in days; snowfall at sea level and 1000 m):

| Per day | Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec | Days a year |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Rain | 0.254 | 0.260 | 0.246 | 0.253 | 0.211 | 0.141 | 0.095 | 0.105 | 0.213 | 0.231 | 0.299 | 0.291 | 79 |
| Heavy rain | 0.071 | 0.070 | 0.076 | 0.073 | 0.063 | 0.045 | 0.029 | 0.035 | 0.081 | 0.086 | 0.117 | 0.096 | 26 |
| Rainstorm | 0.028 | 0.026 | 0.027 | 0.025 | 0.023 | 0.017 | 0.010 | 0.016 | 0.036 | 0.039 | 0.054 | 0.035 | 10 |
| Thunder | 0.064 | 0.080 | 0.085 | 0.099 | 0.105 | 0.116 | 0.095 | 0.105 | 0.145 | 0.150 | 0.124 | 0.092 | 38 |
| Fog | 0.149 | 0.108 | 0.090 | 0.068 | 0.059 | 0.033 | 0.021 | 0.034 | 0.051 | 0.107 | 0.126 | 0.138 | 30 |
| Clear-ish | 0.476 | 0.485 | 0.475 | 0.442 | 0.527 | 0.644 | 0.783 | 0.764 | 0.648 | 0.541 | 0.482 | 0.482 | 206 |
| Overcast | 0.334 | 0.340 | 0.326 | 0.273 | 0.231 | 0.161 | 0.115 | 0.125 | 0.233 | 0.311 | 0.379 | 0.371 | 97 |
| Windy | 0.061 | 0.057 | 0.059 | 0.048 | 0.023 | 0.019 | 0.015 | 0.012 | 0.017 | 0.028 | 0.044 | 0.061 | 13 |
| Snowfall, 0 m | 0.019 | 0.020 | 0.005 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.009 | 1.6 |
| Snowfall, 1000 m | 0.077 | 0.089 | 0.069 | 0.015 | 0.001 | 0 | 0 | 0 | 0 | 0 | 0.006 | 0.078 | 10.1 |

Latitude moves the year round. In January 38 N has 9.2 rain days, 3.5 thunder days and 0.9 fog
days, 45.5 N 5.4, 0.1 and 14.4; in July 38 N has 1.2 rain days and a 0.90 clear-ish share, 45.5 N
6.7 and 0.63. The shipped map (44.16 N) gets 88 rain days, 39 thunder days, 43 fog days, 13
strong-wind days and 6.1 snowfall days at sea level a year from the table.

## The day plan

At each Rome midnight the weather draws the day ahead from the odds at the map's latitude
(`src/sim/sky/plan.ts`), saved as `Weather.plan`; which regime the weather moves toward at each
moment is then a pure function of the plan and the time (`regimeAt`).

- **When.** A day is drawn when the clock reaches a new Rome day, in play at midnight or by a clock
  jump, and then the whole of it: a day entered at 09:00, 16:00 or 20:00 is the day entered at
  midnight. A new game's first step draws its first day, after its calm start.
- **From what.** A day's 17 numbers come from the weather seed and the day alone: a SplitMix32
  sequence (the golden-ratio step and murmur3's finaliser) from the seed and the day hashed
  together. The seed is `WeatherRng`'s first state, `(seed ^ 0x9e3779b9) >>> 0`, kept in
  `Weather.seed`; the plan never draws from `WeatherRng` itself, so the same seed plans the same
  days whatever the storms drew, and another seed plans others.
- **Wet or dry.** A two-state Markov chain keeps both the month's rain days and how they follow each
  other: after a wet day the next is wet with p11 (`WET_PERSISTENCE`, a national design value: 0.5
  from October to March, 0.45 in April, May and September, 0.4 in June and August, 0.3 in July),
  after a dry day with p01 = f(1 − p11)/(1 − f), f the month's rain-day chance, so the long run
  holds f. A jump of n days uses the exact n-step chain, P(wet | wet) = f + (1 − f)·λⁿ and
  P(wet | dry) = f·(1 − λⁿ) with λ = p11 − p01, and the air mass's 0.8ⁿ, so a long jump forgets
  yesterday. A day with none known before it (a new game's first, or a jump back) takes the
  chain's long run: wet at f, the air mass at its full spread.
- **A wet day's event.** A thunderstorm with the odds' thunder over rain days, capped at 1;
  otherwise, from December to March with the day's air mass at −1.5 °C or colder
  (`COLD_OUTBREAK`), a cold front (the snow regime); else frontal rain. Snow is not drawn: what
  falls is snow where the air at that height is cold enough.
- **How much.** The intensity takes ISPRA's national shares: a rainstorm (20 mm or more), heavy
  rain (10 mm or more) or ordinary. The day's total at sea level (`AMOUNT`, design values) is
  1.5–9 mm for ordinary rain, two thirds of them under 5 mm (of ISPRA's median rain days under
  10 mm a third reach 5); 11–18.5 mm for heavy rain; from 22 mm for a rainstorm, with an exponential
  tail averaging 34 mm, at most 80. The classes keep clear of their edges by more than an overcast
  day's drizzle (0.7 mm a day).
- **How long and when.** Thunderstorms rain 1–3 game hours (2–4 for a rainstorm), fronts 2–6,
  4–9 or 6–12 by class (`HOURS`), longer when the total would fall faster than 15 mm/h
  (`HEAVIEST`). From March to September a thunderstorm grows over land in the afternoon, starting
  between 13:00 and 18:00 (`CONVECTIVE`; Feudale et al. 2013 find north-east Italy's lightning
  peaking at 16–17 UTC); any other rain starts at any hour 1.5 h after midnight (`LEAD`), or at
  midnight when yesterday ended under a sky thick enough to rain. Each day's rain falls in one
  window inside its own day, so the day's total and class are its own.
- **Through midnight.** When today and tomorrow are both days of steady rain (frontal rain or a cold
  front), today's rain runs on to midnight with a chance of 0.5 (`RUNS_ON`, a design value) and
  tomorrow's goes on from it, so a spell of rain crosses days. Tomorrow is drawn ahead from the
  seed, so the look-ahead is the day that follows. Thunderstorms never run on.
- **A wet day's sky.** A wet day is overcast, with its drizzle, before and after its rain; a summer
  thunderstorm (March to September) grows out of a fair sky, cloudy from 1.5 h before it and after
  it.
- **A dry day's sky**, solved so the month's days come out as the table, counted as the Aeronautica
  Militare counts them at 06 and 18 UTC: clear-ish with the share the wet days leave (a summer
  thunderstorm's day counts fair at 06 and cloudy at 18, any other wet day overcast at both), half
  of them clear and half fair (`CLEAR_OF_CLEARISH`); otherwise overcast with the share the table's
  overcast days leave (less the hours a stratus hides), else cloudy.
- **Strong wind** comes on clear-ish dry days only, the `windy` regime for 6–14 game hours of the
  day (`WINDY_HOURS`), with the odds' windy days over the clear-ish dry ones.
- **Fog** comes on dry days without a strong wind, with the odds' fog days over those days: under a
  clear-ish sky a radiation-fog morning ([Fog](#fog)); under a cloudy or overcast one a low stratus
  (the `fog` regime) that lifts between 10:00 and 14:00, or holds all day in 0.3 of the cases from
  November to February (`STRATUS`). A plan that takes over after 01:00 (a new game's) brings no fog
  morning.
- **Summer time.** A plan's times count seconds since its Rome day's midnight, and a day lasts 23,
  24 or 25 hours, so on the days the clocks change a day's rain falls as long as drawn.

`plan.long-test.ts` (`pnpm test:long`) holds the plan to the table over 300 simulated years at 38,
42 and 45.5 N, every
month's days of rain, heavy rain, rainstorms, thunder, fog, strong wind and overcast, the clear-ish
share and p11 within their slack or four standard errors; and it checks the calm start, the same
seed giving the same days, the wet day's shape, the rain at any hour and through midnight, the
clock jumps and the summer-time days.

## Regimes

The weather moves toward one of nine regimes (`REGIME_SPECS`, `src/sim/sky/regimes.ts`): each holds
the targets the `Weather` resource eases toward, with a label and a description for the menus. The
targets are design values; the day plan picks the regime hour by hour
([The day plan](#the-day-plan)), and the [calibration](#calibration) checks what the regimes then
make of the days.

| Regime | Label | Cloud | Precipitation at sea level (mm/h) | Storm | Wind (m/s) | Air moves toward | Gust factor | Fog | Anomaly (°C) |
|---|---|---|---|---|---|---|---|---|---|
| `clear` | Clear | 0.05 | 0 | 0 | 1.5 | the breeze | 1.4 | 0 | 0 |
| `fair` | Fair | 0.3 | 0 | 0 | 2.5 | the breeze | 1.5 | 0 | 0 |
| `cloudy` | Cloudy | 0.65 | 0 | 0 | 3 | north-east | 1.5 | 0 | 0 |
| `overcast` | Overcast | 0.95 | 0.03 | 0 | 2.5 | north-east | 1.4 | 0.15 | 0 |
| `fog` | Fog | 0.9 | 0 | 0 | 0.6 | the breeze | 1.3 | 0.9 | 0 |
| `rain` | Rain | 1 | 2 | 0 | 5 | north-east | 1.7 | 0.3 | 0 |
| `storm` | Thunderstorm | 1 | 5 | 1 | 6 | north-east | 2.3 | 0.2 | 0 |
| `windy` | Windy | 0.2 | 0 | 0 | 11 | south-west | 1.8 | 0 | −2 |
| `snow` | Snow | 1 | 1.5 | 0 | 4 | south-west | 1.6 | 0.4 | −2.5 |

- **Wind**: at 10 m on low ground, up to 98 m a.s.l. ([Wind](#wind)). Toward the north-east is a south-westerly off the sea,
  which brings the rain; toward the south-west a cold northerly or north-easterly. The breeze blows
  up the map's slope while the sun is up and down it at night, along
  `place().downslope`. A windy day's 11 m/s (21.4 knots) blows over the 20 knots the odds count,
  with gusts to 19.8 m/s on the low ground and a 27.5 m/s mean on exposed crests.
- **Precipitation** is at sea level; `orographic` scales it with height. A wet day's plan sets its
  own rate while its rain falls (`plan.precip`); the wet regimes' rates are about the plan's mean
  rates, 1.8 mm/h for rain, 4.7 for a thunderstorm and 1.6 for a cold front, and serve a regime the
  dev menu forces. Overcast's 0.03 mm/h is a drizzle that slowly wets the roads
  ([The ground](#the-ground-wetness-snow-and-meltwater)).
- **Anomaly** is the regime's own departure from the day's air
  ([The air mass](#the-air-mass-and-the-days-warmth)).
- **Snow** is a cold front: steady precipitation 2.5 °C colder than the day's air, cooled 1.95 °C
  more by its 1.5 mm/h. With the day's air mass at the normal, settled on 15 January at noon on the
  shipped map it brings the snow line down to 392 m; on 22 October the freezing level stays at
  2142 m and on 15 July at 3609 m, above the map's highest ground (2018.3 m), so it falls as a cold
  rain everywhere.

### Easing and forcing

The weather eases toward its regime's targets over game time, so a front builds on screen rather
than snapping, and the dev menu can force a regime over the plan.

- **Easing.** Every value eases toward the regime's target with a time constant in game time
  (`EASE`, `weather.ts`): cloud 30 min, precipitation 20 min, thunderstorm activity 15 min, wind
  (speed, direction the short way round, gusts) 20 min, fog 30 min, anomaly 1 h. At the normal clock
  30 game minutes are 30 real seconds. Precipitation and storms start only once the cloud passes 0.7
  (`RAINS_FROM`), so the rain waits for the sky to thicken. At rate 0 nothing eases: a clock moved
  by hand takes its day's plan and, unless the regime is forced, the regime that plan sets for the
  new hour.
- **A new game** starts clear and calm, at the clear regime's targets with no anomaly, on dry ground
  under the season's snow line ([The season's snow line](#the-seasons-snow-line): at 08:00 on the
  shipped map 1401 m on 15 November, 907 m on 15 December, 952 m on 15 January, 1351 m on 15
  February, 1413 m on 15 March and 1861 m on 15 April; from 9 May to 15 October it stands too
  high for any face of the map to hold snow, and on `DEFAULT_START`'s 22 October at 2222 m it
  reaches only the steepest north faces near the map's top, the Alpe di Succiso's 2018.3 m on the
  Apennine crest in Emilia-Romagna, beyond Comano's part, where some north faces within 600 m of
  its summit stand white, and none within 600 m of Monte Alto, Monte La Nuda or Punta Buffanaro),
  with no storm near. Its plan holds clear and calm for
  90 game minutes (`CALM_START`), so the first stretch of play (and the first frames of every
  scenario test) is calm.
- **Forcing.** `SetWeather { regime, settle? }` from the dev menu (`setWeather`, `weather.ts`)
  forces a regime over the plan (`forced`). With `settle` every value jumps to the regime's targets,
  the ground to the wetness it would settle at, and the snow line to the season's on the clock's
  date, or down to the freezing level where it snows, so a clock moved to March and settled shows
  March's snow; settling the plan's own rain takes the plan's rate. `regime: null` hands the
  weather back to the day's plan and its regime at once, settled on the plan's values with
  `settle`. A request applies under the plan of the day the clock is on, so a clock stopped and
  moved to another day settles on that day's plan. An unknown regime is dropped.

## Calibration

The weather as it falls is checked against the table it draws from. `calibration.long-test.ts`
(`pnpm test:long`) runs
`advanceWeather` for 30 simulated years in half-hour steps (seed 1) at sea level at 38, 42 and
45.5 N (and on the shipped map's place for its snow cover), recording each Rome day as the
Aeronautica Militare and SCIA count it:

- a rain day at 1 mm or more at sea level, heavy rain at 10 mm, a rainstorm at 20 mm, a thunder
  day at a storm activity of 0.25 or more, a fog morning at fog 0.5 or more on the low ground at
  08:00, a strong-wind day at 20 knots (10.29 m/s) on the low ground;
- clear-ish at a cloud cover of 0.5 or less, overcast at 7/8 or more outside the fog regime, at 06
  and 18 UTC.

It asserts:

- each day does what its plan said (at most one day in 200 differs, from half-hour steps at the
  intensity classes' edges);
- each month's days within the design's tolerance or four standard errors of the 30 years' mean,
  whichever is wider: rain ±1.5, heavy rain ±1, rainstorms ±0.75, thunder ±1, fog ±2, strong wind
  ±1; the clear-ish and overcast shares within ±0.07; p11 within ±0.08;
- the year's shares of rain days with 10 and 20 mm within 0.03 and 0.02 of ISPRA's national
  shares; thunder days 40 ± 4 a year;
- each month's mean daily range on the low ground within a tenth of SCIA's;
- no snow at sea level from June to September; the odds' snowfall within ×0.7–1.4 of the weather's
  own; and the snow targets below.

At 42 N, measured / table, days a month:

| | Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec | Year |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Rain | 8.0 / 7.9 | 6.7 / 7.3 | 7.1 / 7.6 | 7.4 / 7.6 | 5.6 / 6.5 | 5.1 / 4.2 | 3.0 / 2.9 | 3.3 / 3.3 | 6.9 / 6.4 | 7.1 / 7.2 | 8.8 / 9.0 | 9.6 / 9.0 | 78.5 / 78.9 |
| Heavy rain | 2.6 / 2.2 | 2.0 / 2.0 | 2.1 / 2.4 | 2.2 / 2.2 | 1.7 / 2.0 | 1.6 / 1.4 | 0.8 / 0.9 | 1.0 / 1.1 | 2.8 / 2.4 | 2.6 / 2.7 | 3.2 / 3.5 | 3.7 / 3.0 | 26.2 / 25.6 |
| Rainstorm | 1.0 / 0.9 | 0.8 / 0.7 | 1.0 / 0.8 | 0.9 / 0.8 | 0.7 / 0.7 | 0.6 / 0.5 | 0.4 / 0.3 | 0.5 / 0.5 | 1.2 / 1.1 | 1.3 / 1.2 | 1.6 / 1.6 | 1.6 / 1.1 | 11.7 / 10.2 |
| Thunder | 2.1 / 2.0 | 1.9 / 2.3 | 2.1 / 2.6 | 3.2 / 3.0 | 3.0 / 3.3 | 4.1 / 3.5 | 3.0 / 2.9 | 3.3 / 3.3 | 4.6 / 4.4 | 4.3 / 4.6 | 3.5 / 3.7 | 3.5 / 2.9 | 38.4 / 38.4 |
| Fog morning | 4.8 / 4.6 | 2.9 / 3.1 | 3.0 / 2.8 | 2.0 / 2.0 | 1.6 / 1.8 | 0.8 / 1.0 | 0.6 / 0.7 | 1.3 / 1.1 | 1.5 / 1.5 | 3.1 / 3.3 | 3.6 / 3.8 | 4.3 / 4.3 | 29.5 / 29.9 |
| Strong wind | 1.6 / 1.9 | 1.6 / 1.6 | 2.2 / 1.8 | 1.6 / 1.5 | 0.8 / 0.7 | 0.5 / 0.6 | 0.5 / 0.5 | 0.3 / 0.4 | 0.4 / 0.5 | 1.0 / 0.9 | 1.1 / 1.3 | 1.7 / 1.9 | 13.3 / 13.4 |
| Clear-ish share | 0.48 / 0.48 | 0.50 / 0.48 | 0.47 / 0.47 | 0.47 / 0.44 | 0.53 / 0.53 | 0.62 / 0.64 | 0.77 / 0.78 | 0.77 / 0.76 | 0.63 / 0.65 | 0.54 / 0.54 | 0.47 / 0.48 | 0.48 / 0.48 | |
| Overcast share | 0.35 / 0.33 | 0.32 / 0.34 | 0.34 / 0.33 | 0.26 / 0.27 | 0.21 / 0.23 | 0.18 / 0.16 | 0.11 / 0.11 | 0.14 / 0.13 | 0.25 / 0.23 | 0.31 / 0.31 | 0.38 / 0.38 | 0.38 / 0.37 | |
| p11 | 0.55 / 0.50 | 0.51 / 0.50 | 0.50 / 0.50 | 0.47 / 0.45 | 0.44 / 0.45 | 0.45 / 0.40 | 0.30 / 0.30 | 0.39 / 0.40 | 0.48 / 0.45 | 0.47 / 0.50 | 0.51 / 0.50 | 0.52 / 0.50 | |

The year, measured / table, counted the same way (seed 1; the shipped map's place is a probe run,
not asserted):

| Days a year | 38 N | 42 N | 45.5 N | Shipped map (44.16 N) |
|---|---|---|---|---|
| Rain | 71.6 / 72.1 | 78.5 / 78.9 | 86.5 / 86.2 | 86.9 / 88.1 |
| Heavy rain | 23.6 / 23.4 | 26.2 / 25.6 | 28.7 / 28.1 | 29.0 / 28.7 |
| Rainstorm | 10.7 / 9.4 | 11.7 / 10.2 | 12.1 / 11.3 | 12.3 / 11.5 |
| Thunder | 37.6 / 38.3 | 38.4 / 38.4 | 39.2 / 39.2 | 39.0 / 38.7 |
| Fog morning | 7.7 / 7.7 | 29.5 / 29.9 | 61.2 / 63.2 | 42.4 / 43.0 |
| Strong wind | 13.9 / 13.4 | 13.3 / 13.4 | 13.1 / 13.4 | 13.4 / 13.4 |

### Snow

Snowfall days (at least 1 mm of water as snow, about 1 cm of fresh snow) and snow-cover days (the
snow line at or under the height at 08:00), November to April, the mean of seeds 1–8:

| Place and height | Snowfall days | Target | Snow-cover days | Target (Capozzi et al.) |
|---|---|---|---|---|
| 38 N, 0 m | 0.19 | about none (0.3 at most) | | |
| 42 N, 0 m | 1.5 | | | |
| 42 N, 648 m | | | 10.5 (0.82×) | 12.9 ± 3.8 |
| 42 N, 815 m | | | 15.3 (0.69×) | 22.0 ± 3.0 |
| 42 N, 879 m | 7.5 (0.67×) | 11.2 ± 1.9 (Capozzi et al.) | | |
| 42 N, 1000 m | | | 22.1 (0.66×) | 33.4 ± 4.6 |
| 42 N, 1220 m | 12.6 (0.63×) | 20.0 ± 5.4 (Capozzi et al.) | | |
| 42 N, 1290 m | | | 38.5 (0.65×) | 59.4 ± 12.1 |
| 45.5 N, 0 m | 5.8 | 2–5 (the design's) | | |
| 45.5 N, 250 m | 8.0 | 2–5 below 300 m (the design's) | | |

- **The Apennines** (Capozzi et al.'s central and southern stations, about 40.5–42.8 N, 1971–2000)
  are held within half either way: their inland basins run 1–2 °C colder than a latitude and
  height model, and 1991–2020 runs 0.7–1 °C warmer than 1971–2000. The snow line's melt rate
  (`MELTING`, 1 m a game hour for each °C) was set for the cover days; at the earlier local fit's
  2.5 they were 0.4× Capozzi's.
- **The Po plain** runs a little snowy: 5.8 snowfall days a year at sea level (5.1–7.0 over the
  eight seeds; the odds 5.9) and 8.0 at 250 m (7.5–9.3), against the design's 2–5 below 300 m for
  today (5–8 in 1961–1990, 36 % less fresh snow since 1990). The cooling under falling
  precipitation that brings the Apennines to about 0.65× also snows on the plain, and a model of
  latitude and height cannot be both as cold as the inland basins and as mild as the plain. The
  accepted band is under 6 at sea level and 9 at 250 m, inside the plain's 1961–1990 range, and the
  test holds it there so it gets no worse ([Known limits](#known-limits)).
- **The far south's coasts** (38 N, sea level) see 0.19 a year, and no place sees snow at sea level
  from June to September.
- **The shipped map** (seed 1): snow lies on level ground 25–70 days a year at 1100 m and 90–170 at
  1750 m (`calibration.long-test.ts`).

## The climate sources record

Each source considered for the climate model, with what it gives and why it was taken or left,
following the licence rules in [the map standards](standards/map.md#data-sources-and-requests).
`CREDITS.md` and the three credit blocks of `index.html` credit the accepted data sources; the papers
are cited here.

| Source | Used for | Licence or terms | Verdict |
|---|---|---|---|
| ISPRA SCIA, *valori climatici normali* 1991–2020 (<http://valori-climatici-normali.isprambiente.it/>), every station table of mean, maximum and minimum temperature and rain days | the sea-level means by latitude band (stations at or below 800 m), the monthly lapse rate (296 stations) and the daily range's fit (328 stations), the rain days by latitude band (stations at or below 500 m: 30, 113, 37, 94 and 90) | CC BY 4.0 (<https://www.isprambiente.gov.it/it/note-legali>) | accepted, credited |
| ISPRA, *I normali climatici 1991-2020 di temperatura e precipitazione in Italia*, Stato dell'Ambiente 99/2022 | Table 4: the national medians of days with 1, 5, 10, 20 and 50 mm or more over 577 stations, whose 10 and 20 mm shares the odds use; Table 3's daily ranges and frost days as cross-checks; the latitude and height regression behind ISPRA's own 1 km kriging, the same form as the game's | CC BY 4.0 (ISPRA's site; "Riproduzione autorizzata citando la fonte") | accepted, cited, credited with SCIA |
| Aeronautica Militare, *Atlante Climatico d'Italia* 1971–2000, 41 station sheets (terms: <https://www.meteoam.it/it/condizioni-utilizzo>) | from 31 lowland airports in four bands: the share of observations with cumulonimbus 1973–2000 (the thunder's months), fog days, clear-ish days (at most 4/8 at 06 and 18 UTC), observations with wind over 20 knots; the exposed capes, islands and hill stations for the wind's growth with height | free use with a mandatory credit line: "Informazioni elaborate utilizzando, tra l'altro, dati e prodotti del Servizio Meteorologico dell'Aeronautica Militare pubblicati sul sito www.meteoam.it" | accepted by the user, credited verbatim. The sheets were read from web-archive copies of `clima.meteoam.it`, which is offline; the cumulonimbus tables were read by OCR. Only band means are used: reporting cumulonimbus depends on the observer (Firenze 0.7–3.8 % against Pisa 3.3–9.4 %) |
| Jennings, Winchell, Livneh & Molotch (2018), *Nat. Commun.* 9:1148 (<https://doi.org/10.1038/s41467-018-03629-7>) | the rain–snow threshold of 1.0 °C | CC BY 4.0 | accepted, cited (a method) |
| Capozzi et al. (2025), *The Cryosphere* 19:565 (<https://tc.copernicus.org/articles/19/565/2025/>) | snowfall days and snow-cover days with height in the central and southern Apennines | CC BY 4.0 | accepted, cited (calibration targets) |
| NASA MODIS snow cover, MOD10A1 and MYD10A1 version 6.1 (Hall & Riggs, NSIDC DAAC, <https://doi.org/10.5067/MODIS/MOD10A1.061>, <https://doi.org/10.5067/MODIS/MYD10A1.061>), as the `MODIS_Terra_NDSI_Snow_Cover` and `MODIS_Aqua_NDSI_Snow_Cover` images of NASA's GIBS (<https://gibs.earthdata.nasa.gov/>) | the season's snow line on level ground by half-month and its aspect ([The season's snow line](#the-seasons-snow-line)); 2,016 images were fetched once with the project's User-Agent, none ship | NASA's Earth science data carry no restriction on use (CC0 unless marked; <https://www.earthdata.nasa.gov/learn/use-data/data-use-policy>); NSIDC asks the data to be cited | accepted, cited, credited |
| Terrain Tiles (Mapzen/Tilezen on AWS Open Data, terrarium tiles at zoom 11) | the 100 m elevation model the MODIS pixels were binned by | its sources' terms (SRTM public domain; EU-DEM free with the Copernicus credit) | an intermediate step: none of its heights ship |
| Copernicus HR-WSI snow phenology (60 m) | considered for the season's snow line | free reuse with attribution ("Generated using European Union's Copernicus Land Monitoring Service information") | not used yet: the issue's later calibration |
| MeteoSwiss phenological observations (<https://opendatadocs.meteoswiss.ch/a-data-groundbased/a9-phenological-observations>) and climate normals 1991–2020 | the woods' leaf-out and leaf fall ([The woods' leaves](#the-woods-leaves)): fits over 138 stations' beech (at least 10 years each) and 10 stations' chestnut south of the Alps, and the normal on each station's mean date | CC BY 4.0, credit "Source: MeteoSwiss" | accepted, cited, credited |
| Čufar et al. (2012), *Trees* 26:1091; Dantec et al. (2014), *Int. J. Biometeorol.*; Vitasse et al. (2009), *Agric. For. Meteorol.* 149:735 | beech's leaf-out and leaf colouring with height: in Slovenia 2.6 days a 100 m for its first leaves and 1.9 for its colouring, in the Pyrenees 1.1–3.4 in spring by species | all rights reserved | facts only: cross-checks of the gradients |
| TEMPO phenology portal (Maury et al. 2023, <https://doi.org/10.57745/NQ9HRV>), the "Forêt" source: France's forest phenology network of 1880–1946 (CNRS UMR 5175 CEFE), its leafing (BBCH 15, presumed by the portal) and leaf colouring or fall (BBCH 95) | the poplar's and willow's lag behind the beech, each pair at the same site and year: the Lombardy poplar 5 days before it (297 site-years at 29 sites), the willow 10 days before the poplar (23 site-years at 3 sites); both drop their leaves about 5 days before the chestnut, inside the spread, so `FALL` is shared. Its chestnut (5 days after the beech), birch and horse chestnut match MeteoSwiss's lags within 4 days | Etalab Open License 2.0 (attribution only; its records with licence id 37 alone) | facts only: the riparian kinds' `LAG` |
| Kulfan et al. (2018), *Plant Protect. Sci.* 54:272 | the Turkey oak's budburst about two weeks after the other oaks' | CC BY-NC 4.0 | a fact only: the oaks' lag |
| Škvareninová et al. (2024), *Front. Plant Sci.* 15:1242695; Gričar et al. (2020), *Forests* 11:1104 | beech in the Western Carpathians, 2.2 days a 100 m in spring; the downy oak's and hop-hornbeam's leaf-out on the Slovenian karst | CC BY 4.0 | accepted, cited (cross-checks) |
| European Atlas of Forest Tree Species (JRC, 2016): *Quercus pubescens* and *Quercus cerris* | the downy oak holds its dead leaves through the winter; the Turkey oak mostly sheds them | reuse with acknowledgement | facts only: `MARCESCENT` |
| Morgenstern, Stucke, Mayr, Zeileis & Simon (2023), *Weather Clim. Dynam.* 4:489 (<https://wcd.copernicus.org/articles/4/489/2023/>) | 20–40 thunder days a year over most of Europe's lowlands, over 60 on northern Italy's mountains (after Taszarek et al. 2019), and the seasons north and south | CC BY 4.0 | accepted, cited |
| Anderson & Klugmann (2014), *NHESS* 14:815 (<https://nhess.copernicus.org/articles/14/815/2014/>) | lightning by latitude band: 30–40 N peaks in September (20.8 % of the year's flashes), 40–50 N in July (26.3 %) | CC BY 3.0 | accepted, cited (checks the thunder's shape) |
| Feudale, Manzato & Micheletti (2013), *Adv. Sci. Res.* 10:77 (<https://asr.copernicus.org/articles/10/77/2013/>) | north-east Italy's lightning: April to November, peaking in July and August, daily at 16–17 UTC | CC BY 3.0 | accepted, cited (the afternoon storms) |
| Zandonai et al. (2025), *ARPHA Conference Abstracts* 8:e151348 (<https://doi.org/10.3897/aca.8.e151348>) | the Italian Alps' lapse rate, 4.7 K/km in winter and 6.7 in spring | CC BY 4.0 | accepted, cited (checks the lapse rate's seasons) |
| Felber, Stoeckli & Calanca (2017), *Int. J. Biometeorol.* 62:621 | the night's decay, b = 3.14 | CC BY 4.0 | accepted, cited (a method) |
| Parton & Logan (1981), *Agric. Meteorol.* 23:205 | the day's temperature curve | a published method | cited |
| ERA5 (Hersbach et al. 2023, <https://doi.org/10.24381/cds.adbb2d47>) through the Open-Meteo archive, daily precipitation and mean temperature 1991–2020 at 10 lowland cells (Milano, Bologna, Firenze, Pescara, Roma, Bari, Napoli, Cagliari, Palermo, Catania) | a cross-check of the persistence design values: p11 0.28–0.52 by month (the 10 cells' mean), the air mass's lag-one correlation 0.79–0.87 and spread 2.2–2.7 °C (a cell's; a station's runs 10–20 % more), wet days 0.3–0.5 °C warmer than normal from November to January and 1.5–2.2 °C colder from May to August. Each cell's wet threshold was first matched to SCIA's rain days: at 1 mm ERA5 counts 15–40 % more wet days than the stations, up to 3 times more in the southern summer (Napoli in July: 4.0 against 1.2) | CC BY 4.0 | a cross-check only: the game ships rounded design values (`WET_PERSISTENCE`, `AIR_MASS`, `WET_OFFSET`), none of its numbers, so no Open-Meteo or Copernicus credit is needed |
| Open-Meteo geocoding (GeoNames) | the latitudes of 732 of SCIA's 804 stations for the fits, from their names (town centres, a few km off) | CC BY 4.0 | an intermediate step: no coordinates ship |
| Caloiero & Coscarelli, Calabria's dry spells 1951–2006 | 6–8-day dry spells on the Tyrrhenian side, over 8 on the Ionian, against the chain's | licence not checked | facts only: a cross-check |
| Pifferetti, Cat Berro, Mercalli et al., *Nimbus*; press summaries of the Aeronautica Militare's 1961–1990 snow days | the Po plain's 5–8 snowfall days a year in 1961–1990 and 36 % less fresh snow in 1990–2017: the design's lowland band | all rights reserved | facts only: no table reproduced |
| Taszarek et al. (2019), *J. Climate* 32:1813 | the 20–40 thunder days | AMS copyright | a fact, cited through Morgenstern et al. |
| Spinoni, Brunetti, Maugeri & Simolo (2012), *Adv. Sci. Res.* 8:19 | considered for relative sunshine | CC BY 3.0 | not used: it gives radiation only |
| DWD lightning climatology (LINET) | considered for thunder days | CC BY 4.0 | not used: Germany and central Europe, and counts of strokes, not days |
| NOAA NCEI Global Surface Summary of the Day (GSOD) | thunder days, snow shares and the wind's growth with height were measured from it in research | no named licence; its non-US records are the Aeronautica Militare's stations through the WMO exchange, and NCEI has flagged non-US GSOD data for limits on commercial use | rejected by the user: none of its numbers ship |
| ECA&D and E-OBS | considered for station series | non-commercial | rejected |
| Servizio Idrologico Regionale Toscana (SIR) gauges | considered for rain gauges | CC BY-SA 4.0 | not used: share-alike; SCIA's normals, which take in SIR's stations, are used instead |
| it.wikipedia station pages | an index to the SCIA and Aeronautica Militare tables | CC BY-SA 4.0 | not a source: they hold copy errors (Sarzana-Luni's 1971–2000 precipitation row repeats Pisa's), so every number was read from the primary source |

The 31 lowland airports, by band: north of 44.2 N Bolzano, Udine Rivolto, Torino Caselle, Novara
Cameri, Bergamo Orio al Serio, Milano Linate, Piacenza San Damiano, Brescia Ghedi, Verona
Villafranca, Vicenza, Venezia Tessera and Bologna; 42–44.2 N Sarzana-Luni, Pisa San Giusto,
Firenze Peretola, Arezzo, Perugia Sant'Egidio, Falconara and Grosseto; 40–42 N Roma Ciampino,
Pratica di Mare, Bari Palese, Gioia del Colle, Brindisi, Lecce Galatina and Alghero; south of 40 N
Crotone, Palermo Boccadifalco, Reggio Calabria, Trapani Birgi and Cagliari Elmas. The exposed sites
are Capo Mele, Ponza, Pantelleria and Cozzo Spadaro, the hill stations Dobbiaco, Tarvisio,
Frontone, Campobasso, Potenza and Enna.

**The earlier local model.** The first version of this weather fitted the Lucido valley alone:
temperature from SCIA's Pontremoli depuratore and the Aeronautica Militare's Passo della Cisa and
Monte Cimone, wet days from Pontremoli depuratore and Gallicano, the orographic line from 11 SCIA
gauges, thunder from Sarzana-Luni's cumulonimbus, fog between Sarzana-Luni and Pisa, sunshine from
Pisa San Giusto (1961–1990), and facts from Piccini et al. (1999, the Apuan Alps' rainfall) and
Regione Toscana's landscape plan (the Val di Magra's fog). Giannecchini (2006, *NHESS* 6:357,
CC BY-NC-SA) was rejected as non-commercial. The national model replaced it so that any Italian map
works; against Pontremoli depuratore's 1991–2020 means it runs 0.7–1.0 °C colder in December and
January and 1.0–1.2 °C warmer from June to August.

The sun and moon are checked against JPL Horizons and the USNO API, reference values the tests hold;
the NOAA Solar Calculator is an algorithm, not data.

## The ground: wetness, snow and meltwater

The `Weather` resource keeps two ground values for the whole map, `wet` and `snowLine`, and
`groundAt` (`src/sim/sky/local.ts`) turns them into what a wheel or a foot meets at a point: how wet
and how snow-covered the ground is there, each 0 to 1.

- **Wetting.** Rain reaching the ground wets it with a time constant of 10 game minutes from 2 mm/h,
  proportionally slower in less (`WETTING`, `PRECIP_FULL`): settled rain on dry ground gives 0.63
  after 10 game minutes and 0.95 after 30. One value serves the whole map, because a regime's rain
  falls on all of it.
- **Drying.** The time constant runs from 6 game hours (cold, grey, calm) down to 2 (warm, sunny,
  windy): 6 h ÷ (1 + 0.08 × the °C on the map's floor + the sun's share + 0.15 × the wind in m/s),
  the sun's share being (1 − cloud) × the sun's elevation over 30°, at most 1. After rain on the
  shipped map, with the day's air mass at the normal, a clear October noon leaves 0.61, 0.37 and
  0.22 after one, two and three game hours (the fastest, 2 h); a clear January night from 22:00
  0.79, 0.63 and 0.51 (about 4.3 h; 0.79, 0.64 and 0.52 on the 213.6 m floor before Fosdinovo's
  part, whose air ran 0.2 °C colder). Nothing dries while 0.05 mm/h or more falls (`DRIZZLE`), less
  while it drizzles.
- **Drizzle.** Where wetting and drying balance the ground settles: overcast's 0.03 mm/h damps dry
  roads to 0.08 after a game hour and 0.27–0.30 after six, toward a balance of 0.36 (22 October,
  08:00) to 0.41 (15 January, noon).
- **The snow line** is the lowest level ground with snow cover (`NO_SNOW`, 6000 m, when none
  lies); north faces hold snow below it and south faces only above it (the next item). While more
  than drizzle falls and the freezing level lies under the line, snow settles from the line where
  one lies (over the map's top it can still whiten north faces), else from the map's top (its tiles'
  highest node, `MAP.tiles`: 2018.3 m on the shipped map), down toward the freezing level at 150 m
  per game hour for each mm/h, × `orographic` at the line (`SNOWING`). Otherwise it rises by a
  degree-day melt of 1 m per game hour for each °C above 0 at the line, twice that under rain
  (`MELTING`), and once 408 m over the map's top (`SNOW_REACH`: the steepest face that holds snow,
  at the edge's highest reach) no snow is left. It never falls below the map's lowest ground less 50
  m (−66 m on the shipped map, whose lowest node is −16.0 m, the sea's floor off Lerici in the
  coast's tiles, −11.0 m in the Gulf of La Spezia in tile −12_−5 before them), so all the map can lie white. The rates are design values fitted to
  Capozzi et al.'s snow-cover days ([Snow](#snow)).
- **Aspect and slope.** The line stands 440 m lower (`SNOW_ASPECT`) for each unit of the ground's
  normal that points north, higher on a south face: a 30° north face (its normal 0.5 north) holds
  snow 220 m under level ground's line, a 30° south face only 220 m over it. North faces see less
  sun, and the snow lasts there: MODIS over Lunigiana measures the fit
  ([The season's snow line](#the-seasons-snow-line)). Faces steeper than about 50° (the normal's up
  part under 0.64, `ROCK_NORMAL_Y`, which the terrain paints as bare rock) hold none, and it thins
  out from about 37° (0.8, `SNOW_SETTLES`). Which way the ground faces is the terrain mesh's own
  triangle (`facingAt`, `src/sim/map/ground.ts`, the cell split as the renderer draws it); a road, a
  bridge deck, a platform or a tunnel's floor counts as level. The wheels (`VehiclePhysics` and the
  traffic's caution, through `underfoot`) and the footsteps' crunch read it; the rail, the HUD's
  readout and the sounds' ambience take level ground. A face too steep for the snow takes the
  weather's wet where it shows bare.
- **The ragged edge.** Snow covers ground above the line's edge, fading in over ±10 m of height
  (`FEATHER`). The edge wanders by two octaves of value noise, ±45 m over 80 m cells plus ±15 m over
  20 m cells (`EDGE`), locked to the world and the same every game. Its lattice hash uses only
  32-bit integer arithmetic, so the renderer's shader draws the same edge (within 2 mm on the GPU)
  and the white line on screen is where the grip drops, north faces and steep ones included.
- **Meltwater.** Below the edge, a band 100 m deep (`MELT_BAND`) runs wet with meltwater where the
  air at that height is above 0 °C, fully from 1 °C (`MELT_FULL`), wetter toward the snow. Snowmelt
  wets only that band, never the map's `wet` (the lead's call): sunny valley roads 1000 m under the
  snow stay dry. On a clear 15 January on the shipped map, a new game's (seed 1) settled clear, from
  the season's 952 m snow line, the map's `wet` stays 0 all day; by 11:00 (the line at 3.5 °C) the
  band wets the mountain roads within 100 m under the line, while the line climbs through the
  afternoon. In a frost the band stays dry.
- **Where it falls short.** One wetness and one snow line serve the whole map, so tunnels and
  bridges get wet and white too, and a road takes the level line where the slope it cuts across holds
  snow lower or higher.
- **The rivers** take the same precipitation: it fills their catchments and they rise and fall
  with it ([water.md](water.md#the-rivers-flow)).

`conditionsAt(t, weather, x, y, z)` gathers it all for one point: the air's temperature, the rain
and the snow falling (mm/h of water, the precipitation at sea level × `orographic(z)` split by
`snowShare`), the ground's wetness and snow cover, and the fog.

## The season's snow line

The snow a new game starts with, and the line Settle brings back, is what the season leaves on level
ground on that date (`seasonSnowLine`, `climate.ts`), measured over Lunigiana from space, with the
aspect fit `groundAt` and the renderer apply.

- **The measure.** NASA's MODIS snow cover (the normalised difference snow index of MOD10A1 and
  MYD10A1, Terra and Aqua) through NASA's GIBS imagery: every second day from 1 November to 31 May
  of the ten seasons 2015/16–2024/25, 2,016 images of 156 × 116 pixels over 9.62–10.32 E and
  43.98–44.50 N, crossed with a 100 m elevation model averaged over 500 m. A pixel is snowy at an
  index of 10 or more, and a half-month counts where snow was seen at least once in it. The line is
  the height where half the seasons saw snow, straight between 100 m bands.
- **Level ground and the aspect.** In each half-month the line is found in nine classes of the
  slopes' north part (the unit normal's horizontal north component, −0.34 to +0.33 at the classes'
  means) and fitted straight: its value at 0 is level ground's line, its slope the aspect.
- **The table.** `SNOW_SEASON` holds level ground's line at mid-month, the mean of the month's two
  halves, and the line runs straight between the months' middles:

  | Month | First half, m | Second half, m | `SNOW_SEASON`, m |
  |---|---|---|---|
  | November | 1601 | 1113 | 1357 |
  | December | 733 | 984 | 859 |
  | January | 979 | 872 | 926 |
  | February | 1249 | 1417 | 1333 |
  | March | 1369 | 1444 | 1407 |
  | April | 1762 (every slope at once) | about 1980 | 1870 |

  In late April no band reaches half (28–42 % from 1500 to 1800 m, rising about 4.5 points a
  100 m), so its 1980 m is extrapolated. May's 2600 m and October's 2400 m carry the line off the
  map's tops (October's meets early November's 1601 m late on the 8th; 1618 m at noon), and June to
  September lay none (`NO_SNOW`). On the shipped map the season's snow can lie on some face from 16
  October to 9 May (on lucido alone, under its 1799 m top, from 23 October to 29 April).
- **The aspect.** One slope with an intercept per half-month, over the ten half-months from November
  to March, gives −436 m for each unit of north (`SNOW_ASPECT`, 440). It runs from −832 and −888 in
  December and −816 and −669 in January, when the low sun leaves north faces in shade all day, to
  −112 and +18 in March; in April only the north classes still hold snow, too few to fit. The same
  images give issue #16's table (the lowest 100 m band on the line by region and aspect class) to
  the band.
- **The pistes** (issue #26). `groundAt` reads the height, the aspect and the slope and no land
  cover, so the Zum Zeri pistes ([map.md](map.md#3-features-featurests): grass cleared of its
  woods, inside the window the snow was measured over) whiten with the line as the ground round
  them does, and the renderer draws them white by the same shader: a new game in mid-January finds
  them white, one in mid-July or on the default start (22 October) bare (`zum-zeri.map-test.ts`,
  below).
- **Elsewhere in Italy.** This is the climate model's one table fitted to a place. A map at another
  latitude gets the line moved by as much as its 0 °C line (where the day's mean normal is 0 °C)
  stands above the one at 44.24 N, the window's middle: on the shipped map 28 m higher in
  mid-January, in Sicily (38 N) about 1.3 km higher.

## Fog

`fogLayers` gives two layers over the map, the low ground's fog up to `valleyTop` at
`valleyDensity` and the cloud down to `cloudBase` at `cloudDensity`, both counted from the map's
floor; `fogAt(z)` blends each in over 50 m of height.

- **Radiation fog** fills the low ground up to 150 m over the floor (`FOG_TOP`) on the mornings the
  day's plan brings it ([The day plan](#the-day-plan)), while the sky stays clear (cloud under 0.25,
  gone by 0.55) and the air calm (wind under 2 m/s, gone by 3.5): it forms from 01:00, is thickest
  from 05:00 and burns off from 09:00 to 11:00. Which mornings bring it follows the weather seed,
  so another game has fog on other days. On a fog morning it stands 23 m over the floor at density
  0.16 at 02:00, 75 m at 0.5 at 03:00, 150 m at 1 from 05:00 to 09:00 (190.8 m on the shipped map),
  75 m at 0.5 at 10:00, and is gone at 11:00.
- **The fog regime** is a low stratus: the low ground's fog reaches 450 × fog m over the floor,
  405 m at its 0.9.
- **The cloud base**: the floor + 2400 m − 1500 × cloud + 250 × storm − 700 × the regime's mist, the
  mist being `smooth(0.3, 0.9, fog)` (`BASE`). Inside the cloud the fog reaches 0.6 of full
  thickness under a full cover (`CLOUD_FOG`), all of it only in the fog regime's mist. These design
  values keep the low ground out of the cloud in rain and in a storm, and hills 1500 m over the
  floor in it under any full cover (`weather.test.ts`). Settled:

  | Regime | Cloud base over the floor (m) | On the shipped map (m) | Density |
  |---|---|---|---|
  | clear | 2325 | 2365.8 | 0 |
  | fair | 1950 | 1990.8 | 0 |
  | cloudy | 1425 | 1465.8 | 0.19 |
  | overcast | 975 | 1015.8 | 0.60 |
  | fog | 350 | 390.8 | 1.00 |
  | rain | 900 | 940.8 | 0.60 |
  | storm | 1150 | 1190.8 | 0.60 |
  | windy | 2100 | 2140.8 | 0 |
  | snow | 848 | 888.9 | 0.63 |

## Wind

`Weather` holds the wind at 10 m on low ground, up to 98 m a.s.l. (`wind`, m/s), the way the air
moves (`windAngle`, rad counter-clockwise from east) and the gust factor (`gust`, peak over mean).
`windAt(weather, z)` gives the air's velocity at a height, stronger on exposed ground: ×1 up to 98
m above the sea, rising in a straight line to ×2.5 at 1648 m (`WIND_UP`): ×1.49 at 600 m and
×1.91 at 1040 m on any map. It drifts the clouds, slants the rain and the snow, sways the trees
and is the dev menu's wind. That is a national design value, ×2–2.5 on crests: the Aeronautica
Militare's exposed capes, islands and hill stations see a wind over 20 knots 2.7–3.9 times as
often as its lowland airports, by month. The earlier local fit took the same ×2.5 from Passo della
Cisa (about 6.1 m/s at 1048 m) against Sarzana-Luni (3.0 m/s on the coast). Over 30 simulated
years (seeds 1–4) the low-ground wind averages 2.5 m/s in October and 2.3–2.7 by month. Text for
people (the dev menu) names where the wind blows from, the opposite of `windAngle`.

- **From the sea, not the floor.** The growth counted from the map's floor until Sarzana's part
  (issue #20) lowered the floor by 80 m and so blew lucido harder: the meadow on Monte dei Bianchi
  (316 m) ×1.288 rather than ×1.210. The user chose then to count it from the sea, from 98 m, about
  the floor before that part, so the earlier parts blow as they did and no later part moves it;
  the fog and the cloud base still count from the floor ([The map's place](#the-maps-place)). On a
  map whose floor stands over 98 m, as the L's, even the lowest ground blows over the weather's
  `wind`. `weather.test.ts` checks the law under the shipped floor, a floor at the sea and
  one at 1000 m.

## Lightning and the storm cell

A thunderstorm is a cell drifting over the map that throws lightning around itself, in real time:
`stormStep` (`weather.ts`) runs every step whatever the clock's rate, so a stopped clock still
storms.

- **No storm** under an activity of 0.01: no lightning, and the cell is sent 100 km off, so the next
  storm starts upwind again.
- **The cell** starts 6 km upwind of the player, up to 1 km to either side, and drifts downwind at
  90 m per real second: it comes closer, passes overhead and moves away within about 2.2 real
  minutes (12 km), and a new cell starts upwind once it is 6 km past the player or 9 km off while
  the storm lasts (a thunderstorm rains 1–3 game hours, 2–4 for a rainstorm: 60–240 real seconds
  at the normal clock).
- **Flashes** come at random, storm × 0.25 a real second (a draw each step). 40 % of them are ground
  strikes (`bolt`); the rest flash in the cloud and keep their place, on the map or off it. Flashes
  scatter around the cell (Gaussian, σ 2 km); a bolt drawn outside the play area (`inPlay`, inside
  `MAP.outline`, its edge included) is drawn again up to 4 times, then dropped, so bolts strike
  only the play area, never piled on its edge, and on a map of parts in an L never in its notch
  (`src/sim/sky/__tests__/notch.test.ts`). With the cell within 4 km of the
  player, a quarter of the bolts strike in the strip the camera sees, up to 40 m to either side of
  the player and 60–600 m toward the camera (the driving view's, while the player drives:
  `restAxes` in `src/sim/view.ts`), where a vertical bolt crosses the whole screen.
- **Off the map.** The cell is placed by the player, not the map, so a player near the play
  area's edge, or on a map smaller than the shipped one's valleys (Cesena's is 29 × 34 km), sees bolts dropped and cloud flashes off
  it; in the shipped map's valleys almost none are.
- **The event.** Each flash is a `Lightning` event: where, whether it is a bolt, its `power`
  (0.3–1), a `seed` for the bolt's shape and the thunder, and the step. The renderer draws it
  ([What it looks like](#what-it-looks-like)) and the audio thunders it
  ([How it sounds](#how-it-sounds)). It needs a player: without one the cell stands still and
  nothing flashes.
- The cell's and the lightning's draws come from `WeatherRng`, the weather's own saved random
  stream, so the weather never changes traffic, people or animals; the day plan draws from
  the weather seed and the day alone, so a storm never changes the days that follow.

## Grip

Wet ground and snow cover take grip from the tyres, in the saved simulation, and the handling's
`weatherGrip` knob scales how much. The tables are in [gameplay.md](gameplay.md#the-body).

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
  ([gameplay.md](gameplay.md#traffic-ai)). People on foot are not slowed.
- **`Skid`** carries `snow`, the snow cover at that wheel, so the renderer lays slush ruts and white
  spray on snow.

## The HUD and the dev menu

The HUD shows the time and the weather where the player stands; the dev-only debug menu sets them
and shows the odds behind them. The layout and the store are in
[architecture.md](architecture.md#hud).

- **The clock**: Rome's wall-clock time as a 24-hour "HH:MM", the minutes cut as a clock cuts them
  (`clockText`, `src/hud/clock.ts`), top centre, or under the score on screens 600 px wide or less.
- **The readout**: a word and the air's temperature where the player stands, "Rain · 9 °C"
  (`weatherText`): `conditionsAt` at the player's ground height, rounded to the whole degree, and
  the word from `describeWeather` (`src/sim/sky/readout.ts`), what a person standing there sees
  rather than the regime the weather moves toward. It takes the first that applies:
  1. Storm: storm activity 0.3 or more and 0.5 mm/h or more falling.
  2. Snow, Sleet or Rain, from 0.2 mm/h falling: Snow when 70 % of it or more is snow, Sleet over
     30 %, else Rain.
  3. Fog: fog 0.5 or more around the player.
  4. Drizzle (Snow when it is snow), from 0.02 mm/h.
  5. Windy: a low-ground wind of 7 m/s or more.
  6. The cover: Clear under 0.2, Fair under 0.5, Cloudy under 0.85, else Overcast.

  On `DEFAULT_START`'s 22 October a new game at the spawn reads "08:00" and "Clear · 8 °C"
  (8.3 °C), before the anomaly eases toward the day's air mass. The words are English
  (`lang="en"`), and the readout is no live region, so screen readers are not told every minute.
- **The debug menu** (P, dev builds) has a Time and a Weather area above the handling.
  - Time: the rate (Stopped, Normal at 1 min/s, ×10, ×60 game seconds a step), the time of day, the
    date, sunrise and sunset buttons from `sunTimes`, and the sun and the moon over `place()`.
  - Weather: Auto (left to the day's plan: "each day is drawn from the month's odds with the
    weather seed, and its plan sets the regime hour by hour") and one button per regime; "Settle
    now", which in Auto sends one request, `{ regime: null, settle: true }`, handing the weather
    back to the day's plan and settling on its regime; and readouts of the regime ("Cloudy, next
    change in 4 h 14 min": until the plan takes over, then until its next change that day, else
    midnight; "Rain, held" when forced), the air, the ground, the snow line, the wind, the sky and
    the weather seed, the 32-bit state in hex (`?seed=1` reads 0x9e3779b8).
  - Odds (*month*): Rome's calendar month, the one a day's plan belongs to, with a line naming the
    map's latitude, then one row per `DayOdds` field from `oddsAt` at the map's latitude, snowfall
    at the player's ground height (the map's floor before there is a player): Rain "…, 1 mm or
    more", Heavy rain "…, 10 mm or more", Rainstorm "…, 20 mm or more", Thunder, Snowfall "… at
    209 m", Fog "…, on the low ground", Clear-ish "…, 4/8 cloud or less", Overcast "…, rain days
    included", Windy "…, over 20 knots". A chance reads whole from 10 %, to a tenth under it,
    "< 0.1 %" when above 0 but too small to show, "0 %" only at 0. On 23 October 2026 at the spawn
    (209 m) the rows read 27 %, 10 %, 4.6 %, 11 %, < 0.1 %, 15 %, 52 %, 35 % and 2.8 %; on
    15 January 23 %, 6.4 %, 2.5 %, 3.0 %, 6.8 %, 29 %, 45 %, 31 % and 6.1 %.

  The time and the weather set there are not kept across loads (the handling knobs are). In dev,
  `gta.sky` is the same store, for scripts.

## What it looks like

The renderer reads the clock, the weather and the lightning each frame and draws them with the same
sim functions; how the sky host, the materials and the post pass fit in the frame is in
[architecture.md](architecture.md#rendering), the settled look it keeps in
[render.md](standards/render.md).

- **Light.** One key light, the sun, or the moon once the sun is under −4° (fully by −8°, × its lit
  fraction^1.5), so the number of lights and every shader stay the same (`src/render/sky/light.ts`).
  A clear sky with the sun 50.4° up gives exactly the game's settled daytime look; a lower sun is
  redder and weaker, and the sky's light follows the sun's elevation from noon down through the low
  sun, the blue hour and the night. Shadows are cast from at least 20° up (a lower light breaks a
  shadow's edge into dashes on walls), and the light's aim moves in 0.75° steps, every 3–4 real
  seconds, so shadow edges do not crawl.
- **Night** stays readable: the exposure adapts part of the way, from 1 to at most 4, and dark
  texels move toward a scotopic blue (from the sun 3° up to 9° under), while lamps, lit windows and
  what they light keep their colour.
- **Golden hour and distance haze** (graphics switches, on from Medium up;
  [architecture.md](architecture.md#post-pass)). With the sun under 15° the whole frame warms, most
  from 6° down to 2°, and from the horizon to 10° under it turns bluer, most from 3° to 6° under,
  lamps and lit windows keeping their colour; on a winter day that warms the morning until about
  10:00 and the afternoon from about 14:30. Clouds thin it by the share of sunlight they let
  through, so an overcast sky keeps the plain light. Ground lying far behind a crest fades toward
  the sky's colour, so ridges stand in paler layers, warm ones with the sun low.
- **Weather.** An overcast sky dims and greys the light and casts no shadows; rain greys and dims it
  further, a thunderstorm darkens it more and turns the lamps on. Clouds cast shadows straight down,
  locked to the world and drifting at 2.5 × the wind; the shaded share of the ground equals the
  cloud cover, so a cloudy sky keeps sunny gaps. At night the weather dims the sky's light only 0.15
  as much, as low cloud glows with the valley's lights.
- **Fog** is drawn in the post pass from `fogLayers`, at most 0.6 at the focus (the player and the
  road stay readable) up to 0.92 for ground 400 m deeper, and thinner around the player. From a
  slope the low ground's fog reads as a white sea; it is lit mostly by the sky, so it turns warm
  only with the sun low (blue/red 0.70 with the sun 6° up, 0.92 at 10.7°). Rain and snow add a haze.
  At High and Ultra (the Sun shafts switch, with Shadows on) the fog that trunks, houses and ridges
  shade from the sun darkens, so they leave dark streaks in it along the sun's direction: up to
  17/255 in the woods by Aulla on a fog morning at 09:30. Fog the sun reaches keeps its colour.
- **The ground.** Snow lies above the sim's ragged edge, lower on the terrain's north faces, on
  faces flatter than the bare-rock cliffs, in a clumpy, world-locked stipple, with roads keeping 0.6
  of it and crowns flecked on their sides. Wet ground darkens (up to 0.4 of
  its albedo, walls less), flat roads, squares and car parks gather puddles (about 11 % of them fully wet) that mirror the
  sky, and rain rings the rivers. Wetness and meltwater follow `groundAt`. The wind bends the
  crowns ([The woods' leaves](#the-woods-leaves)).
- **Shine** (a graphics switch, on from Medium up;
  [architecture.md](architecture.md#surface-weather)). A road or a paved square shines by how wet it is, and not where
  snow lies: street lamps and headlights mirror in it as streaks drawn out toward the camera. The
  sun and the moon do not, as they would light a whole road at once. The asphalt's grain breaks a
  glint into scattered texels, and a puddle mirrors it whole. With Reflections on (High and Ultra), a
  wet road or square also mirrors the people, the cars, the house fronts and the lit windows over it, the
  puddles by 0.45 and the wet asphalt between them by up to 0.16. Water sparkles under the sun and the
  moon ([water.md](water.md#how-it-looks)), and the sun glints on the vehicles' bodies, but not on
  the trains'.
- **Rain and snow** fall as 1-texel streaks and 1–2-texel flakes over the whole view, slanted by the
  wind: 0.6 streaks per m² of the view at 10 mm/h, growing as the rate^0.6, and 0.7 flakes at 1 mm/h
  of water, as the rate^0.5, up to 12,288 streaks and 36,864 flakes; rain falls at 8 m/s and snow at
  1 m/s. Over the widest 1080p view they keep thickening past the heaviest the weather sends on
  high ground (the plan's 15 mm/h at sea level, ×2 from about 1670 m: 30 mm/h of water), rain to
  about 57 mm/h at 16:9 and 38 at 21:9, snow to about 54 and 33.
- **Weather detail** (a graphics setting: Off at Low, Low at Medium, High at High and Ultra;
  [architecture.md](architecture.md#post-pass)). From Low, rain splashes on the ground, roads and
  roofs (not on people, animals, vehicles or trains, nor on a blood pool, a crossing's arm or a
  blast's debris, which share their material) as pale single texels, more as it rains harder (2% of 0.25 m cells a tick at
  10 mm/h at the focus, at most 5%), changing 3 times a second and held still under reduced motion;
  and every wheel rolling where snow lies on the road (`groundAt`, as the grip reads it) leaves a
  track a tyre wide in the slush rut's colour, darker as the snow is deeper, that fades over 60 s.
  At High a vehicle faster than 4 m/s also throws pale spray from its rear wheels on a wet road and
  dust in the ground's colour on a dry gravel, dirt or sand one, more the faster it goes; none from
  a wheel under water or from a vehicle in the air, whose tracks end where it leaves the ground.
- **Night lights.** The lamps come on as the light falls from 0.125 to 0.08 of the settled noon's,
  about ten minutes after sunset, and in storms and thick fog. Half the windows of homes, offices and
  shops are lit, by a hash per window, and every shop window and sign on a front; sheds, garages,
  barns, towers and buildings out of use stay dark, and the panes are not drawn by day, so the shutters and the dark glass show then. Street lamps hang as lanterns on house walls, as in the
  villages here, where no lamp data exists: along primary, secondary, tertiary, unclassified,
  residential and service roads among at least 4 buildings within 40 m, and along the paths and steps
  among at least 10 (a historic centre's pedestrian streets), every 28 m or more and at
  least 18 m apart, 4.5 m up (lower under low eaves, never under 3 m), clear of the windows. More
  stand on poles along the station platforms, every 18 m, their lanterns 4 m
  over the platform. Traffic and the player's car light their lamps, parked cars stay dark; 4
  headlight beams (the player's car or train and the 3 nearest lit traffic cars or AI trains) light
  the ground, fading over 0.35 s as they move between cars and trains, and so does every street
  lamp in view, in amber: a historic centre's streets and house fronts glow under dark roofs. Its light ends at the houses, with a hard edge at a corner
  or an alley's mouth, whatever the Shadows switch says. People, animals,
  cars and trains cast hard shadows in both lights (with Shadows on), two between two lamps, swinging
  round as they pass. At High and Ultra (the Lamp beams switch) the air shows their light in
  rain, snow or fog: a cone 16 m long ahead of each of those headlights and one from each
  street lamp's lantern down to the ground, brighter as the fog thickens to 0.6 at the focus or
  the rain and snow reach 4 mm/h of water (snow counted three times).
- **Lightning.** A bolt is a jagged, seeded channel with branches that flickers in 2–4 strokes
  30–120 ms apart. The scene flashes once per flash, a smooth pulse (a 50 ms rise, then a 0.25 s
  decay), fainter with distance and at 0.6 for a flash in the cloud; the strokes move it by ±5 % at
  most, and a new pulse needs 0.4 s since the last (2.5 a second, under WCAG 2.3.1's three). Under
  `prefers-reduced-motion` the bolt does not flicker and the flash is halved. At night a near flash
  lights the scene to about daylight for a quarter of a second.

## The woods' leaves

The deciduous trees wear the game's day (`src/sim/sky/leaves.ts`): fresh green after leaf-out,
summer green, the chestnut in flower in June, the autumn colours coming down the slopes, then bare,
or (half the oaks) holding last year's dead leaves. Each frame the sky host writes the day's fronts
into the tree shader's uniforms (`applySeason`, `src/render/sky/season.ts`), and each tree's shader
works out its look from its own phase, so no chunk is built again as the days pass, and a clock
moved in the dev menu turns the woods at once. `pnpm playtest shots --date` starts the game on
another day ([map-parts.md](map-parts.md#adding-a-part)).

- **Leaf-out** (half the leaves unfolded) comes the first day from the spring equinox (day 80 of the
  year, a floor that never binds at Lunigiana's latitude) when the daily-mean normal at the tree's
  height reaches 13.5 °C on the coast, 2.8 °C less for each km up (`LEAF_OUT`), and then each kind's
  lag (`LAG`): the beech none, the broadleaf (most of it chestnut) 6 days, the oaks 16 (between the
  downy oak's 9, after the hop-hornbeam that greens with the beech, and the Turkey oak's 23, two
  weeks after the other oaks; half each); the riparian kinds green first, the poplar 5 days before
  the beech and the willow 15. At the shipped map's latitude the beech is in leaf from
  day 102 of the year (12 April) at sea level, 113 at 500 m, 123 at 1000 m and 135 at 1500 m: about
  2.2 days later per 100 m. For 21 days after (`FRESH`) its new leaves are lighter and yellower
  (`FRESH_LEAF`), darkening to the summer's.
- **Flowering.** The chestnut's full flowering (half its flowers open) comes 49 days after its
  leaf-out (`FLOWERING`): day 157 (6 June) on the coast, 166 at 400 m, 178 at 1000 m. Its catkins
  cream its crown (`blossom`) face by face, the first 9 days before full flowering and the last 9
  after, each face 12 days (`BLOSSOM`). Of the broadleaf 70% is chestnut and flowers (`CHESTNUT` in
  `src/render/trees.ts`, by each tree's seed); the rest, hop-hornbeam and alder, do not.
- **Colouring** (half the leaves coloured) comes 23 days before the leaf fall (`COLOURING`), every
  kind at every height: day 299 (26 October) at sea level, 293 at 500 m, 287 at 1000 m and 281 at
  1500 m. A crown turns face by face over the 20 days round it, from 10 days before to 10 after
  (`TURNING`), each face to its kind's
  autumn colour: the chestnut's and hop-hornbeam's yellow-brown, the beech's copper, the oaks'
  brown, the poplar's yellow, the willow's yellow-green (`autumnBroadleaf` … `autumnWillow`, design
  values).
- **Leaf fall** (half the leaves down) comes on day 285 + 2.3 × the September–November mean normal
  at the tree's height (`FALL`): every kind is bare from day 322 (18 November) at sea level, 316 at
  500 m, 310 at 1000 m and 304 at 1500 m, about 1.2 days earlier per 100 m.
- **Fronts.** Leaf-out and flowering climb the slopes and the colouring and leaf fall come down
  them, so on any day each is a front at one height, moving so many metres a day (`seasonOn`,
  worked out once a day from the normals; a front not yet started stands far below the sea). A
  tree met a front `(front's height − its height) ÷ the front's pace − its draw` days ago (`since`):
  the shader's comparison and the sight lines' (`leavesOf`) are the same sum.
- **Each tree its own day.** A tree meets every front up to 6 days early or late, by its seed's draw
  (`DRAW`), so a wood greens and goes bare tree by tree rather than at a line; each tree's leaf-out
  and leaf fall are crisp, on its day. It meets them at its phase height: its height, 150 m more
  on a face turned full north and as much less on one turned south (`ASPECT`), so a north face
  greens later and colours earlier (`TreeSite.phase`, `src/render/tree-species.ts`).
- **The look.** Each deciduous variant's model holds its bare tree, its trunk and forked branches in
  the wood's brown and its twigs in their grey-brown (`bareCrown`), inside its leafy crown
  (`src/render/tree-models.ts`): out of leaf the shader shrinks the leaves away, its shadow's too.
  Out of leaf half the oaks (`MARCESCENT`, by each tree's seed: the downy oak holds its dead leaves
  through the winter, the Turkey oak mostly sheds them) keep a crown in their tan (`oakDead`) and the
  rest go bare. A broadleaf wood's floor shows its leaf litter (`litter`), a mixed wood's half of it
  and the rest their evergreen undergrowth, while the broadleaf at the cell's phase height is out of
  leaf, with no draw; the cell's phase height takes its own 4 m cell's height and facing, a tree's
  the 20 m square round it (the terrain's `litter` attribute, one float a vertex: `litterOf` in
  `src/render/sky/season.ts`). Conifers and pines keep their needles, and olives their leaves. A
  tree out of leaf hides nothing from the see-through cut's sight line; an oak's dead leaves still
  do.
- **Snow on the crowns.** Snow clings to every crown's sides at half the share it settles on flat
  ground (`CANOPY_SNOW`), on the leaves and a bare tree's twigs (the `canopy` weight), not on the
  trunk and branches, so a snowy wood is flecked white, conifers included. Each
  crown takes the snow line as the ground under it does ([Aspect and
  slope](#the-ground-wetness-snow-and-meltwater)): at its own height, 440 m lower for each unit of
  its ground's normal that points north (`SNOW_ASPECT`; the north part of its 20 m square's normal,
  `TreeSite.north`, which rides in its instance colour), so on a south face under the line a crown
  stays green while one at the same height on a north face is white, as the floors under them are.
  An olive takes the level line.
- **Heavy snow** bows an evergreen's crown (a conifer's, a pine's, an olive's): its tips drop up to
  a tenth of the crown's height at its reach, less toward its axis by the square of the distance, as
  far as its base stands over the snow line at its face, all of it 300 m over (`HEAVY`, design
  values), its shadow too. A deciduous crown, in leaf or bare, stands as it is.
- **A summer drought** browns the crowns in leaf. The woods are dry by the lowest the catchments'
  soil store has run this season ([water.md](water.md#the-rivers-flow)): not at all while that low
  holds 6.15% of its 78 mm capacity or more, all the way at 4.3% and under (`DROUGHT` and
  `drynessOf` in `src/sim/water/flow.ts`). Under 30 years of the game's own weather the store's
  June–September low dips under 6.15% in two summers, the driest to 4.3%; its June–September median
  is 40%, so a usual summer browns nothing. Scorched leaves do not green again, so the browning
  holds through a shower (a 1.5 mm one on the driest store leaves it where it was): the low is
  kept in `Rivers.low`, following the soil down and never up, and starts again from the soil from
  1 December to 1 May. The browning eases in over the three weeks from 1 May, holds to 10 November
  and eases out over the three weeks after (`DRY_WINDOW`, design values), so no midnight steps it
  (under 0.002 an hour). The autumn's colours take each crown over as they reach it, the lowlands
  from 24 October (a face turns within ten days of its crown's day, a few more by its draw, so by
  10 November), the heights a week or ten days earlier: a browned wood passes to them browned, not
  green. Each crown fades toward a dry olive-brown (`drought`, a
  design value) by the dryness times its tree's exposure (`exposureOf` in
  `src/render/tree-species.ts`, held in its season code): all of it at 200 m and under, none at
  1000 m and over (`LOW`); in a wood all of it on a face whose normal points half south or more (a
  30° slope turned due south, `SOUTH`) and a third on level ground and north faces (`SHELTERED`);
  out of the woods all of it at its height. An olive, made for dry summers, shows a third of it
  wherever it stands (`SHELTERED`); a poplar or a willow drinks from its stream: none. The drought
  tints the fresh and summer green and an evergreen's needles; the blossom and the autumn colours
  stand over it.
- **The site shapes.** A tree's ground and the trees round it shape its crown
  (`src/render/tree-shape.ts`, read by `siteAt` in `src/render/tree-species.ts`, so a tree looks the
  same from any tile; a mirror reads its tree's site and leans the mirrored way). On ground steeper
  than 30% (its 20 m square's rise over run) it leans downhill, the more the steeper, all of its 4°
  (`LEAN` in `src/render/trees.ts`) from 100% (`STEEP`). Near the treeline, from 1450 m, past the
  top of the beech's belt, to 1650 m (`HIGH`), and on a crest, its 20 m square's middle standing 2 m
  to 6 m over the ground round it (`CREST`: the square's four corners over the twelve round them),
  its crown stands flatter and wider, at the most 35% lower and 25% wider (`FLATTEN`), its tree's
  height kept, and leans downwind of the tramontana, toward the south-west (`DOWNWIND`), by as much.
  A wood's living tree whose neighbours within 14 m (`EDGE`) leave open half its round or more
  stands at the wood's edge and leans 4° out to the middle of the gap; a snag, a tree out of the
  woods and one with no neighbour at all do not. The leans add to the seed's (up to 4° its own way)
  and the total holds within 4°; the sight lines' crowns (`inCrown`) take the same shapes. An olive
  takes none. On tiles 0_0, by Monzone, and −2_4 70–79% of the trees lean downhill, 19–25% stand
  flatter (1–5% flattest) and 1.4–2.3% lean out of an edge; no tree there stands over 1450 m.
- **The wind** bends the crowns, from 2 m/s at the focus (`windAt` there, one wind for every tree).
  Each vertex moves by its height in the crown (the models' `bend` weight: 0 up to the crown's base,
  1 at its top; the stem and an old tree's forks are broken there, so no face of the wood under the
  crown reaches up into it), so a crown shears and the trunk under it stays: its top 0.03 m for each
  m/s over 2, up to 0.6 m from 22 m/s (`SWAY`, design values), twice that at a gust's peak in a full
  crosswind. A windy day's 11 m/s on low ground bends a top 0.27 m; the 27.5 m/s on exposed crests
  the whole 0.6 m. An evergreen (a conifer, a pine, an olive) bends half as far, a bare deciduous
  tree's branches half as far again (`BENDS`, design values); a marcescent oak in its dead leaves
  bends as in leaf, and a snag, a dead stem with nothing to catch the wind, stands still. Each
  vertex moves in whole texels of its own along the screen's right, the settled pixel look, and the
  crowns lean downwind on the screen by half the amplitude in a full crosswind (`LEAN`). The gusts,
  two sines locked to the time wrap (`GUSTS`), roll downwind as a front: their phase runs with each
  tree's place along the wind, the first gust's wavelength 40 m, so the front crosses the woods at
  10.8 m/s whatever the wind, and each tree meets it up to 0.6 rad of the first gust early or late
  (about 3.8 m of the front, `GUST_FRONT`, design values), so neighbours are not in step. As the
  wind turns, the front swings round the player, not round the map's origin (`rollGusts`): the tree
  where the player stands keeps its gust, and those on screen drift by at most 2.5 rad/s for each
  100 m from it as a breeze turns about at sunrise or sunset (turned round the origin, a tree 11 km
  from it would race through 170 rad/s and flicker). The shadows and the sight lines keep each
  crown's rest pose.
- **The sound.** The wind and the rain sound in the crowns in leaf: round the ears, a wood's
  evergreen share (a conifer wood all of it, a mixed one its conifers') and its broadleaf share as far
  in leaf as the broadleaf at the ears' height is over its draws (`leafShare`), so a bare wood stops
  rustling ([audio.md](audio.md)).
- **Falling leaves** (the graphics switch Ambient life, on from Medium;
  [architecture.md](architecture.md), `DrawEffects`): within 40 m of the player each tree of a kind
  that drops its leaves (`SEASONAL`) gives them off from its colouring day, the 23 days `COLOURING`
  puts before its fall as its own draw meets them (`since` on `season.colour`), to its fall day,
  rising straight from 0.015 a second to 0.1, and a marcescent oak in its dead leaves a tenth of
  that mean from its fall to its leaf-out (`leafRate` in `src/render/ambient-life/leaves.ts`); each
  m/s of wind adds a quarter more at the peak of a gust rolling down the wind, of the crowns' first
  gust's length and pace (40 m) but not in step with it. Each falls in its crown's autumn colour,
  or the oaks' tan (`oakDead`), drifting at 0.6 of the wind, and lies 3 s on the ground where it
  comes down; one the wind carries out of view, 90 m from the player, shrinks away in the air. The
  floor's litter is the woods' own (`litter`): the leaves gather in no pile. Conifers, pines,
  olives and snags give off none.
- **The fit.** The constants rest on MeteoSwiss's phenology network, 1991–2020 (CC BY 4.0), each
  number checked again from its station files: 138 stations' beech leaf-out (101.8 days + 2.22 a 100
  m), the chestnut 6 days behind it (the median of 1,081 station-years, 1991–2025), the daily-mean
  normal at leaf-out falling 2.4–2.9 °C a km of height, and beech's leaf fall 0.93 ± 0.21 days
  earlier a 100 m (1.22 south of the Alps). The leaf-fall rule is a design value between them: 1.2
  days a 100 m, and at 300 m 14 November against the 9 November of Ticino's beech and the 8 November
  of its chestnut (1991–2025), where the game's autumn runs about 1 °C warmer. Slovenia's network
  (2.6 days a 100 m for the first leaves, 1.9 for the leaves' colouring, Čufar et al. 2012), the
  Pyrenees' (Dantec et al. 2014) and the Western Carpathians' (2.21 in spring, Škvareninová et al.
  2024) bound the gradients; a downy-oak and hop-hornbeam wood on the Slovenian karst (Gričar et al.
  2020) and Kulfan et al. (2018: the Turkey oak about two weeks after the other oaks) the oaks' lag.
  The colouring and the flowering rest on the same network's station files (1991–2020, stations with
  10 years or more): colouring 23.2 days before the leaf fall for Ticino's beech (205 station-years;
  21.9 over all 3,161 Swiss ones, the chestnut's 17.2–20.6), with no height trend, and the game's
  colouring within each fit's spread of its stations at every height they stand at: the beech's
  290.8 − 1.09 days a 100 m (133 stations, 9.1 days, 200–1440 m) and the chestnut's 290.7 − 0.04
  (41 stations, 7.4 days, 200–1000 m); the chestnut's full flowering 49 days after its leaf-out
  (Ticino's median, 198 station-years), within 10.5 days of its fit, 160.2 + 2.07 days a 100 m (41
  stations, 200–1000 m; `src/sim/sky/__tests__/leaves.test.ts`). The fresh green, the blossom's and
  the autumn's colours, the turning's and the blossom's days by face and the draw are design values.
  No open Italian series pairs these dates with height.

## How it sounds

The audio director reads the clock, the weather at the ears and the lightning; the sounds and their
levels are in [audio.md](audio.md).

- **Rain** is a bed outside from 0.1 mm/h, louder as it falls harder; inside a car it is the bed
  through the cabin plus the drumming on the roof.
- **Thunder** waits until its sound reaches the ears, at 340.4 m/s: a crack and a boom near, a low
  rumble far. At most two roll at once.
- **Wind** blows as much harder as the weather's low-ground wind (tuned on 3 m/s, a cloudy
  day's), in its gusts, and rises with the ears' height above the sea, from 18 m.
- **Birds** sing by the sun, a dawn chorus before sunrise and a last round at dusk, and fall quiet
  in rain; the tawny owl calls once it is dark. **Crickets** sing where the air at the ears is 10 °C
  or warmer and dry.
- **Bells** strike the game clock's hours, hours only, from 07:00 to 21:00: silent from 22:00 to
  07:00, as Tuscany's parishes keep the night.
- **Snow** hushes the valley, and steps crunch on it.
- **The night** is quieter: the stillest background falls from 35 dB(A) by day to 28 at night.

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
  ([Calibration](#calibration)).
- `weather.test.ts`: the regimes' words and targets, the requests (Settle laying the season's snow
  line), easing, the stopped clock's new day, wetting and drying, drizzle, the snow line and
  meltwater, snow lower on north faces and none on steep ones (which take the rain), the season's
  snow lasting within `SNOW_REACH` over the top, fog, the cloud bases, wind, the storm cell and
  lightning, and the readout; `underfoot.test.ts`: a wheel on a north face near
  Monzone takes the snow it holds where level ground lies bare.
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
  `flow.test.ts` (the drought's threshold on the 30 summers' soil lows, its hold through a shower, its eased edges and the 30 years' browning), `trees.test.ts` (each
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
- **One wetness and one snow line** for the whole map: tunnels and bridges get wet and white too.
- **The season's snow line** counts snow seen at least once in a half-month, so it sits lower than
  the snow lying on a given day, and 2015–2025 was a poor decade (a long-term mean puts the lines
  100–200 m lower). It is the one place-fitted table, moved to other latitudes by the 0 °C line
  alone; late April's line, May's and October's are extrapolated.
- **One aspect all winter**: MODIS measures −850 m a unit of north in December and January and
  about 0 in March, the game −440 all year, and a fresh snowfall lies 440 m lower on north faces at
  once. A road takes the level line across a slope that holds snow lower or higher.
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
  (the rivers stay where they are, [water.md](water.md#the-rivers-flow)): a jump back, or into
  another year, starts it again from the soil as it stands, so a jump into the middle of a drought
  shows the soil's level then, not the dry weeks the jump skipped; a jump forward within the year
  keeps the low it had. The low runs from May to the end of November, wider than the
  June–September one the threshold is set on, so one summer in thirty shows a hair of browning
  (under 0.01) beside the two that dip under it. An evergreen's browning, which no autumn colour
  covers, fades out over the three weeks from 10 November.
- **Storms on smaller maps.** The storm cell is placed by the player, so a smaller map drops more bolts
  off its edges; the bolt rates above are the shipped map's.
- **Lightning needs a player**; without one the cell does not move and nothing flashes.
- **The readout's temperature** is at the ground under the player: on a bridge that is the ground
  below, a few metres off.
- **The readout's words are English**, beside the HUD's Italian score labels.
