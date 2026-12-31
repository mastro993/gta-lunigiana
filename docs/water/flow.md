# The rivers' flow

## The rivers' flow

One catchment model serves every river and stream: it gives the discharge per km² of catchment, and
each reach carries that times the area upstream of it (the drainage-area ratio).

`riversAfter` (`flow.ts`) moves the saved `Rivers` resource on by each step's game seconds
(`AdvanceRivers`, after `AdvanceWeather`; nothing moves at rate 0). Its four stores are mm of
water over the catchment:

- **Snow**: the precipitation's snow share at the catchments' mean height (`snowShare` of the air
  there) lies as snow and melts by 3 mm a day for each °C above 0 (a common degree-day factor).
- **Soil** (HBV's routine): rain and melt wet it, and the share (soil / 78 mm)^1.9 of them runs
  off; it dries at the potential evapotranspiration down to 71 % of its capacity, slower below.
  `low` is its lowest level since the woods could last show a drought (from 1 May to 1 December,
  restarting from the soil outside them, and when the clock is set back or into another year): a store that has
  run under 6.15% of its capacity browns the woods' exposed crowns, and a shower does not green them
  again (`drynessOf`, [weather.md](../weather/leaves.md)).
- **Quick runoff** and **groundwater**: half the runoff each, draining as linear reservoirs with
  time constants of 7.4 game hours and 49.5 game days. The discharge per km² is their outflow.

The input is the weather's precipitation at sea level × `orographic` at 667 m, the mean height of
the catchment the model is fitted to, × 1.27: that catchment receives 1668 mm a year (the Annali's
mean "afflusso"), the game's weather 1312 mm at that height. The air there is the day's normal
(`dailyMean`) plus the weather's anomaly. The potential evapotranspiration is Thornthwaite's (1948)
from the climate's monthly normals at 667 m: 685 mm a year on the shipped map, 8 mm in January to
129 mm in July.

### The calibration

The model is fitted to the Torrente Aulella at Soliera, the gauge 4 km below Gragnola (ARPAL,
Annali Idrologici 2017, part II: 208 km², gauged 1956–58, 1962, 1964–77, 1993–96 and 2009–12).
`flow.test.ts` runs 30 years of the game's weather an hour at a time and holds the model to it.
Six of its eight parameters (the soil's capacity, shape and evapotranspiration share, the split
and the two time constants) were fitted to the gauge's monthly means and duration curve; the
gain and the melt are set as above.

| Month | J | F | M | A | M | J | J | A | S | O | N | D | Year |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Soliera, m³/s | 15.49 | 11.81 | 9.00 | 10.99 | 7.69 | 4.74 | 2.53 | 2.94 | 4.39 | 7.02 | 12.01 | 13.86 | 8.51 |
| the model | 8.93 | 11.12 | 9.01 | 9.58 | 8.33 | 5.26 | 2.91 | 2.54 | 5.55 | 8.10 | 11.64 | 10.89 | 7.80 |

| Exceeded on, days a year | 10 | 30 | 60 | 91 | 135 | 182 | 274 | 355 |
|---|---|---|---|---|---|---|---|---|
| Soliera, m³/s | 44.2 | 20.25 | 12.49 | 8.95 | 6.56 | 4.78 | 2.47 | 1.07 |
| the model | 38.62 | 17.37 | 9.53 | 7.14 | 5.60 | 4.52 | 2.63 | 0.93 |

The test holds the year's mean within 10 %, each month within 1.5 times above and 1.75 times below
(December and January run 21 % and 42 % low: the gauge's winters carry the autumn's water over,
January's runoff 1.45 times its rain), November to February above three times July and August,
and the duration curve within 25 %. Its highest hourly flow in the 30 years is 357 m³/s, its
median year's highest 217 m³/s; the gauge's highest daily mean over its years is 242 m³/s and its
record flood 688 m³/s (16 November 1968).

The audio reads two of the model's flows (`DISCHARGE`, which the test holds within 2 %): the
flow its rivers run above half the time, 4.51 m³/s at Soliera, the usual flow the water's
loudness is calibrated at, and the median year's highest, past which a spate grows no louder
([A spate's loudness](../audio/propagation.md#a-spates-loudness)).

Six game hours of settled rain on a new game (seed 3, 22 October) raise the flow at Soliera from
6.3 m³/s to 55.7; a clear day brings it back to 16.3 in 12 game hours and 8.5 in 24.

### A new game's rivers

A new game's rivers come from the year before its start, run an hour at a time under the weather
those days' plans bring (`initialRivers`): each day's plan comes from the weather seed and the day
alone, so the rivers carry what the season and the last weeks' rain left. It takes about 28 ms in
Node, and is kept for the same start and seed. On 22 October 2026 the flow at Soliera starts at
23.9, 3.9, 6.3, 1.9, 2.6 and 8.8 m³/s for seeds 1 to 6 (the month's mean is 7.02). A new game
still starts on dry roads under a clear sky ([weather.md](../weather.md)); a jump of the clock from
the debug menu moves the rivers on from where they are (its season low starts again from the soil
when it goes back or into another year).

## Sources

The model takes a handful of published figures as facts, the way the climate model takes its
papers' ([weather.md](../weather/calibration.md#the-climate-sources-record)); none of their data is shipped.

- ARPAL (Agenzia Regionale per la Protezione dell'Ambiente Ligure), *Annali Idrologici 2017*, part
  II: the Aulella at Soliera's catchment (208 km², mean height 667 m), its monthly mean flows, rain
  and runoff and its flow-duration curve over the years it was gauged, its 2017 daily flows (whose
  recessions halve in about a day), and its record flood (688 m³/s, 16 November 1968).
- Cox, Shand and Blacka (2010), *Australian Rainfall and Runoff Revision Project 10: Appropriate
  Safety Criteria for People*, as UNSW Water Research Laboratory Technical Report 2014/07 quotes
  it: the depth × speed people keep their footing to.
- UNSW Water Research Laboratory Technical Report 2017/07, *Vehicle Stability Testing for Flood
  Flows*: the depths a Toyota Yaris and a Nissan Patrol float at.
- Jarrett (1984), "Hydraulics of high-gradient streams", Journal of Hydraulic Engineering 110(11):
  the roughness of mountain streams.
- Thornthwaite (1948), "An approach toward a rational classification of climate", Geographical
  Review 38(1): the potential evapotranspiration.
- Barnes, Lehman and Mulla (2014), "Priority-flood: an optimal depression-filling and
  watershed-labeling algorithm", Computers & Geosciences 62: the map build's fill.
- "Impacts of water depth on pedestrian speed, gait, and stability: results from an experimental
  study", Acta Polytechnica CTU Proceedings: walking pace in knee-deep water.
