# Garden walls, fences and hedges

Modules: `enclosures.ts`, `survey-enclosures.ts`, `nc5-lines.ts`, `beside-streets.ts`.

An **enclosure** is a barrier of kind `wall`, `fence` or `hedge` (`isEnclosure` in
`src/sim/map/kinds.ts`): what closes a garden, a yard or a field (issue #166). The surveys draw the
real ones, and the map stands them where they are, whatever they close. Nothing is invented where no
source maps one, so Cesena, which no survey in the build covers, has OSM's few
([the design](../specs/gardens.md) says why, and what was rejected).

## Sources

`readSurveys` gives each survey's lines, a kind each by its code, and keeps a line where no survey
before it maps the ground, by its middle vertex, in the surveys' own order
([The surveys of the ground](sources-surveys.md#the-surveys-of-the-ground)):

| Kind | CTR 1:2000 of 2019 (`LGE`) and 2009 (`ML_l`) | DBT 1:2000 (`020209_el_div`) | NC5 | OSM `barrier` |
|---|---|---|---|---|
| `wall` | 0501 | 21 | `L6883` of type 02 | `wall` |
| `fence` | 0502, 0510 (a divider of no kind) | 17, 02, 13, 03 | `L6881` | `fence` |
| `hedge` | 0503 | 19 | none | `hedge` |

- **Left out**: drystone walls (CTR 0504, DBT 20) and retaining walls (0506, the NC5's `L6890`, OSM's
  `retaining_wall`), taken for the terraces', whose steps stop no one; a town's walls in the NC5 (type
  06), which are OSM's [city walls](features-roads.md#city-walls); and the CTR 1:10 000's lines, as
  that map draws hardly any garden's enclosure.
- **OSM's lines** stand where no survey draws one: a stretch within 2 m of a surveyed line is the
  same enclosure, and goes (`SAME`).
- **Heights** are the kinds' (`ENCLOSURE_HEIGHTS`): 1.2 m a wall, 1.4 m a fence, 1.7 m a hedge, the
  user's choice. No survey gives one, and the lines' own Z lies near the ground. OSM's `height` is
  kept where tagged.
- The surveys' lines are read a file at a time, cut to the play area and simplified by 0.15 m as they
  are read: every sheet's records at once took the build past its 3 GB.

## Openings

An enclosure opens in two places, and nowhere else (a home whose survey draws no gate stays shut):

- **At a gate.** The CTR draws a gate (0508) as a line of its own, which is not read, so its gap stays
  open. OSM's `barrier=gate`, `entrance` and `sally_port` nodes open 1.2 m either side. The NC5 draws
  no gate, but leaves its gap.
- **Where a road or a path crosses it**, over the way's whole width (`openBarriers`), a
  building's passage among them, and at a tunnel's bore as any barrier ([A barrier over a road
  tunnel's bore](walls.md#a-barrier-over-a-road-tunnels-bore)).

## Beside a street

The surveys' lines often run nearer a street than the map leaves room, as its widths and centrelines
are not theirs. So an enclosure keeps off the **street strip**, the ground beside the carriageway where
people walk and cars park (`STRIP`):

- 2.35 m past the edge of a road with kerbside parking (`hasKerbs`): a parked car stands 1 m out and
  keeps 1.3 m clear of walls ([Parked spots](graph-trees-spawns.md#parked-spots));
- 1.25 m past the edge of any other drivable road: people walk 0.8 m out (`vergeOf`).

A stretch nearer than that moves out to it, on its own side (`besideStreets`, which stands the city
walls at the carriageway's edge the same way). It is left out where the place it moves to lies in a
building or in another street's strip, and it opens where it crosses the street. A line square to the
street ends at the strip.

## What their walls say

Each enclosure is cut into collision walls that stop people and vehicles ([Collision
walls](walls.md)), and each of those says in its flags (`WALL` in `src/sim/map/wall-list.ts`) what it
is: `low`, a garden wall under 1.6 m (`HIDES_FROM`), which people see over; `fence`, which they see
through; or `hedge`. A fence and a hedge break when a vehicle hits them hard enough ([Breaking a fence
or a hedge](../gameplay/driving.md#breaking-a-fence-or-a-hedge)).

## Checks

`enclosures.map-test.ts` in `src/sim/map/__tests__` holds the whole map to its strips and to at most
1% of the walkers' line blocked, and the one in `src/tools/__tests__` to 95% of the surveyed length
clear of the streets, the ways and the houses, and to 90% of the villette round six towns within reach
on foot from a road.
