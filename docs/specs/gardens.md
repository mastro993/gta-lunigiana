# Garden walls, fences and hedges

**Status:** slices 1–4 built (issue #166); slice 5, Cesena's survey, is not (issue #354). It is slice 8
of [Buildings by type](building-types.md#slices). How it behaves is in [Garden walls, fences and
hedges](../map/enclosures.md), [Collision walls](../map/walls.md) and [Breaking a fence or a
hedge](../gameplay/driving.md#breaking-a-fence-or-a-hedge).

## Problem

A villetta in Lunigiana stands in a garden closed by a wall, a railing or a hedge. In the game every
villetta stands on open grass, so a street of them reads as houses dropped on a lawn, and the player
walks and drives across all of it.

The build does read OSM's `barrier=wall` lines, and they stop walkers and cars, but the renderer
draws none of them: on the built map 509 such walls stop the player and nobody can see them. OSM's
fences and hedges are not read.

## Outcome

Wherever a survey or OSM maps a wall, a fence or a hedge, the player sees it, walks round it to the
opening, and is stopped by it or, in a fast enough car, drives through a fence or a hedge and leaves
a breach. A street of villette reads as a row of gardens. We know it when the checks under
[Acceptance](#acceptance) pass and the user recognises the gardens in the shots at Sarzana's and
Aulla's villette.

## Decisions

The user's, 2026-12-30, after the probe below:

1. **The surveys' own lines are the source**, with OSM's. Nothing is invented where they map
   nothing. Cesena has OSM's few until its region's data is added, in an issue of its own.
2. **Every mapped enclosure is built**: round homes, farms, schools, works and fields alike.
3. **Walls are solid; fences and hedges break.** A fast car goes through and leaves a gap.
4. **Only hedges hide people.** Garden walls stand about 1.2 m, fences about 1.4 m and hedges about
   1.7 m, so a witness sees over a wall and through a fence.

## Scope

In: every map's walls, fences and hedges; where they open; how they stop people and vehicles, break,
hide, sound and look.

Out: gates that open and shut; climbing or jumping over; flying debris (issue #337); breaking by an
explosion or a train; terraces' drystone and retaining walls; city walls (issue #134); what grows in
a garden; Emilia-Romagna's survey (slice 5).

## The plot source

Issue #166 named two sources, a plot rule and the cadastre. The probe of 2026-12-30 found a third in
archives the build already downloads: the surveys draw the enclosures themselves, and `fetch-rt` and
`fetch-lig` leave those layers out.

![The same streets of Sarzana and Aulla enclosed by the surveys' lines, by the cadastre's parcels and
by a plot rule](gardens/plot-sources.png)

*150 m squares at (−14325, −4575) and (−12675, 6525). Data: Regione Toscana (CTR 1:2000) and Regione
Liguria (NC5), Agenzia delle Entrate (parcels), all CC BY 4.0; © OpenStreetMap contributors, ODbL.*

### What each source encloses

"Closed" is the share of 48 directions from a villetta's middle that meet an enclosure within 35 m,
in the median villetta of a sheet or window. The last column counts the villette (annexes left out)
whose footprint each source gives.

| Source | Sampled | Closed | Villette on the map |
|---|---|---|---|
| CTR 1:2000 of 2019 | 14 sheets, 1,441 villette | 0.71–0.94 | 5,530 |
| CTR 1:2000 of 2009 | 9 sheets with villette, 839 | 0.35–0.90 | 839 |
| DBT 1:2000 | Pontremoli and Zeri, 400 villette each | 0.52 and 0.40 | 1,249 |
| NC5 1:5000 | 9 windows of 600 m | 0.27–0.90 | 16,269 |
| CTR 1:10 000 | 6 sections, 200 | 0–0.23 | 999 |
| OSM | the whole map | a barrier within 30 m of 951 of 27,118 | 2,232 |

### Rejected

- **The cadastre's parcels** (Agenzia delle Entrate's WFS, CC BY 4.0) record who owns the land, not
  what encloses it. At the two villette spots a parcel's edge runs more than 0.5 m inside 63 of 208
  buildings, and 42 of 57 villette stand whole in one parcel. A surveyed wall lies 0.9 m (Sarzana)
  and 1.2 m (Aulla) from the nearest parcel edge at the median, 12.5 m and 4.4 m at the 90th
  percentile.
- **A plot rule** (each home's ground out to 10 m, split midway to its neighbour's) works on any map,
  and gives rounded plots unlike the straight ones the surveys draw on the same streets. The user
  chose no invented plots.
- **The CTR 1:10 000** draws hardly any garden's enclosure. Its walls are the open country's, and its
  buildings lie about 1.9 m off the 1:2000's.

## Behavior

### What is an enclosure

An **enclosure** is a line of one kind, `wall`, `fence` or `hedge`:

| Kind | CTR 2019 (`LGE`) and 2009 (`ML_l`) | DBT (`el_div`) | NC5 | OSM `barrier` |
|---|---|---|---|---|
| `wall` | 0501 | 21 | L6883, type 02 | `wall` |
| `fence` | 0502, 0510 (generic) | 17, 02, 13, 03 | L6881 (every one is type 17) | `fence` |
| `hedge` | 0503 | 19 | none | `hedge` |
| an opening | 0508 (gate) | none | none | `gate`, `entrance` nodes |

- Drystone walls (CTR 0504, DBT 20) and retaining walls (CTR 0506, NC5 L6890, OSM `retaining_wall`)
  are left out: we take them for the hillsides' terraces, whose steps stop no one today
  ([Collision walls](../map/walls.md)).
- Where a surveyed enclosure runs within 2 m of an OSM one, the survey's stands and OSM's goes. OSM's
  others stay, on surveyed ground too.
- No survey gives a height: over the terrain the lines' own Z has a median of 0.1–0.5 m. So the
  height is the kind's (Decision 4), or OSM's `height` where tagged. A wall of 1.6 m or more hides
  people, as a hedge does.

### Where it opens

1. **At a gate**: a mapped gate stands open. Its line is no enclosure, and the gap stays.
2. **Where a road or a path crosses it**, over the way's whole width, as a garden wall opens today
   (`openBarriers`).
3. Nowhere else. The NC5 draws no gates but leaves their gaps. With the gates open, 513 of 539
   villette in four CTR sheets can be reached on foot from a road, and 416 of 427 in five NC5
   windows. The rest stay shut, since no opening is invented.

### Beside a street

An enclosure keeps off the strip beside a street where people walk and cars park. People walk 0.8 m
past the carriageway's edge (`vergeOf`), and a kerbside car needs up to 2.3 m. The surveys' lines
often stand nearer than that, as the map's widths and centrelines are not the surveys'. In the
sampled ground, 15% of their length lies inside a drivable road's carriageway and 18% more within
2.3 m of its edge.

So each stretch nearer than the strip's width moves out to it, on its own side:

- **2.35 m** past the edge of a street with kerbside parking (primary to residential);
- **1.25 m** past the edge of any other drivable road.

It is left out where that place lies in a building or in another road's strip. This is
`besideStreets` of the city walls (PR #346) with a distance. The distances come from this trial, in
which every road took the same one:

| Enclosures stand | Kerbside spots lost, 6 CTR sheets (1,132) | Kerbside spots lost, tile −7_−3 (520) | Walkers' line blocked |
|---|---|---|---|
| as surveyed | 34% | 36% | 7.0–7.6% |
| 1.25 m past the edge | 50% | 48% | 0.2–0.4% |
| 2.35 m past the edge | 2.5% | 3.7% | 0.1–0.3% |

### Collision

- **People and animals** are stopped by all three kinds, as by a garden wall today.
- **Vehicles** are stopped by a wall. A fence or a hedge breaks when the vehicle's energy into it is
  more than the kind's:

  `½ · m · v² > E`, with `v` the speed square to the line, and `E` 16 kJ for a fence and 4 kJ for a
  hedge. The vehicle goes on with `√(v² − 2E/m)` across the line and its whole speed along it.

  One number a kind gives every model its own threshold and the speed it keeps, with no jump between
  a car that stops and one that goes through. Below the threshold the line is as solid as a wall.

  | Model | Breaks a fence from | Breaks a hedge from |
  |---|---|---|
  | Ape (385 kg) | 33 km/h | 16 km/h |
  | Panda (1,015 kg) | 20 km/h | 10 km/h |
  | Marble truck (26 t) | 4 km/h | 2 km/h |

  A Panda that meets a fence square on at 50 km/h goes on at 46. The energies are design values,
  tuned in slice 4.
- **What a break tells the rest of the game**: it is an `Impact` at the speed into the line, with
  what broke and the speed lost beside it (`broke: { kind, lost }`). People and animals react to the
  speed, as to any crash. [Damage](../gameplay/damage.md) counts the speed lost: the Panda above
  loses 4 km/h, which only scuffs it. The two must stay apart, since the faster the car, the less it
  loses: at 45 km/h a Panda loses under the 1.5 m/s from which a crash sounds (`CRASH_FROM`).
- **The breach** is the part of every fence and hedge within half the vehicle's width plus 0.5 m of
  the car's way through, longer the more aslant it goes. One contact pays once, the larger `E` of what
  it breaks. People, animals and vehicles
  pass through a breach and see through it.
- **A breach mends** once the player is more than 400 m from it and no vehicle stands in it, the distance at which an unmoved
  parked car goes. So the list of breaches stays short.
- **AI traffic and spawns** ignore breaches: lanes, kerbside spots and homes read the map alone.

### Sight

`inSight` skips an enclosure lower than 1.6 m and every fence. Buildings, slopes, cliffs, hedges and
taller walls hide people as today.

### Look and sound

- Every enclosure follows the ground along its line. A **wall** is 0.25 m thick, plastered or in
  stone, with a flat cap. A **fence** is a low kerb with posts every 2 m and two rails, in the
  settled railing colour (`railingIron`, `0x4f5853`): bars would be thinner than a texel. A **hedge**
  is a clipped box 0.6 m wide. A line's tint comes from its place, so it is the same in every chunk
  and session.
- An enclosure of 1.7 m or less never opens the see-through cut, since the player's head stays in
  view over it. A wall tagged taller opens it, as a city wall does. Once open, the cut takes every
  enclosure away as it takes buildings.
- A crash into a wall sounds of `stone`, as today, and into a fence of `sheet`. A hedge gets a
  material of its own, since a trunk's knock is wrong for twigs.
- A fence or a hedge that breaks sounds of its own breaking, louder with the speed into it, at every
  speed that breaks it. The car's own crush sounds by the speed lost.

## Design

```mermaid
flowchart LR
  S[CTR, DBT, NC5 lines] --> E[enclosures: one kind each]
  O[OSM barriers] --> E
  E -->|off the streets' strips, open at the ways| B[Barrier lines in the tiles]
  B --> R[render: each chunk's solid mesh]
  B --> A[crash material]
  B --> W[walls stored once, with what they are]
  W --> P[physics, walkers, sight]
  X[Breaches, saved] --> P
  X --> R
```

- **The barrier path, extended.** Enclosures are `Barrier`s with new kinds. `buildWalls` and
  `barrierWalls` already cut them into walls, open them over a bore at their level and hand them to
  the spawns, the lanes and the parked spots. A second collision path would have to repeat all that.
- **Walls stored once.** A tile stores today each wall that stops people and vehicles twice, in
  `walk` and in `drive`: 1,023,146 walls of the map's 3.12 M and 3.69 M. Enclosures are all such
  walls. So every wall moves to one list, each with a byte of flags: whom it stops, and what it is.
  `wallsNear` asks it for one kind at a time, in the build's memory as in the file. Measured on the largest tile, −7_−3, with every NC5
  enclosure in it (99 km):

  | Tile −7_−3, gzipped (cap 700,000 B) | Bytes |
  |---|---|
  | today | 641,046 |
  | with the enclosures, walls stored as today | about 758,000 |
  | shared walls stored once | 559,871 |
  | shared walls stored once, with the enclosures | 639,827 |

- **What a wall is.** The same byte says low (seen over), fence or hedge; a wall with none of them is
  solid. `wallsNear` answers it on the wall beside its level. `inSight` and the breaking rule read that and
  nothing else.
- **Breaches** are a saved resource, a list of `{ x, y, r, since }`, with no wall's index in it. The queries
  made for a body take the list and cut the breached part out of a fence or a hedge.
- **Drawing** joins the chunk's `solid` mesh in vertex colours: no new material, stand-in or draw
  call. A breach made or mended rebuilds the one or two chunks it lies in; a chunk's buildings, its
  heaviest piece, take 3.0 ms at the slowest in Sarzana
  ([Buildings](../architecture/render-buildings.md)).
- **Format**: one change of `MAP_VERSION`, to 17, with its upgrader: the byte that says whom a wall
  stops has room for what it is.

### Considered and rejected

- **Walls worked out from the lines at load**, as a trunk's square is, takes the same tile to
  602,018 B. Rejected: the lanes' bake, the spawns and the walls' order would need the same rule in
  the build and in the game, to save 38 kB that storing the walls once already wins back.
- **Enclosures at the street's edge**, as the city walls stand: half the kerbside spots go even with
  them 1.25 m past it ([Beside a street](#beside-a-street)).
- **Breaking a whole piece** by its index: pieces are up to 16 m long, so a Panda would open a gap as
  wide as a house, and cutting them to a car's width would multiply the walls.

## Assumptions

- The gates' gaps in the NC5 are real openings (inferred from how many homes can be reached).
- Drystone lines are mostly terraces (guessed, from where the mountain sheets draw them). Slice 3
  looks at a few on the orthophoto before it leaves them out.
- The heights and energies are design values, as no source gives them.

## Costs

- **Pinned inputs**: the CTR's and the DBT's divider lines and two more NC5 layers, so slice 3 needs
  `pnpm fetch-rt`, `pnpm fetch-lig` and `pnpm pin-raw`. The user is asked before the pin. The sources
  and their licences are ones the map already credits.
- **Build memory** is the tightest budget: PR #346 gives a peak of 2.85–2.96 GB of 3 GB. Slice 1
  frees the second copy of a million walls before slice 3 adds its own.
- **The map moves**: some kerbside spots go, and lanes beside a moved enclosure are fitted again.

## Acceptance

- **The surveys' lines stand** (map check): 95% of the surveyed length that lies outside buildings,
  the streets' strips and the openings is within 0.3 m of a built enclosure of its kind.
- **None in the way** (map check): no enclosure stands nearer a street than its strip. At most 1% of
  the walkers' line is blocked. `pnpm map-diff` shows at most 5% of the 22,495 kerbside spots lost,
  and no traffic edge lost.
- **Homes can be reached** (map check): at least 90% of the villette on ground surveyed at 1:2000 or
  1:5000 can be reached on foot from a road.
- **Nothing invisible**: every `wall`, `fence` and `hedge` in a chunk's tiles is drawn, on both maps.
- **Breaking**: a Panda stops at a fence at 18 km/h, breaks it at 22, and leaves a 50 km/h crash at
  46 ± 1. A wall holds at any speed. A walker passes the breach. A restored save has the same
  breaches, and one 401 m away is gone.
- **A break is noticed**: a Panda through a fence at 22, 50 and 100 km/h, and through a hedge at 12,
  50 and 100, sounds each time, no quieter the faster it goes, and takes damage by the speed lost
  alone. A walker in range looks at the 50 km/h one.
- **Sight**: a killing is seen over a garden wall and through a fence, and not through a hedge, but
  through a breach in one.
- **Budgets**: largest tile under 0.7 MB, build peak under 3 GB, first frame under 0.9 s, no frame
  over 30 ms on `pnpm playtest drive`, a breaking crash included. The PR gives each beside main's.
  Amended (2027-01-02, issue #491): the start heap, held to 150 MB for slices 1–4, has no limit.
- **The user's verdict** on `pnpm playtest shots` at Sarzana's and Aulla's villette, a farm and
  Cesena, by day and at night, beside today's.

## Slices

1. **Every wall is stored once.** One list with its flags in the build, the format and `wallsNear`. Checks: `pnpm map-diff` shows the same walls, every query answers as before, the
   largest tile under 0.58 MB. It changes nothing the player sees, and gives the next map part its
   headroom.
2. **OSM's walls, fences and hedges stand and are drawn**, on both maps, with no new input. The
   kinds, the streets' strips, what a wall is, sight, look and sound. Fences and hedges are solid
   until slice 4. This ends the invisible walls. Depends on 1 and on PR #346, whose `besideStreets`
   and wall drawing it reuses.
3. **The surveys' enclosures.** The CTR's, the DBT's and the NC5's lines, fetched, pinned and read;
   OSM's duplicates dropped. Checks: the surveys' lines, homes reached, kerbside spots, budgets.
   Depends on 2; the riskiest for the build's memory.
4. **Fences and hedges break.** The energies, the breaches, their save, their drawing and sound.
   Depends on 2, and can run beside 3.
5. **Cesena's enclosures**, from Emilia-Romagna's DBTR (`DIV_GLI` and `MDV_GPG`, CC BY 4.0). Its
   extraction form sends a link by e-mail, so the user requests the data. It starts with this page's
   probe on that data, as nobody has yet seen how much it maps. Depends on 3.

## Terms

For [GLOSSARY.md](../../GLOSSARY.md), written by the slice that first needs each:

- **Enclosure** (slice 2): a garden wall, a fence or a hedge, a `Barrier` of one of those kinds.
  Avoid: plot, boundary, railing (a balcony's).
- **Street strip** (slice 2): the ground beside a carriageway that enclosures keep off, for the
  people who walk and the cars that park there. Avoid: verge (the walkers' line), kerb (a bore's).
- **Breach** (slice 4): the gap a vehicle leaves in a fence or a hedge, until it mends. Avoid: hole,
  opening (a gate's or a way's).
