# Weather and the time of day

The game keeps a clock and a weather in its saved state, and pure functions turn them into the sun,
the moon, the air's temperature, the rain and snow falling, the wet and the snow on the ground, the
fog and the wind at any point of the map. The physics, the traffic, the renderer, the audio and the
HUD all read the weather through those same functions, so a road grips, looks and sounds as wet as
it is. The weather is Italy's, from national statistics, drawn to be plausible rather than to
match a station ([Plausible weather](weather/climate.md#plausible-weather-not-a-stations)): it works
unchanged on any Italian map, which enters only through its latitude and its heights ([The map's
place](weather/clock-sun.md#the-maps-place)); only the snow a season leaves is measured over
Lunigiana, and moved to other latitudes. The woods wear
the season's leaves ([The woods' leaves](weather/leaves.md)). The code is in `src/sim/sky/` and
`src/sim/systems/sky.ts`; the systems' order and the saved resources are in
[architecture.md](architecture/simulation.md#schedules-and-system-order). Heights are metres above
sea level,
the map frame is x east and y north, and times of day are Rome's.

## Topics

Each topic is one file. `node src/tools/docs-find.ts <words or a source path>` finds the section and
its
lines.

| Read | For |
|---|---|
| [Clock, calendar, place, sun and moon](weather/clock-sun.md) | the game clock, Rome time, the map's latitude, sun and moon positions |
| [The climate model and national odds](weather/climate.md) | plausible weather rather than a station's, temperature, rain or snow, height and latitude, monthly odds |
| [Day plan and regimes](weather/day-plan.md) | how a day's weather is drawn, regimes, easing and forcing |
| [Calibration and climate sources](weather/calibration.md) | the fit against stations, snow days, every source with its licence |
| [Wet ground, snow and grip](weather/ground.md) | wetness, lying snow, meltwater, shelter in tunnels and under decks, the season's snow line, grip |
| [Fog, wind, lightning and their sound](weather/air.md) | fog, wind, the storm cell, how weather sounds |
| [What the weather looks like](weather/look.md) | the HUD readout, dev menu, drawn rain, snow, wetness, clouds, chimney smoke |
| [The woods' leaves](weather/leaves.md) | leaf-out, colouring, fall, drought, wind in the crowns |
| [Weather tuning, tests and known limits](weather/tuning-tests-limits.md) | where constants live, what each test guards, what is left out |
