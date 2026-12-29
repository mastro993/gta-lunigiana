# Clock, calendar, place, sun and moon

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
  ([The HUD and the dev menu](look.md#the-hud-and-the-dev-menu)).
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
- **Kind of day**: `src/sim/sky/holidays.ts` (`kindOfDay`) tells a working day, a Saturday and a
  holiday (a Sunday, Easter Monday or one of Italy's national holidays) apart, for the traffic and
  the people out ([gameplay.md](../gameplay/population-traffic.md)); the map build reads the
  calendar, never the holidays.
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
  heightmap joined from the tiles holds 0 ([map.md](../map/pipeline.md)). `src/sim/map/global.ts` calls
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
  ([Wind](air.md#wind), [audio.md](../audio/hearing.md#masking-and-proximity)): the earlier parts blow as they did
  before that part, and no later part moves the wind.
- **Why a plane.** The night's drainage breeze blows down the map's slope and the day's breeze up
  it; on a coastal plain the plane's fall is roughly the land and sea breeze. The earlier,
  Lunigiana-only weather took the Lucido's axis (2.5 rad) by hand.
- **A part moves it.** The place is fitted over every listed tile, so a part that joins the map
  moves it for the parts already there ([Adding a part](../map/adding-a-part.md)), and
  `REFERENCE_PLACE` follows the shipped map. A part's low ground lowers the floor, and its high
  ground tilts the plane toward it: the low-ground fog and the cloud base count from the floor,
  while the wind's growth with height and the audio's wind law count from the sea (above), and the
  air's temperature and the rain follow the height above sea level, so none of those three moves.
  The snow line moves only with the map's top and with its floor, the lowest listed ground less 50 m
  ([The ground](ground.md#the-ground-wetness-snow-and-meltwater)); the map's top may stand beyond the play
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
  settled rule of [render.md](../standards/render.md). Which walls are lit depends only on the date,
  the hour and the place: the home view looks south-east, so a morning sun shines toward the
  camera, and a turn shows the other side of the same light.
