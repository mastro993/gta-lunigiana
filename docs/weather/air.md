# Fog, wind, lightning and their sound

## Fog

`fogLayers` gives two layers over the map, the low ground's fog up to `valleyTop` at
`valleyDensity` and the cloud down to `cloudBase` at `cloudDensity`, both counted from the map's
floor; `fogAt(z)` blends each in over 50 m of height.

- **Radiation fog** fills the low ground up to 150 m over the floor (`FOG_TOP`) on the mornings the
  day's plan brings it ([The day plan](day-plan.md#the-day-plan)), while the sky stays clear (cloud under 0.25,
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
  the fog and the cloud base still count from the floor ([The map's place](clock-sun.md#the-maps-place)). On a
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
  area's edge, or on a map smaller than the shipped one's valleys (Cesena's is 29 × 34 km), sees
  bolts dropped and cloud flashes off
  it; in the shipped map's valleys almost none are.
- **The event.** Each flash is a `Lightning` event: where, whether it is a bolt, its `power`
  (0.3–1), a `seed` for the bolt's shape and the thunder, and the step. The renderer draws it
  ([What it looks like](look.md#what-it-looks-like)) and the audio thunders it
  ([How it sounds](#how-it-sounds)). It needs a player: without one the cell stands still and
  nothing flashes.
- The cell's and the lightning's draws come from `WeatherRng`, the weather's own saved random
  stream, so the weather never changes traffic, people or animals; the day plan draws from
  the weather seed and the day alone, so a storm never changes the days that follow.

## How it sounds

The audio director reads the clock, the weather at the ears, the lightning and what the rivers
carry; the sounds and their levels are in [audio.md](../audio.md).

- **Rain** is a bed outside from 0.1 mm/h, louder as it falls harder; inside a car it is the bed
  through the cabin plus the drumming on the roof.
- **Thunder** waits until its sound reaches the ears, at 340.4 m/s: a crack and a boom near, a low
  rumble far. At most two roll at once.
- **Wind** blows as much harder as the weather's low-ground wind (tuned on 3 m/s, a cloudy
  day's), in its gusts, and rises with the ears' height above the sea, from 18 m.
- **Birds** sing by the sun, a dawn chorus before sunrise and a last round at dusk, and fall quiet
  in rain; the tawny owl calls once it is dark. **Crickets** sing from dusk to dawn, July to early
  November, where the air at the ears is 10 °C or warmer and dry. **Cicadas** sing in the woods and
  olive groves from June to mid-September, in air of 23 °C or more in the sun, dry and still,
  thinning from 500 m up to none at 700 m
  ([Cicadas](../audio/day-night-weather.md#cicadas)).
- **Bells** strike the game clock's hours, hours only, from 07:00 to 21:00: silent from 22:00 to
  07:00, as Tuscany's parishes keep the night.
- **Rivers** roar after heavy rain and quieten in a dry summer, as what they carry rises and falls
  ([A spate's loudness](../audio/propagation.md#a-spates-loudness)).
- **Snow** hushes the valley, and steps crunch on it.
- **The night** is quieter: the stillest background falls from 35 dB(A) by day to 28 at night.
