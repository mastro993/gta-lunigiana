# Profiles: chains, junctions and decks

Modules: `profiles.ts`, `profile-fit.ts`, `deck-humps.ts`, `chain-order.ts`, `chains.ts`, `lifted-runs.ts`, `grid-claims.ts`, `terrain.ts`, `rail-levels.ts`, `road-levels.ts`, `junction-reach.ts`,
`path-pass.ts`.

## Chains and lifted runs

### Chains and the ends of decks

- Pieces are chained through nodes where exactly two ends meet, and the rail's on through its
  switches too ([Rail chains through switches](#rail-chains-through-switches); `chainsOf` in `chains.ts`). Each chain is resampled every 4 m from the ground
  and smoothed with a moving average. Bridges and tunnels are straight between their ends
  (`levelLifted` in `lifted-runs.ts`), and each end takes the ground 4 m out of it when that is
  nearer the line's level (a tunnel's the lower, a bridge's the higher): at the Ugliancaldo tunnel's
  west portal the terrain model climbs 3.6 m up the hill's face, and the rail's 2.5% grade limit
  carried 1.2–1.6 m of it 600 m along the line past Equi Terme; a bridge end on the slope of the
  Lucido's bank pulled Monzone's line 0.7 m under the ground.
### A rail tunnel's mouth

- A rail tunnel's mouth takes the ground at the foot of that face (`Spec.faces`, the rail's pass):
  out along the line at grade, past the 4 m, while the ground falls away more steeply than any
  pass's grade limit (`FACE`, the service and track roads' and the paths' 20%), the samples between
  on the line from the mouth to the foot, the cutting's floor. Liguria's DTM, interpolated from the
  NC5's heights, sees no cutting, and climbs 14–19 m over the 32 m before Vezzano Ligure's two
  Pontremolese mouths (206182859 at (−18336, −3160), 54567426 at (−18332, −3174)): read 4 m out,
  they took 35.4 and 41.5 m, the line climbed into them at 2.5% from 24.4–25.3 m to 28.6 and 29.4 m,
  and its grade changed 4.0 and 4.2% over 20 m there (lines 4 and 2, `railway.map-test.ts`); they
  now take the foot's 25.6 and 25.5 m, and stand at 24.6–25.1 m. A foot the ground past it climbs
  back over by half the face's height, within the smoothing window, is a gully's floor, which the
  line crosses on a bank, not a cutting's: the mouth keeps the ground 4 m out (`profiles.test.ts`).
  A cutting's approach runs on at its foot's level: over the 100 m past Vezzano Ligure's feet the
  ground's highest stands 0.6 and 0.2 m under them; no rail mouth of the four regions has a gully
  before it, so that guard moves nothing today. The rule is the rail pass's: ground falling 20% a
  metre along a line whose grade limit is 2.5% can only be the face over its cutting, but along a
  road's (6–20%) it may be the valley's side under a bench its OSM line misses. At the SR445's east
  mouth by Groppoli (552592651) the ground under its line falls 17.6 m over the 25 m to the foot and
  7.2 m more within the 60 m past it, where the road's fit runs at 155.5–162.8 m: taken to the foot,
  the mouth sank from 159.9 to 152.2 m into a V, the approach falling 14.8% into it where it climbed
  14.8% up the face, and the gully's guard does not hold it, as the ground past that foot never
  climbs back over it. On Lunigiana the face reaches past the 4 m at 11 road mouths, their feet
  1.0–13.8 m under the 4 m reading.
### Bores and decks split into pieces

- A tunnel that OSM splits into pieces in a row (where its tags change) is one bore, straight from
  portal to portal, and so is a road's bridge: taken piece by piece, the joint of the SS63's
  two-piece bridge over the Rosaro at Soliera fell toward the ground 12 m under it, and the deck
  sagged 4.9 m there (12% and 6%), so a walker crossing it stayed 0.5 m under the deck; and the
  joint inside the Galleria del Lupacino, at its 140 km/h limit, took the hill's 391 m. So is the
  rail's bridge of two pieces in a row, one deck, as a road's (since issue #19): kept a deck a
  piece, the Pontremolese's second track's joint between 1045531416 (175 m) and 92904328 (391 m)
  stood at 79.8 m, 5.6 m under the line between the deck's ends, a 4.49% grade change over 20 m; it
  now stands at 87.7 m, and no line's grade changes more than 3.48% over 20 m (the Genova–Pisa's
  lines 3 and 5 at (−17447, −4290)). With it Monzone's bridges over the Lucido (140780341/47,
  140780342/32) rose 0.9–1.1 m, the line through the station now keeps within about 0.4 m of the
  LiDAR ground, where it sagged up to 1.1 m under it, and the Lucido bridge
  83729863/140780336/140780348 at (−1600, 2700) rose up to 2.3 m.
