# The climate model and national odds

## Plausible weather, not a station's

The weather is drawn at random to look and play plausibly for the map's latitude, heights and
season, not to match the map's own stations: in the user's words, "we are making a game, not a
simulation". A gap to a station, a region or a given year is not a fault to fix, so the climate
stays national:

- **Same latitude, same climate.** The place enters only through its latitude and heights, so two
  maps at one latitude share a climate apart from height: Lunigiana (44.16 N) and Cesena (44.14 N)
  get the same odds. A region's own weather is left out: the Po plain's and the Adriatic's colder,
  drier and foggier winters and the Bora, a Tyrrhenian valley's milder winter, an inland Apennine
  basin's colder one. A station's January mean can sit 1–2 °C off the national fit (Bologna Borgo
  Panigale, 49 m: 3.3 °C against the model's 5.3; Pontremoli depuratore, 290 m: 5.5 against 4.5),
  and the Ligurian Riviera's up to 5 °C over it.
- **One day for the whole map.** One plan serves every height, so a summit gets the valley's wet
  days, with more falling on them ([More precipitation higher up](#more-precipitation-higher-up)).
- **National rows.** Fog is counted at lowland airports and taken by latitude, so a northern coast
  gets the plain's fog and a southern basin little; strong wind is one lowland row for every
  latitude, as exposure sets it more than latitude ([The national odds](#the-national-odds)).
- **Design values where no licensed source counts.** The thunder days, the overcast days beyond the
  rain days and a wet day's total by its class are design values ([The national
  odds](#the-national-odds), [The day plan](day-plan.md#the-day-plan)). A wet day's total is the
  same at every latitude and month, so a month's rain follows its rain days and classes.
- **Snow held to bands.** The snowfall and the snow cover are held within a band of their targets
  rather than fitted to stations ([Snow](calibration.md#snow)): the Apennines' at about two thirds of
  Capozzi et al.'s, the Po plain's a little over today's.

## The climate model

`src/sim/sky/climate.ts` holds Italy's climate as a small national model: the temperature normals
each month from the latitude, how they fall with height, the day's cycle, the day-to-day air mass,
the share of precipitation that falls as snow, and how much more falls higher up. The place enters
only through `place().lat` and the height asked about. Every number comes from a source in the
[record](calibration.md#the-climate-sources-record) or is labelled a design value.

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
  each day's maximum less its minimum on the low ground is 0.97–1.03 of SCIA's range, month by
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
   [record](calibration.md#the-climate-sources-record)).
2. **The day's warmth** (`dayWarmth`): a wet day runs `WET_OFFSET` warmer than the normal, +0.5 °C
   in January, November and December (rain off the sea), 0 in February, −0.5 in March and October,
   −1 in April and September, −1.5 in May and August and −2 in June and July (storm outflow), each
   month's mean, taken between the months' middles as the odds are; a dry day runs
   f·offset/(1 − f) the other way, f the day's rain-day chance, so each day's mean stays on the
   normal. Design values, rounded from ERA5.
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

The day plan sets how much a wet day brings at sea level ([The day plan](day-plan.md#the-day-plan)). Over 30
simulated years a wet day brings 10.6–10.9 mm on average at sea level, inside SCIA's band normals
of about 8–16 mm a wet day, and a year 798 mm at 38 N, 874 at 42 N and 959 at 45.5 N.

## The national odds

`src/sim/sky/odds.ts` holds Italy's weather as odds: the chance that a day brings each event, from
tables by calendar month. `oddsAt(t, lat, z)` gives them for the Rome day at `t` at latitude `lat`,
snowfall at `z`; the day plan draws from the same rows and the dev menu shows them, so each number
has one home. The rows that vary with latitude are tables at a few anchor latitudes, taken straight
between them and held beyond the outermost (`atLatitude`).

| Row (`DayOdds`) | What a day counts | From |
|---|---|---|
| `rain` | at least 1 mm | SCIA 1991–2020 rain days at the stations at or below 500 m, five bands, anchors 38.0, 40.1, 41.7, 43.7 and 45.5 N (`RAIN_DAYS`) |
| `heavy`, `rainstorm` | at least 10 mm, at least 20 mm | the rain day's chance × ISPRA's national share of rain days reaching 10 and 20 mm (`HEAVY_SHARE`, `RAINSTORM_SHARE`): medians over 577 stations, 1991–2020, national constants, as the latitudes differ by less than the sites |
| `thunder` | a thunderstorm | 40 a year (`THUNDER_YEAR`, a design value, the user's choice) shared over the months by the Aeronautica Militare's share of observations with cumulonimbus at its lowland airports, four bands, anchors 38.47, 40.98, 43.5 and 45.47 N (`THUNDER_SHAPE`); never more than the rain days |
| `snow` | at least 1 mm of water as snow at `z` | worked out from the temperature model, not a table (below) |
| `fog` | fog on the low ground (mostly a morning's) | the Aeronautica Militare's fog days (visibility under 1 km), lowland airports, four bands, anchors 38.3, 40.9, 43.3 and 45.4 N (`FOG_DAYS`) |
| `clear` | clear-ish: at most 4/8 of cloud at 06 and 18 UTC | the Aeronautica Militare's share of such days, the same airports and bands (`CLEAR_SHARE`, climate.ts) |
| `overcast` | at least 7/8 at 06 and 18 UTC, the sky seen (a fog is its own row) | the rain days plus `OVERCAST_DRY`, 0.08 from October to March and 0.02 from April to September (`OVERCAST_DRY`, climate.ts): a design value, as no licensed national count exists |
| `windy` | a wind over 20 knots on the low ground | 2 (`WINDY_DAY`, a design value: a one-day gale blows over 20 knots at about 2 of the 4 synoptic hours) × the Aeronautica Militare's share of observations over 20 knots, the mean of its four lowland groups (`STRONG_WIND`): one national row, as exposure sets it more than latitude |

- **Thunder.** No licensed source counts Italy's thunder days, so the total is a design value: most
  of Europe's lowlands have 20–40 a year and northern Italy's mountains over 60 (Morgenstern et al.
  2023). The shape moves with latitude: the north's storms peak in July over land, the south's from
  October to January off the sea, as lightning shows (Anderson and Klugmann 2014). Where a day's
  share would outnumber its rain days it is capped (from mid-June to the end of August at 38–40 N,
  from late June to mid- or late August at 42–44 N, through July at 45.5 N), so a year gets 38.2 at
  38 N, 38.3 at 42 N and 39.3 at 45.5 N.
- **Snowfall** is a rain day whose air while it falls is under the phase rule's half point: the
  day's mean normal at `z`, the wet day's offset, the air mass as a Gaussian of 2.5 °C widened by
  the hour's swing under a full cover (`RAIN_SWING`, 0.17 of the range; 0.14–0.18 measured), and
  each event's own air and cooling at its usual rate: a thunderstorm, frontal rain or, from December
  to March with the air mass 1.5 °C or more under the normal, a cold front. It leaves out how much
  of a day's water is snow, so it reads the weather's own snowfall days within about a third
  (`calibration.long-test.ts` holds ×0.7–1.4).

At 42 N, each month's mean of its days' odds (the year in days; snowfall at sea level and 1000 m):

| Per day | Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec | Days a year |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Rain | 0.254 | 0.260 | 0.246 | 0.253 | 0.211 | 0.141 | 0.095 | 0.105 | 0.213 | 0.231 | 0.299 | 0.291 | 79 |
| Heavy rain | 0.071 | 0.070 | 0.076 | 0.073 | 0.063 | 0.045 | 0.029 | 0.035 | 0.081 | 0.086 | 0.117 | 0.096 | 26 |
| Rainstorm | 0.028 | 0.026 | 0.027 | 0.025 | 0.023 | 0.017 | 0.010 | 0.016 | 0.036 | 0.039 | 0.054 | 0.035 | 10 |
| Thunder | 0.064 | 0.080 | 0.085 | 0.099 | 0.105 | 0.116 | 0.095 | 0.103 | 0.145 | 0.150 | 0.124 | 0.092 | 38 |
| Fog | 0.149 | 0.108 | 0.090 | 0.068 | 0.059 | 0.033 | 0.021 | 0.034 | 0.051 | 0.107 | 0.126 | 0.138 | 30 |
| Clear-ish | 0.476 | 0.485 | 0.475 | 0.442 | 0.527 | 0.644 | 0.783 | 0.764 | 0.648 | 0.541 | 0.482 | 0.482 | 206 |
| Overcast | 0.334 | 0.340 | 0.326 | 0.273 | 0.231 | 0.161 | 0.115 | 0.125 | 0.233 | 0.311 | 0.379 | 0.371 | 97 |
| Windy | 0.061 | 0.057 | 0.059 | 0.048 | 0.023 | 0.019 | 0.015 | 0.012 | 0.017 | 0.028 | 0.044 | 0.061 | 13 |
| Snowfall, 0 m | 0.017 | 0.017 | 0.005 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0.008 | 1.5 |
| Snowfall, 1000 m | 0.077 | 0.085 | 0.064 | 0.018 | 0.001 | 0 | 0 | 0 | 0 | 0 | 0.010 | 0.070 | 9.8 |

Latitude moves the year round. In January 38 N has 9.2 rain days, 3.5 thunder days and 0.9 fog
days, 45.5 N 5.4, 0.2 and 14.4; in July 38 N has 1.2 rain days and a 0.90 clear-ish share, 45.5 N
6.7 and 0.63. The shipped map (44.16 N) gets 88 rain days, 38 thunder days, 43 fog days, 13
strong-wind days and 5.7 snowfall days at sea level a year from the table.

### Day by day

A day takes each monthly table straight between the months' middles, as the temperature does
([Temperature](#temperature-with-latitude-height-and-month)), so no chance steps on the 1st: the
largest change from one day to the next is 0.007 (fog at 45.5 N at the start of February).

- **Each month keeps its count.** The tables hold a month's mean, and a straight line through the
  means would flatten each month that stands above or below its neighbours (January's fog at
  45.5 N by a day). So the values at the middles are solved to keep the means (`midMonths`,
  odds.ts): a month's mean is an eighth of the middle before it, three quarters of its own and
  an eighth of the one after. A peak month peaks higher at its middle, and each month's days still
  come out at the table: the plan's 300 years and the calibration count them against each month's
  mean of the days' odds (`monthOdds` in the tests).
- **Held at 0.** A middle solved under 0 is held there: only January's thunder at 45.5 N, which
  then comes to 0.2 days rather than 0.13.
- **The plan's seasons**, the cold fronts that make snowfall more likely from December to March
  among them, come and go between the months' middles too
  ([The day plan](day-plan.md#the-day-plan)), so the snowfall row moves day by day as well.
