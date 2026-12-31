# Day plan and regimes

## The day plan

At each Rome midnight the weather draws the day ahead from the odds at the map's latitude
(`src/sim/sky/plan.ts`), saved as `Weather.plan`; which regime the weather moves toward at each
moment is then a pure function of the plan and the time (`regimeAt`).

- **When.** A day is drawn when the clock reaches a new Rome day, in play at midnight or by a clock
  jump, and then the whole of it: a day entered at 09:00, 16:00 or 20:00 is the day entered at
  midnight. A new game's first step draws its first day, after its calm start.
- **From what.** A day's 18 numbers come from the weather seed and the day alone: a SplitMix32
  sequence (the golden-ratio step and murmur3's finaliser) from the seed and the day hashed
  together. The seed is `WeatherRng`'s first state, `(seed ^ 0x9e3779b9) >>> 0`, kept in
  `Weather.seed`; the plan never draws from `WeatherRng` itself, so the same seed plans the same
  days whatever the storms drew, and another seed plans others.
- **Wet or dry.** A two-state Markov chain keeps both the month's rain days and how they follow each
  other: after a wet day the next is wet with p11 (`WET_PERSISTENCE`, a national design value: 0.5
  from October to March, 0.45 in April, May and September, 0.4 in June and August, 0.3 in July,
  each month's mean, taken between the months' middles as the odds are), after a dry day with
  p01 = f(1 − p11)/(1 − f), f the day's rain-day chance, so the long run holds f. A jump of n days
  uses the exact n-step chain, P(wet | wet) = f + (1 − f)·λⁿ and P(wet | dry) = f·(1 − λⁿ) with
  λ = p11 − p01, and the air mass's 0.8ⁿ, so a long jump forgets yesterday. A day with
  none known before it (a new game's first, or a jump back) takes the chain's long run: wet at f,
  the air mass at its full spread.
- **A wet day's event.** A thunderstorm with the odds' thunder over rain days, capped at 1;
  otherwise, from December to March with the day's air mass at −1.5 °C or colder
  (`COLD_OUTBREAK`), a cold front (the snow regime); else frontal rain. Snow is not drawn: what
  falls is snow where the air at that height is cold enough.
- **The seasons** of the plan's rules (the cold fronts from December to March, the afternoon
  thunderstorms from March to September, the all-day stratus from November to February) come and
  go between the months' middles as the odds do (`inSeason`): a rule holds fully from the middle
  of its first month to the middle of its last, on half the days it could on the 1st of its first
  month and of the month after its last, and on none from the middle of that month on, so it keeps
  its length and nothing switches on the 1st. One of a day's numbers draws whether a cold air mass
  comes as a cold front at the season's edges; a thunderstorm grows over land there with the
  chance the season stands at.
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
  clear-ish sky a radiation-fog morning ([Fog](air.md#fog)); under a cloudy or overcast one a low stratus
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
([The day plan](#the-day-plan)), and the [calibration](calibration.md#calibration) checks what the regimes then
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

- **Wind**: at 10 m on low ground, up to 98 m a.s.l. ([Wind](air.md#wind)). Toward the north-east is
  a south-westerly off the sea,
  which brings the rain; toward the south-west a cold northerly or north-easterly. The breeze blows
  up the map's slope while the sun is up and down it at night, along
  `place().downslope`. A windy day's 11 m/s (21.4 knots) blows over the 20 knots the odds count,
  with gusts to 19.8 m/s on the low ground and a 27.5 m/s mean on exposed crests.
- **Precipitation** is at sea level; `orographic` scales it with height. A wet day's plan sets its
  own rate while its rain falls (`plan.precip`); the wet regimes' rates are about the plan's mean
  rates, 1.8 mm/h for rain, 4.7 for a thunderstorm and 1.6 for a cold front, and serve a regime the
  dev menu forces. Overcast's 0.03 mm/h is a drizzle that slowly wets the roads
  ([The ground](ground.md#the-ground-wetness-snow-and-meltwater)).
- **Anomaly** is the regime's own departure from the day's air
  ([The air mass](climate.md#the-air-mass-and-the-days-warmth)).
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
  under the season's snow line ([The season's snow line](ground.md#the-seasons-snow-line): at 08:00 on the
  shipped map 1421 m on 15 November, 844 m on 15 December, 880 m on 15 January, 1128 m on 15
  February, 1241 m on 15 March and 1632 m on 15 April; from 11 May to 15 October it stands too
  high for any face of the map to hold snow, and on `DEFAULT_START`'s 22 October at 2226 m it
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