### A bridge and a tunnel joined end to end

- A bridge and a tunnel joined end to end are straight too, before the fit, from the outer end of
  the one to the outer end of the other (each deck still ships between its own ends, at the fit's
  levels, straight but where it keeps to a twin track: [Profiles: rail, overpasses and twins](profiles-crossings.md#twin-tracks)): the ground at their joint
  is the hill's face over the mouth or the valley's side under the abutment, and 4 m out of either
  is the other's, the hill over the bore or the valley under the deck. At Santo Stefano di Magra the
  Pontremolese's two tracks run off their decks straight into their tunnels (206182854 into
  206182859 at (−18112, −2984), 86258947 into 54567426 at (−18101, −2997), 15 m apart): read so,
  their joints stood 4.7 m apart in level.
### Chains that end inside a tunnel or on a deck

- A chain of the rail that ends at a node only bridge or tunnel pieces touch (a switch in a tunnel,
  a crossover's switch on a deck, a dead end in a tunnel; `insideNodes`, `Spec.inside`) ends at no
  portal or abutment: it takes the level an earlier chain set at either end of its deck, else its
  other end's. North of Aulla a Pontremolese switch in a tunnel took the hill's 114.9 m and humped
  the line 5.5 m over about 700 m, the line being at 99 m there, and a crossover's switch on the
  second track's deck over the SS665 took the valley's 71.8 m and sagged that track 4.4 m. An end
  the play area's outline cuts (a chain's end with no id) takes its other end's level: the ground
  there is the hill over the bore or the valley under the deck: the Lupacino, cut at x 6700, took
  the hill's level at the cut and fell 3.7% to its portal.

## The order chains are fitted in

- Within each pass, the next chain profiled is the longest one that touches a node an earlier
  chain already set, else the longest left. Elevations spread along the network from where it is
  pinned, so a short link is not pinned at both ends by chains fitted apart (a lane in Codiponte
  between two levels got a 93% straight line that way). Where a pass leaves a bridge short of its
  clearance over a road a chain fitted after it holds (`unmet` in `road-levels.ts`, 0.1 m under it),
  the pass is fitted again from where it began (`save` and `restore` in `profiles.ts`), the bridges
  now rising over that road from its natural level, as over a road of a later pass: up to 3 times.
  The coast's A12 carriageways, longer than the A15's, are fitted first, and the A15, pinned by its
  junctions, dipped short of its 5.5 m under the deck 84164887; refit, it clears, and the A15's
  viaducts at Aulla, 10 km on, keep their levels: a rule that raises every bridge over a road fitted
  after it moved the SS63's bridge at Comano 1.4 m, over the lane check's bound, and one that put
  the road under every bridge first moved the A15's twin viaducts at Aulla up to 8 m.
- Once every pass is fitted, a deck or a bore whose end an earlier chain pinned asks its two ends'
  junctions to make room, and the roads are fitted again from the start, up to 3 times
  (`road-passes.ts`, `deck-limits.ts`, issue #244). A road fitted first sets the junction a deck
  ends at, or one a few metres from its end, at the ground, and the deck's own fit cannot move it:
  the deck stands short, or its end rises and the road from there to the junction is drawn straight,
  however steep. Two kinds of end ask: both ends of a bridge short of its clearance over a road, or
  of a tunnel short under one, by more than 0.1 m (`short` in `road-levels.ts`), and an end a road
  at grade leaves past the steepest grade its fit draws and past the ground's own climb. Each asks
  the level its clearance gives it (`Ask` in `deck-humps.ts`): the whole of it where the road from
  it is too steep, else its share, less the further it lies from the crossing than the deck's other
  end; and the junctions round it are fitted within reach of that level (`limits`, [Junction levels](#junction-levels)). By Santo
  Stefano di Magra the track bridge 99473194 stood 1.94 m over the A12, pinned at both ends; at
  Sarzana the SS62's deck 301036802 ended 3.8 m from a junction the primary 871112399 had set at the
  ground. A deck that clears as first fitted asks nothing: asked of every deck, the roads round the
  coast's bridge 160009179 over the A12, which it clears on its hump, rose by up to 7.9 m; and asked
  whole of both ends, the far end of Cesena's service bridge 1202071335 rose 8.0 m, where its share
  is 2.45 m. Where the ends' shares together still leave the deck short, as they do off its middle,
  the end nearer the crossing asks what is missing there too (`madeUp`, issue #297): moved by their
  shares alone, that bridge, crossed about 10 m from one end of its 62 m, went from 4.42 m over the
  road under it to 4.83 m, of 5.5 m. An end that is no junction, where the deck's own road runs on,
  keeps what it asks as a bound of that road's fit (`bounds` in `deck-limits.ts`), as that bridge's
  near end does.
- A bridge's end asks too, whatever it crosses, where it stands lower than the roads at grade from it
  can climb from within their grade to a node within 30 m (`KNOT`) along them (`onBank` in
  `deck-limits.ts`): it lies on the face of a bank, whose climb is no road's. OSM ends the SS330's
  viaduct at Albiano (1022228595) 20 m short of the roads on the top of the Magra's bank. Its end took
  the ground there, 33.5 m, 6.6 m under those roads, and the ramps climbed to them at 31 and 60%,
  folded over the bank; it now ends at 37.5 m, and they climb 15%. No other road bridge of Lunigiana
  or Cesena ends so (2027-01-02).

## Rail chains through switches

- The rail's chains run on through its switches (`chainsOf` with `through`): at a node where three
  or more tracks end, the two leaving it most nearly opposite, turning 60° or less as a line's walk
  does (`MAX_TURN`, headings over `HEADING_SPAN`'s 5 m, `rail-graph.ts`), are one track, so a switch
  is a sample inside the fit of the track running through it, and only the track that diverges ends
  there, pinned to it when fitted after it. Ended at every switch, each switch took its level from
  the first chain fitted to it, its smoothing window cut there: on a climb a free end stands half
  the window's climb under the ground (1.0 m on a 2% climb, `profiles.test.ts`). At Vezzano Ligure's
  west junction (−18900, −3500) the four tracks coming up from the east, fitted first, ended 1.7–3.8
  m under the ground (111646538 at 22.6 m on 25.0 m), the crossover 423877054 from that switch
  climbed 5.5% to the next track's, and the tracks fitted on west from them, pinned there, bent back
  up to the formation's level: the lines' grade changed past `railway.map-test.ts`'s 4% over 20 m,
  and the ATR 220's cars stood off the rail head on Vezzano Ligure's west-throat crossovers
  (`consist.test.ts`). A track that diverges and is fitted before the track it leaves still ends
  free at its switch (most in Santo Stefano di Magra's yard); a smoothing that read on past a
  chain's end over the natural profiles of the tracks running on, its weight shared among them,
  moved no level by 0.05 m once the tracks ran through (measured on the rail pass alone), so the
  pass has none. Nor does it hold such a chain back until the track through its switch is fitted:
  held so, about half the ends still ended free, each waiting on another, and no check moved.

## Junction levels

### Junction reach

- A junction a road's fit sets stays within reach of each junction already set that a road not
  yet fitted leads it to (`junction-reach.ts`): that road's steepest grade (1.5× its class limit)
  over the way there, along it and on through joints no other road meets, and within 30 m (`KNOT`)
  through junctions not yet set, along every road of them, or the ground's own climb between the two
  where that is steeper. (Stopped at the first junction, the reach missed a knot's far side: by
  (−22214, −911) two junctions 18.5 m of links apart were set 5.8 m apart in level, and the 16 m
  secondary 1571048638 between them climbed 21.1%; it now climbs 15.0%.) A link fitted after both
  its ends were set is the
  straight line between them, however steep: east of Collegnago the fit of a road round a hill,
  one end pinned, left its free junction 3.3 m over the ground, and the 12 m unclassified link
  from there to the junction an earlier fit set climbed 53% where the ground climbs 18%; it now
  climbs 22%. So too of each level such
  a road keeps on the way there, at its grade: the rail's clearance over it (`limits`, `railLimits`
  in `road-passes.ts`, issue #20). The junction 295750004 of the primaries 188216040 and
  1295717961, 3.4 m from the Pontremolese's bridge 617064928 over the primary 1295717964 by
  Vezzano Ligure, stood at 22.0 m, set by the primary fitted before it, and the road, dipping to its
  5.5 m from it, ran 2.27 m under the deck within the levels check's reach. A road bridge over the
  rail keeps its clearance there too: each of its ends at least UNDER_ROAD (5.5 m) over the rail
  less what the deck may fall from the crossing to that end at its class's grade (`ROAD_PASSES`), so
  an end rises only where the deck could not clear the rail from it (`roadLimits` in
  `rail-levels.ts`, issue #24). By Pontremoli's station a oneway fitted before Via Ai Cappuccini's
  16.9 m bridge 285979342 set the bridge's west end, the junction of the two oneways 215519481 and
  542097006 4.9 m from the rail, at 236.9 m on the bank of the tracks' cutting, a pin the bridge's
  own fit could not raise, and the deck stood 3.42 m over the rail 54568025. The junction now rises
  until the deck clears the levels check's 2.5 m, though not the profiles check's 5.4 m, as the
  straight deck rises only 10% from there to its east end. Held at the full clearance at both ends,
  every bridge's end rose: Cesena's Viadotto John Fitzgerald Kennedy and Via Cavalcavia, which
  cleared the rail, by up to 4.4 m. The rail keeps its own grade: the roads meet it at level
  crossings.
### Junction overlaps

- A road at grade keeps the level of each road at grade fitted before it that it meets at a
  junction across that road's surface (within w/2 + `ROAD_PAD` of its centreline, as the game reads
  a road): its junction overlap (`overlapsOf`, `overlapPins` and `stuckOverlaps` in
  `junction-overlaps.ts`, `Spec.meets`). From the junction, each of its samples there is pinned at
  the level of the other road's line nearest it, as written, out to a sample of its own at the
  first point off that surface (found to 0.1 m, and kept in the line as written), so the road
  climbs or falls only from the other road's edge. Pinned at the shared node alone, with its next
  sample 4 m on, a road climbing or falling from a junction did so from the other road's
  centreline: inside that road's carriageway it stood over or under the other with its slope, its
  ribbon laid over the main road, and the game's blend of the two surfaces (`groundZ`) put a step
  in the road fitted first. The terrain under the carriageways ([Profiles: terrain under carriageways and decks](profiles-ground.md)), coming down to the lowest
  road where carriageways overlap, took away the terrain that had held a falling road up to the
  main road's level there, and made such steps more common. Four rules keep the road on its own
  line past the overlap:
  - An overlap's pins hold their own samples alone (`Pin.pulls`): the fit pulls the profile toward
    a pin's level over 30 m round it, and a few pins side by side pulled with their full weight,
    dragging the road past them toward the junction's level.
  - A road still on the other's surface at twice that surface's reach from their junction (`CROSS`)
    runs along it, forking off at less than 30°, and has no overlap: their carriageways overlap
    there only because their widths are rounded up, and held at the other's level along them, a
    ramp off a motorway was pushed off its own ground.
  - A road meets no road that ends at their junction where it carries that road on (the same
    street split into two ways there, turning by less than 60°), nor a side road ending on it where
    it passes through the junction (`metOn`): the surface round such an end is that road's end, not
    a carriageway the road crosses, and held to it, the far half of a split street and a through
    road past each side road ending on it were held flat at the junction's level.
  - An overlap the fit leaves steeper than the pass's relaxed grade on leaving it lets go, and the
    chain is fitted again without it: there the road meets another level close by, another road's
    junction or a tunnel's portal pinned, or a deck humped over a clearance, and the overlap left it
    too little room to reach it.

  Limits stay. A road's ribbon is level across its line, so where it meets a road on a grade its
  edges stand off that road's surface by about the grade times its own half width (0.25 m for a
  5 m road on a 10% road), more where it is the wider road. A road forking off at a shallow angle,
  or one let go, still meets the other with its own slope. On ground steeper than the road's
  relaxed grade, a road leaving an overlap reaches its own line only past it, so near the junction
  it runs up to about the overlap's length times its grade off that line (some 1 m on 30% ground).
  Which road is fitted first, and so keeps its own line, is the order of the fit (`grownChains`):
  by pass, then within a pass the longest chain touching a level already set, not the roads'
  classes. The paths and steps at grade, which follow the
  terrain, are not held so.
### Bridges that fork off a bridge

- A road's bridge that forks off a bridge fitted before it, at a vertex they share at one of its
  ends, keeps that bridge's level until its line leaves its surface (w/2 + `ROAD_PAD`), and runs
  straight from there to its other end (`forksOf` and `forkBends` in `deck-forks.ts`, issue #245),
  unless the rest of it would then climb past the pass's relaxed grade, or the deck, so bent, would
  break a clearance of its own over or under a road it crosses. One that forks off others at both its
  ends keeps first to the one it would miss most if it ran straight, and to the other only where the
  line so bent leaves it the grade and the clearances. The game blends or picks one of the two decks
  where they overlap (`groundZ`), so a ramp falling from the shared vertex itself
  stood far enough under the other deck, where its line left it, for a car on it to be on the other
  deck: the ramps 182148403 off the A12 and 225715149 off the SS1, falling 11–13%, left it
  2.2 and 1.8 m under it. Unlike a road at grade forking off at a shallow angle (above), which
  would leave its own ground, a deck is held along the whole overlap.

## The fit

- The profile is then fitted to a grade limit through hard pins: elevations already set at shared
  nodes by earlier chains, and the rail's, the overpasses' and the junctions' bounds. The fit is the
  midpoint of the two grade envelopes, so cut and fill split evenly. A bound the fit breaks (a road
  under its minimum, or over its maximum) is pinned and the fit redone, the pin held within the
  grade of the broken bounds beside it with no other pin between (`heldPins` in `profile-fit.ts`): a
  minimum raised to the reach down from them, a maximum lowered to the reach up, so two bounds
  broken side by side are met within the grade, not in a step. None is moved past what every other
  pin and bound, each at its own level, allows within the grade (`reachOf`): a minimum is raised no
  higher than the reach of the maximums and of the pins that are no bound (a junction's, a chain's
  end's), the maximum at its own sample among them, which the fit checks no more once the sample is
  pinned; a maximum is lowered no lower than the minimums' and the pins'. And none is raised from a
  junction's pin, whose level is set. Raised past a junction's reach, a bound of the SS330's ramp
  1388645825 at Albiano, its twin's 34.25 m 5.7 m from a junction pinned at 33.52 m, took the reach
  down from its twin's 40.16 m 11.9 m on, 38.37 m, and left the junction's 5.6 m link 1250443404
  climbing 87%; raised past the maximum at its own sample, a track's minimum beside its twin left
  the rail 206182844 falling 3.9 m in 5.6 m (36.6%) at (−19005, −3660), 111752500 beside it 48.3%,
  and the twins 206182846 and 111752500 3.63 m apart at (−19011, −3655): 60 pairs of tracks side by
  side stood more than 0.3 m apart, 56 with every bound held, as before the rule (review of issue
  #20; they fall 5.8% and 14.8% again). Pinned each at its own level (issue #20), the A12's Livorno
  carriageway left its Vara bridge (60208802) at its end's 29.56 m, 5.5 m over the road under it,
  and fell to 28.06 m 4.2 m on, its twin's level less 1.5 m (`TWINS`): 36%, and 24% over 8 m; the
  A15's 86257880 fell 2.9 m in 4 m off its deck onto 130432284, and the A12 at (−14607, −6387) 7.25%
  over 100 m off its deck 23339993. They now leave their decks at 6%.
- Where the fit strays more than 4 m from the smoothed ground, the grade limit within 60 m is raised
  in 10% steps, up to 1.5× the class limit (`RELAX`), but for motorways and trunk roads, whose pass
  never loosens it (`relax` 1 in `ROAD_PASSES`, issue #19), as on an embankment: the A15's Parma
  carriageway at Calcinara, at grade over a dip the survey reads 13 m under its twin 12 m beside it,
  relaxed, climbed 8.5% over 8 m and 6.7% over 100 m into it and out. Junction-reach links take
  their pass's `relax` too.
