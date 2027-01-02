# What the weather looks like

## The HUD and the dev menu

The HUD shows the time and the weather where the player stands; the dev-only debug menu sets them
and shows the odds behind them. The layout and the store are in
[architecture.md](../architecture/hud.md).

- **The clock**: Rome's wall-clock time as a 24-hour "HH:MM", the minutes cut as a clock cuts them
  (`clockText`, `src/hud/clock.ts`), in the minimap's top-right corner.
- **The readout**: an icon and the air's temperature where the player stands, a raindrop cloud and
  "9°" (`weatherReadout`), in the minimap's top-left corner: `conditionsAt` at the player's ground
  height, rounded to the whole degree, and the word from `describeWeather`
  (`src/sim/sky/readout.ts`), what a person standing there sees rather than the regime the weather
  moves toward. It takes the first that applies:
  1. Storm: storm activity 0.3 or more and 0.5 mm/h or more falling.
  2. Snow, Sleet or Rain, from 0.2 mm/h falling: Snow when 70 % of it or more is snow, Sleet over
     30 %, else Rain.
  3. Fog: fog 0.5 or more around the player.
  4. Drizzle (Snow when it is snow), from 0.02 mm/h.
  5. Windy: a low-ground wind of 7 m/s or more.
  6. The cover: Clear under 0.2, Fair under 0.5, Cloudy under 0.85, else Overcast.

  The icon is the sun for Clear and Fair, the moon once the sun has set, a cloud for Cloudy, Overcast
  and Fog, a cloud with rain for Drizzle, Rain and Storm, and a snowflake for Snow and Sleet. None
  shows the wind, so a Windy sky shows its cover's icon. The icon's label names the word in Italian
  for screen readers, as the Aeronautica Militare's and the regional ARPA services' symbol legends
  do: Sereno (Clear), Poco nuvoloso (Fair), Nuvoloso (Cloudy), Coperto (Overcast), Nebbia (Fog),
  Pioviggine (Drizzle), Pioggia (Rain), Pioggia e neve (Sleet), Neve (Snow), Temporale (Storm) and
  Ventoso (Windy). On `DEFAULT_START`'s 22 October a new game at the spawn reads the sun, "8°"
  (8.3 °C) and "08:00", before the anomaly eases toward the day's air mass.
