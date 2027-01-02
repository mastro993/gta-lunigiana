# Bridges' supports

Modules: `bridge-runs.ts`, `supports.ts`; the sizes and the shipped record in `src/sim/map/supports.ts`.

What holds a bridge's deck up is laid out by the build, from rules: no source the map reads says where a
bridge's piers stand or what it is made of. The build ships each bridge's (`supports` on its road or rail
piece, [The global file](file-global.md)) and walls their feet ([Collision walls](walls.md)); the renderer
draws them ([Rendering: bridges' supports](../architecture/render-roads.md#bridges-supports)) from the same
sizes (`footprintOf`, `archDrop`), so a pier stops whoever walks into what is drawn.

## One bridge, not OSM's pieces

OSM cuts a bridge wherever a tag changes. `runsOf` joins the pieces end to end again, and a run is laid out
whole; a fork or a crossing on a deck ends one. Each piece ships its own supports, in metres from its first
vertex, and an arch over a joint is in both pieces.

## What a bridge stands on

The heights are the deck's underside (`DECK_SLAB`, 0.9 m under its top) over the terrain. A run under 3 m
long, a culvert, has no supports, nor does a place where the underside stands under 0.3 m over the ground.

| Bridge | One span up to | Piers apart | Shape |
|---|---|---|---|
| concrete: a motorway's to a tertiary road's, and an unclassified one's (`isConcrete`) | 22 m | twice its height, 15–40 m | shafts 0.55 of the slab's width, a cap on those over 1.8 m |
| masonry: the railway's, local roads', tracks' and footbridges up to 16 m | 16 m | 0.9 of its height, 6–14 m | piers as wide as the slab, an arch over every span |
| a footbridge (paths and steps alone) over 16 m | 16 m | twice its height, 8–16 m | shafts, no cap |

- **The height** is the one four fifths of the run stand lower than, so a gorge at one end narrows no other
  span.
- **An abutment**, 1.2 m along the deck, stands at each end where the deck meets the ground.
- **An arch** is half an ellipse: it rises half its span at most, and leaves what passes under it 3.8 m (a
  road), 2.3 m (a path) or 4.6 m (the rail). One that would rise under 0.6 m is left out.
- **A gorge**: a concrete bridge of 16 to 50 m, as high as 0.3 of its length, stands on one arch off its
  banks, rising an eighth to a third of it.

## Where a pier fits

A pier keeps off every road and path under its deck as far as their cars and walkers reach, 1.7 m off a track's
line, and off the houses, the platforms and any deck below: whatever passes 1 m (`UNDER`) or more under its own.
It moves along the deck to the nearest free place, up to half a span. A way in a tunnel keeps it off too where
less than 6 m of ground lies over it: many underpasses are mapped as tunnels, and at Cesena piers closed 18 of
the edges traffic drives under the railway. Where no pier fits, as over a road that runs along under a viaduct
or between a yard's tracks, one or two columns of 0.7 m stand where there is room for them, under a beam; where
none fits, nothing does, and the span is as long as it must be.

## Their walls

Walls stand round each abutment, pier and column, and under a masonry bridge's arches' ends as far as they hang
less than a person's height (1.8 m) over the ground. Each piece, 2.5 m long at most, is on the ground's level at
its middle. One is left out where that is less than `ONE_LEVEL` and `ON_DECK` (2.5 m) under the lowest top of the
deck, and of the ways past its ends, within half a bus's length of it (`lowestTop` in `bridge-runs.ts`): nobody on
the deck or its ramps meets one. Read at the piece alone, a pier of the tertiary road 160009179 stopped a bus
whose middle was down the slope, and closed 81 pieces of the buses' way. A piece in the path of an underpass
mapped as a tunnel is left out too.

## Limits

The rules know a bridge's class, not its looks, so a stone road bridge of a provincial road stands on
concrete piers and a steel rail bridge on arches. A support in a river stands in its water.

At Pontremoli the rail bridge 85995805 runs over the edge of the primary road's bridge 85995759, 4.2 m from
its middle in OSM: on its level at the north end, and only 1.95 m over it at the south one, by their profiles.
That is under `ONE_LEVEL`, so the two count as one level there: the road's parapet is open under the rail
bridge, and someone walking south on the road's verge goes onto the rail deck and comes down off its end.
