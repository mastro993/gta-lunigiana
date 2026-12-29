---
status: accepted (2026-12-20)
---

# A road's grade limit rises to the ground's climb, up to its relaxed grade

Every road but the motorways and trunk roads was fitted to its class's grade, 10% for primary, secondary and tertiary roads, 15% for unclassified and residential, 20% for service roads and tracks, the grades of a road built to a standard, and only where the fit strayed more than 4 m from the ground did that rise, up to 1.5 times. Lunigiana's roads climb steeper: on the survey's ground, resampled every 4 m and smoothed over ±20 m as the fit reads it, 10.8% of the tertiary roads' length climbs steeper than 10%, 6.1% of the secondary roads', 5.9–6.3% of the unclassified and residential roads' past 15% and 9.4% of the track class's past 20%. Held to the class's grade until 4 m off, such a road ran in a cutting up its hill and on a bank down it, with the banks beside it, and the user found the roads off their real hillside and hard to drive.

We decided that each segment of a road's profile takes as its limit 1.5 times the ground's climb there, the grade of the smoothed ground between the points 40 m either side of it (cut at a chain's end, so within 40 m of it a low step reads steeper), where that is steeper than the class's grade, and never past 1.5 times the class's grade, the most the fit relaxed it to before (`climbOf` and `Fit.climbs` in `src/tools/profile-fit.ts`, `climbs` in `ROAD_PASSES`). A hillside climbs over the whole 80 m, so the road lies on it as the survey reads it; a step in the survey shorter than that (the gap an unmapped bridge's deck leaves in the LiDAR, a wall the line crosses) climbs only its height over the 80 m, so the road bridges a low one at its class's grade, as before: up to about 5 m on a main road, 8 m on a lane and 10 m on a track, a taller one up to its relaxed grade. No road may climb steeper than it could before: 15% on the main roads, under the laden truck's 16%, 22.5% on the lanes and 30% on the tracks. The motorways, trunk roads and the rail keep their own grades.

## Considered

Each at-grade road piece of the Lunigiana map but the motorways' fitted alone, with no pins, as the build fits it (4 m samples, ±20 m smoothing), against the raw LiDAR along its line: the share of each group's length more than 1, 2 and 4 m off it; the places where its grade changes more than 20 points between one 8 m stretch and the next (a crest or a dip that throws a car); and the steepest it climbs over 8 m. Main roads are primary, secondary and tertiary; lanes unclassified and residential; tracks service roads and tracks (both classes).

| Fit | Main >1 / >2 m | Lanes >1 / >2 m | Tracks >1 / >2 / >4 m | Kinks main / lanes / tracks | Steepest main / lanes / tracks |
|---|---|---|---|---|---|
| The class's grade (before) | 5.65% / 1.80% | 5.33% / 1.49% | 10.62% / 3.98% / 0.98% | 0 / 27 / 328 | 15% / 22.5% / 30% |
| 1.5× the ground's climb over ±40 m, no ceiling | 2.26% / 0.58% | 2.49% / 0.45% | 6.31% / 1.36% / 0.18% | 2 / 40 / 453 | 42.3% / 71.7% / 100.4% |
| The same, the climb the gentler of ±40 m and ±80 m | 3.03% / 0.82% | 2.86% / 0.60% | 7.35% / 2.03% / 0.40% | 1 / 32 / 360 | 42.3% / 49.9% / 94.6% |
| 1.5× the climb over ±40 m, up to 1.5× the class's grade (picked) | 2.66% / 0.76% | 2.75% / 0.62% | 7.42% / 2.36% / 0.81% | 0 / 24 / 324 | 15% / 22.5% / 30% |
| The same, up to 15%, 30% and 36% (the new Panda's climb) | 2.66% / 0.76% | 2.54% / 0.48% | 6.82% / 1.87% / 0.55% | 0 / 30 / 329 | 15% / 30% / 36% |

- **No ceiling**: the closest to the survey, and the first build of this change, but where the OSM line leaves the road's real bench (the inside of the SP57's hairpin below Ponzanello, the SR445's approach to a gully at Groppoli) or crosses a cliff the survey reads, the survey's ground along it climbs 43–70% over 24–40 m, and the road followed it: the SR445 climbed 32%, a residential lane 73.7%, and 32 roads climbed past the Carabinieri's 60%. Traffic stalls on a grade past its vehicle's climb, so a main road past 16% stops the trucks and buses on it.
- **The gentler of two reaches**: reading the climb over ±80 m too keeps most humps and short gullies out, but not a gully wider than 160 m, and gives back up to a quarter of the gain.
- **A ceiling by the vehicles** (15%, 30%, 36%): a little closer on the lanes and tracks, but steeper than the map has ever been, the lanes to 30%, past the Panda's 28% at 0.7 wear, for 0.2–0.6 points.
- **Raising the class's grades, or no limit at all** (measured earlier over all 4,359 km of these roads, the class's grade 7.83% more than 1 m off): the smoothed ground with no limit (3.95%) dives into every gap the LiDAR leaves under an unmapped bridge and climbs every wall its line crosses, 60 kinks on the main roads and about 640 on the track class; 25% for every class (4.85%) or 25%, 35% and 40% (4.05%) let a road through a step wherever it is, 36 kinks on the main roads.
- **Limiting only the road's departure from the ground** (the fit run on the level less the smoothed ground, the class's grade bounding how fast the departure changes): the road would lie on the smoothed ground wherever no pin moves it, which is the no-limit fit.

## Consequences

- The steepest grade each class may climb is what it was, so the traffic, the junction-reach links (1.5 times the class's grade, `junction-reach.ts`) and `profiles.map-test.ts`'s grade check (1.5 times the class's grade, plus the rounding) read the same limits.
- More road climbs near its class's ceiling, as its hillside does. On the Lunigiana map, over 8 m, the main roads' length past 12.5% grew from 8.4 to 24.0 km and past 15% (the ceiling, plus the 0.1 m rounding) from 1.36 to 2.59 km; the lanes' past the Ape's 18% from rest from 14.4 to 39.1 km; the tracks' past 18% fell from 236 to 214 km. The trucks and buses drive the unclassified roads as well as the main roads (`wide` in `src/sim/lanes.ts`), and the Apes every road but the motorways, so where a lane now climbs past the truck's 16% or the Ape's 18% from rest, one stopping on it can stall there, and a truck or bus never turns round. The roads stay as the survey has them: the lane bake keeps each lane class off the lanes steeper than it starts on from rest (`climb` in `LANE_CLASS_SPECS`, issue #270).
- A road whose hillside climbs steeper than 1.5 times its class's grade still leaves it: the steep lanes of the hill villages past 22.5%, Apella's forest tracks on a 70–80% slope ([The steep tracks' profile fit departs from the LiDAR, by up to 44 m on Apella's](../map/limits-edges-villages.md#the-steep-tracks-profile-fit-departs-from-the-lidar-by-up-to-44-m-on-apellas)).
- The class's grade still bounds what the build makes up where the survey says nothing: how steeply a deck's end falls to clear the rail (`rail-levels.ts`).

Revisit when the roads' lines come from a survey of the carriageway itself (a road's own centreline levels), which would leave no step in the ground to bridge and no hairpin cut across, or if the user wants the lanes and tracks steeper than they have been.