- **The debug menu** (P, dev builds) has a Time and a Weather area above the handling.
  - Time: the rate (Stopped, Normal at 1 min/s, ×10, ×60 game seconds a step), the time of day, the
    date, sunrise and sunset buttons from `sunTimes`, and the sun and the moon over `place()`.
  - Weather: Auto (left to the day's plan: "each day is drawn from its odds with the weather
    seed, and its plan sets the regime hour by hour") and one button per regime; "Settle
    now", which in Auto sends one request, `{ regime: null, settle: true }`, handing the weather
    back to the day's plan and settling on its regime; and readouts of the regime ("Cloudy, next
    change in 4 h 14 min": until the plan takes over, then until its next change that day, else
    midnight; "Rain, held" when forced), the air, the ground, the snow line, the wind, the sky and
    the weather seed, the 32-bit state in hex (`?seed=1` reads 0x9e3779b8).
  - Odds (*day month*): Rome's date, the day a plan belongs to, with a line naming the map's
    latitude, then one row per `DayOdds` field from `oddsAt` at the map's latitude, snowfall
    at the player's ground height (the map's floor before there is a player): Rain "…, 1 mm or
    more", Heavy rain "…, 10 mm or more", Rainstorm "…, 20 mm or more", Thunder, Snowfall "… at
    209 m", Fog "…, on the low ground", Clear-ish "…, 4/8 cloud or less", Overcast "…, rain days
    included", Windy "…, over 20 knots". A chance reads whole from 10 %, to a tenth under it,
    "< 0.1 %" when above 0 but too small to show, "0 %" only at 0. On 23 October 2026 at the spawn
    (209 m) the rows read 28 %, 11 %, 4.9 %, 10 %, < 0.1 %, 17 %, 50 %, 37 % and 3.1 %; on
    15 January 22 %, 6.0 %, 2.4 %, 2.2 %, 6.4 %, 31 %, 44 %, 30 % and 6.2 %. They move day by day
    ([The national odds](climate.md#the-national-odds)).

  The time and the weather set there are not kept across loads (the handling knobs are). In dev,
  `gta.sky` is the same store, for scripts.

## What it looks like

The renderer reads the clock, the weather and the lightning each frame and draws them with the same
sim functions; how the sky host, the materials and the post pass fit in the frame is in
[architecture.md](../architecture/render-schedule.md), the settled look it keeps in
[render.md](../standards/render.md).

### Light

One key light, the sun, or the moon once the sun is under −4° (fully by −8°, × its lit
fraction^1.5), so the number of lights and every shader stay the same (`src/render/sky/light.ts`). A
clear sky with the sun 50.4° up gives exactly the game's settled daytime look; a lower sun is redder
and weaker, and the sky's light follows the sun's elevation from noon down through the low sun, the
blue hour and the night. Shadows are cast from at least 20° up (a lower light breaks a shadow's edge
into dashes on walls), and the light's aim moves in 0.75° steps, every 3–4 real seconds, so shadow
edges do not crawl. Where a hill hides the sun the valley loses its direct light, by the sun's true
elevation: Monzone station on a clear 21 December is in shade until about 10:00 and again from 14:00.

### Night

**Night** stays readable: the exposure adapts part of the way, from 1 to at most 4, and dark
texels move toward a scotopic blue (from the sun 3° up to 9° under), while lamps, lit windows and
what they light keep their colour.

### Golden hour and distance haze

**Golden hour and distance haze** (graphics switches, on from Medium up;
[architecture.md](../architecture/render-post.md#post-pass)). With the sun under 15° the whole frame warms, most
from 6° down to 2°, and from the horizon to 10° under it turns bluer, most from 3° to 6° under,
lamps and lit windows keeping their colour; on a winter day that warms the morning until about
10:00 and the afternoon from about 14:30. Clouds thin it by the share of sunlight they let
through, so an overcast sky keeps the plain light. Ground lying far behind a crest fades toward
the sky's colour, so ridges stand in paler layers, warm ones with the sun low.

### Weather

An overcast sky dims and greys the light and casts no shadows, and by day the eye adapts to it, so
an overcast noon reads as a grey day and not as dusk
([Lights](../architecture/render-sky.md#lights)); rain greys and dims it further, a thunderstorm
darkens it more and turns the lamps on. Clouds cast shadows straight down, locked to the world and
drifting at 2.5 × the wind; the shaded share of the ground equals the cloud cover, so
a cloudy sky keeps sunny gaps. At night the weather dims the sky's light only 0.15 as much, as low
cloud glows with the valley's lights.

### Fog

**Fog** is drawn in the post pass from `fogLayers`, at most 0.6 at the focus (the player and the
road stay readable) up to 0.92 for ground 400 m deeper, and thinner around the player. From a
slope the low ground's fog reads as a white sea; it is lit mostly by the sky, so it turns warm
only with the sun low (blue/red 0.70 with the sun 6° up, 0.92 at 10.7°). Rain and snow add a haze.
At High and Ultra (the Sun shafts switch, with Shadows on) the fog that trunks, houses and ridges
shade from the sun darkens, so they leave dark streaks in it along the sun's direction: up to
17/255 in the woods by Aulla on a fog morning at 09:30. Fog the sun reaches keeps its colour.

### The ground

Snow lies above the sim's ragged edge, lower on the terrain's north faces, on faces flatter than the
bare-rock cliffs, in a clumpy, world-locked stipple, with roads keeping 0.6 of it and crowns flecked
on their sides. Wet ground darkens (up to 0.4 of its albedo, walls less), flat roads, squares and
car parks gather puddles (about 11 % of them fully wet) that mirror the sky, and rain rings the
rivers. Wetness and meltwater follow `groundAt`. The wind bends the crowns ([The woods'
leaves](leaves.md)).

### Shine

**Shine** (a graphics switch, on from Medium up;
[architecture.md](../architecture/render-surface.md#surface-weather)). A road or a paved square
shines by how wet it is, and not where
snow lies: street lamps and headlights mirror in it as streaks drawn out toward the camera. The
sun and the moon do not, as they would light a whole road at once. The asphalt's grain breaks a
glint into scattered texels, and a puddle mirrors it whole. With Reflections on (High and Ultra), a
wet road or square also mirrors the people, the cars, the house fronts and the lit windows over it, the
puddles by 0.45 and the wet asphalt between them by up to 0.16. Water sparkles under the sun and the
moon ([water.md](../water/look.md)), and the sun glints on the vehicles' bodies, but not on
the trains', and by day in the windows' glass.

### Rain and snow

**Rain and snow** fall as 2-texel streaks (each two lines side by side, as a WebGL line is one texel
wide) and 2–4-texel flakes over the whole view, slanted by the
wind: 0.6 streaks per m² of the view at 10 mm/h, growing as the rate^0.6, and 0.7 flakes at 1 mm/h
of water, as the rate^0.5, up to 12,288 streaks and 36,864 flakes; rain falls at 8 m/s and snow at
1 m/s. Over the widest 1080p view they keep thickening past the heaviest the weather sends on
high ground (the plan's 15 mm/h at sea level, ×2 from about 1670 m: 30 mm/h of water), rain to
about 57 mm/h at 16:9 and 38 at 21:9, snow to about 54 and 33.

### Weather detail

**Weather detail** (a graphics setting: Off at Low, Low at Medium, High at High and Ultra;
[architecture.md](../architecture/render-post.md#post-pass)). From Low, rain splashes on the ground, roads and
roofs (not on people, animals, vehicles or trains, nor on a blood pool, a crossing's arm or a
blast's debris, which share their material) as pale single texels, more as it rains harder (2% of 0.25 m cells a tick at
10 mm/h at the focus, at most 5%), changing 3 times a second and held still under reduced motion;
and every wheel rolling where snow lies on the road (`underfoot`, as the grip reads it, so none in
a tunnel or under a deck: [Shelter](ground.md#shelter)) leaves a track a tyre wide in the slush
rut's colour, darker as the snow is deeper, that fades over 60 s. People leave a footprint at each
step where the snow covers half the ground or more, just where their steps crunch, so none on bare
ground, in a tunnel or under a deck, nor from someone on a bridge outside its slab; it fades as the tracks do.
At High a vehicle faster than 4 m/s also throws pale spray from its rear wheels on a wet road and
dust in the ground's colour on a dry gravel, dirt or sand one, more the faster it goes; none from
a wheel under water or from a vehicle in the air, whose tracks end where it leaves the ground. In
air at 7 °C or colder, by its temperature at their height, a running engine also lets pale exhaust
out of its tailpipe, a wisp behind a waiting car and a few loose puffs behind a moving one, and
people's breath shows; parked cars, wrecks, trains and the dead give off none.

### Chimney smoke

With Ambient life on, chimneys smoke in the cold (`src/render/ambient-life/chimney-smoke.ts`): half
the lived-in houses with a chimney light a fire, the same ones every day by their id
(`lightsFire`; lived in as `residentsOf` counts people, so no shop, barn or abandoned house). It
burns while the air at the cap is 12 °C or colder, from 05:00 to 23:00 Rome time (`fireLit`), so
the high villages smoke on days the coast does not. The hours are those of Italy's heating season
(DPR 74/2013, art. 4: 05:00 to 23:00, from 1 November to 15 April in climate zone D and from
15 October to 15 April in zone E). The rule reads the air and not the calendar, so a cold dawn
outside that season smokes too: on a clear 1 July, at 800 m, until about 05:45.

The smoke leans the way the wind blows at the cap; the harder it blows, the flatter the plume lies
and the sooner it thins, so in a storm it hardly rises. How a plume is drawn is in
[Ambient life](../architecture/render-effects.md).

### Night lights

The lamps come on as the light falls from 0.125 to 0.08 of the settled noon's, about ten minutes
after sunset, and in storms and thick fog. Half the windows of homes, offices and shops are lit, by
a hash per window, and every shop window and sign on a front; sheds, garages, barns, towers and
buildings out of use stay dark, and the panes are not drawn by day, so the shutters and the dark
glass show then. Street lamps hang as lanterns on house walls, as in the villages here, where no
lamp data exists: along primary, secondary, tertiary, unclassified, residential and service roads
among at least 4 buildings within 40 m, and along the paths and steps among at least 10 (a historic
centre's pedestrian streets), every 28 m or more and at least 18 m apart, 4.5 m up (lower under low
eaves, never under 3 m), clear of the windows. More stand on poles along the station platforms,
every 18 m, their lanterns 4 m over the platform. Traffic and the player's car light their lamps,
parked cars stay dark; 4 headlight beams (the player's car or train and the 3 nearest lit traffic
cars or AI trains) light the ground, fading over 0.35 s as they move between cars and trains, and so
does every street lamp in view, in amber: a historic centre's streets and house fronts glow under
dark roofs. Its light ends at the houses, with a hard edge at a corner or an alley's mouth, whatever
the Shadows switch says. People, animals, cars and trains cast hard shadows in both lights (with
Shadows on), two between two lamps, swinging round as they pass. At High and Ultra (the Lamp beams
switch) the air shows their light in rain, snow or fog: a cone 16 m long ahead of each of those
headlights and one from each street lamp's lantern down to the ground, brighter as the fog thickens
to 0.6 at the focus or the rain and snow reach 4 mm/h of water (snow counted three times).

### Lightning

A bolt is a jagged, seeded channel with branches, two texels wide (its lines drawn again a texel to
the right and a texel up), that flickers in 2–4 strokes 30–120 ms apart. The
scene flashes once per flash, a smooth pulse (a 50 ms rise, then a 0.25 s decay), fainter with
distance and at 0.6 for a flash in the cloud; the strokes move it by ±5 % at most, and a new pulse
needs 0.4 s since the last (2.5 a second, under WCAG 2.3.1's three). Under `prefers-reduced-motion`
the bolt does not flicker and the flash is halved. At night a near flash lights the scene to about
daylight for a quarter of a second.
