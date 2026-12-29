# Known data limitations: failures accepted by the user

## Cesena's footbridges and two of its tunnels stood too near the ways they cross for the level check

Measured before the paths' and steps' bridges and tunnels were fitted (issue #19), when a footbridge
ran straight between its ends at the terrain's level ([Paths and steps](profiles-paths.md#paths-and-steps)):
within 4 m of where they cross, 57046028 stands 2.17–2.34 m over Viale Europa and Via Arturo Carlo
Jemolo at (−296, 563) and 2.18 m over the path beside them, 137735218 and 137735231 1.90 and 1.68 m
over Via Riccione at (−684, 470) and (−687, 485) and 1.09–1.64 m over the Ciclovia del Savio and Via
Riccione's footway at (−680, 471), (−663, 477) and (−665, 492), and the Passerella dell'Ippodromo
23775268 2.27 m over the path under it at (−683, 1001); the path bridge 683510421 even lies 0.72 m
under the Sottopasso Cervese, the path it crosses at (763, 629). The pedestrian underpass 69488617
runs 0.68 m under Via Giuseppe Di Vittorio at (−1243, 440), and the car park ramp 68296970 stayed at
its square's level, 0.24 m over Via Piazzale Sanguinetti at (586, 579), until a tunnel took its
bound from a road at grade of its own pass over it (issue #20). Within 2 m the level rule takes the
two ways for one level: from the footbridges over Via Riccione, or the underpass under Via Giuseppe
Di Vittorio, a person can get into a car on the road under or over them, and a car on the road
brakes for someone on the footbridge over it or in the underpass under it, can hit them, and they
run from it; on the footbridges and the paths under them people step apart as if they met
(`levels.map-test.ts` lists each crossing by its two ways' OSM ids). The path pass now fits them
over and under what they cross, and Cesena's 683510421 stands 4.5 m over the Sottopasso Cervese
(22776463), which lay 0.72 m under it; `levels.map-test.ts` leaves out a crossing on a path's or
steps' bridge or tunnel that no fit of the pass could clear: from each of its ends that meets a way
at grade, at 30% (`RELAX` × `PATH_PASS.grade`), measured from the crossing and from 3.49 m (`REACH`
− `STEP`) back toward that end; the way at grade it crosses, a path or steps the pass fits from its
clearance there (issue #20), from each vertex it shares with another way at its class's
`APPROACH_GRADE`, as far as a vertex pins it, and any other way at its level. Read rigid, the paths
at grade let the check leave out crossings the pass fits, and two of its bugs behind them (the
looser of two clearances on one sample held, and a bound past a deck's end). On Lunigiana two are
left out so: the footbridges 1392737825 and 1392737826 over Via Torrione San Francesco (48560613,
−0.10 and 0.42 m apart), whose low ends, pinned at the ground, and the street's node 2.6 m off,
shared with the path tunnel 850576029, hold within 2 m of one another; none on Cesena, the L or the
coast. The knot 1311831120/1311862950 by Via Cospedo, which it left out at 2.40 m on its profile,
stands 2.79 m apart on the ground; the steps 717897184 and 717897185 clear the path 717897178 by 4.0
and 3.9 m. `KNOWN` listed the coast's 463589363/326011444 (1.93 m on the test region), whose bank
path the canal beside it kept from dipping under the deck, which clears on the shipped map (4.09 m),
and listed Lunigiana's micro-mapped knot 1311831119/1311831121 (0.40 m), whose approach leads from
the bore's end 0.7 m away: since a path or steps at grade crossing a deck or a bore is fitted from
its clearance there before the approaches (issue #20), it clears 4.0 m.

## Cesena's car park ramp drops into a garage mapped at grade

The ramp 68296970, a straight 36 m bore (`tunnel`, `layer` −1), runs from the access road 68296965
down under Via Piazzale Sanguinetti (55016697) into the car park's aisle 68301723, which OSM tags
`layer` −1 but no tunnel or covered way, so the build lays it at grade. Since a tunnel takes its
bound from a road at grade of its own pass over it (issue #20, [Roads under and over roads](profiles-crossings.md#roads-under-and-over-roads)),
the bore keeps the clearance under the street, 22 m from its north mouth and 14 m from its south
one, and so lies at 29.3–29.4 m, both mouths 6 m under the ground: the access road falls from 35.4 m
to 29.3 m in its 12.7 m (48%, a service road's limit 20%, 30% relaxed), and the aisle climbs back
5.3 m over its first 30.5 m (17%). No straight bore under the street meets both roads within their
grade; before, the ramp ran at the square's level, 0.24 m over the street. Cesena has no class-grade
check. A garage's aisles tagged as a tunnel, or a bore fitted sample by sample as the paths' are
(`ramps`), would let the ramp descend inside its bore.

## Via Gioco di Sopra at Gragnola runs through a garage

OSM maps the road as a 52 m tunnel (261445424, `layer` −1) under Via Nuova and the railway, its west
end 4.5 m north of the road, through the garage beside it (2019 CTR −284056253205744, which stands
where the 2010 and 2024 orthophotos show it), so the build opens that mouth as a covered way under a
house. The line also gives the road its 10.4 m: of its 9 width stations, 7 cross Via Gioco di
Sopra's own surface at grade on a slant and 2 stand on Via Nuova's. The 2019 CTR and LiDAR show two
bridges, not a tunnel: Via Nuova's deck (`AVI` `Livello` 102, `Sede` 063, about 10 m) and the
railway's (about 9 m, which the build already makes a bridge), with about 20 m open between them at
the road's level, and OSM's east end lies about 12 m past the rail bridge. Fixing it is an OSM edit
(issue #128): Via Nuova and the railway tagged bridges over the road, the road no tunnel, its west
node moved onto the road.

## Sarzana's part keeps the failures three rounds of fixes left, listed

**Sarzana's part keeps the failures three rounds of fixes left, listed** (issue #20). After three
rounds of general fixes, the user chose to list what no rule of the build clears on Sarzana's
part as known limits: each check names them by OSM
id, each of which must still fail, so a fix drops it, while any other failure still fails the
check ([Checks: rail and profiles](checks-rail-profiles.md#levelsmap-testts)).
- Two crossings stand within the level rule's reach (`levels.map-test.ts`'s `KNOWN`), the four
  where the level rule took the two ways for one level cleared since (issue #247). The bus's 5.53 m
  half-diagonal (issue #174), past the truck's 3.99 m, reaches one, still over the 2 m rule
  but inside the check's 0.5 m margin: the SS63's bridge 48966619, which the bus drives, 2.26 m
  over the SP25dir (883152665). The other is the track 140773011 at grade 2.35 m over the railway's shallow
  bore 140772193 at (−11811, 5263), its profile fitted under the terrain that stood over it there
  and held it 2.5 m up.

Pieve San Lorenzo's underpass (756577583), whose joint with the road out of one mouth
(1191727402), 0.9 m over its floor, `joints.map-test.ts` listed before, reads on its level since
that round.

## Pontremoli's part keeps the failures three rounds of fixes left, listed

**Pontremoli's part keeps the failures three rounds of fixes left, listed** (issue #24). As for
Sarzana's part (above), the user chose to list what no rule clears after three rounds of general
fixes: each check names them by OSM id, each must still fail, so a fix drops it.
- Via Ai Cappuccini's bridge 285979342 by Pontremoli's station stands 5.25 m over the rail
  54568025 at (−19569, 23882), where `profiles.map-test.ts` asks 5.4 m: a straight 16.9 m deck from
  the junction the oneways 215519481 and 542097006 pin on the bank of the tracks' cutting, 4.9 m
  from the rail, to its east end at 241.2 m, which the junction-reach limit (the rail and 5.5 m,
  less the class's grade back to the end, [Junction reach](profiles-chains.md#junction-reach))
  leaves 0.15 m short; over its twin 417607892 it clears (5.58 m). Held at the full clearance at
  both ends of every bridge over the rail, it cleared, but Cesena's viaducts over its tracks rose
  up to 4.4 m.
- The rail 417863522 stands 1.0 m over the ground at (−21000.4, 23949.6), 0.5 m past the east
  end of its bridge over the track 210633854's bore (`rail.map-test.ts`): the Fosso dell'Ardoglia
  (788274659, sized 4 m) runs under the bridge at 58°, and its bed node (−21004, 23948), 2.2 m
  off its line, which no claim writes, is a corner of the 4 m cell the at-grade track enters.
  The 2023 orthophoto shows an embankment unbroken past the bridge.

## The coast's part keeps eight limits that no rule for every feature alike clears

**The coast's part keeps eight limits that no rule for every feature alike clears** (issue #21).
The checks list the first five (by OSM id where they read features, each of which must still fail,
so a fix drops it, while any other failure still fails the check: [Checks: the built
map](checks-built-map.md)), the footprint critic the next two and the playtest the last. The
part's first build listed four more, which rules for every feature alike cleared: the footway
677363075 under the Genova–Pisa's two bridges 126256406 and 236531210 (the rail bed's hold of a
path's cut under a deck), the residential road 45482721's wall (the opening of a deck's walls),
the outline junction of 159555354 and 596454748 (the traffic graph's clearance) and the tertiary
1022894442 (a deck's hump over what it crosses), each described where its rule is, [Profiles: rail, overpasses and twins](profiles-crossings.md),
[Walls under the decks](walls-under-decks.md) and [Road graph](graph-trees-spawns.md#road-graph).
- **Cà della Vacca's parking spot is Castelnuovo Magra's** (`map.map-test.ts`'s `NO_PARKING`). Cà
  della Vacca (616625011, Fosdinovo's part's) has one kerbside spot, (−9181.1, −5934.1), 401 m
  from its node inside its 440 m disc, which the district of Castelnuovo Magra now names: the
  town's node came into play 1.3 km south and its 1,170 m disc, fitted to its buildings out to
  `TOWN_REACH`, holds the spot at 0.85 of its radius against the hamlet's 0.91. Three rounds on
  the fit (`districts.ts`) did not clear it without pulling every town's disc in: `TOWN_REACH`
  1000 m names the spot the hamlet's but takes Sarzana's disc from 1,090 to 830 m and Aulla's from
  1,030 to 840 m, which the user's 1200 m gave back (issue #19), a village cap of 500 m changes
  neither disc, and a town cap of 1100 m leaves the spot the town's (0.909 against 0.911) while
  1000 m cuts Sarzana's and Aulla's to 1,000 m. The check asserts it still has no parking.
- **Tenuta di Marinella is out of the traffic's reach** (`map.map-test.ts`'s `VILLAGES`). The
  hamlet (OSM 1200249176) stands 233 m from the nearest traffic, so it is left out of the list;
  the part's 33 others meet its 80 m.
- **Ameglia's pontoon 1382979303 cannot be walked onto** (`coast-shore.map-test.ts`'s
  `KNOWN_PIERS`), after three rounds. OSM draws the landward end of the 1.5 m pontoon (x
  −12679…−12644, y −11038…−10934) 2 m short of the bank, in 0.35 m of water, under a river polygon that
  runs 5 m over the bank, so `pierDeck` stands the end 1 m over the water, and the walker, set
  down on the dry ground 2 m past it, wades to the deck's end, where the walls under it (level
  −1.5 m, 1.4 m under its footing, inside the level rule's 2 m) stop it. Round 1 had the check
  read the game's water where a polygon overruns the ground, so the walker starts on the dry bank;
  round 2, a longer `PAST_END`, does nothing (the polygon holds the first 5 m past the end); round
  3, a dry test in `pierDeck` that reads the ground against the polygon's level, made it worse:
  Liguria's DTM reads the estuary at the quay's height, 2.0 m at this end where the carved ground
  stands at 0.43 m, so the end rose to 2.0 m, 1.6 m over the ground the walker reads, and the
  walls under it stayed (it was reverted). A rule would have to read the ground the tile pass
  carves, which comes after the pier's level is set.
- **The verge of the service bridge 205066208 floods in a spate**
  (`src/sim/__tests__/water.map-test.ts`), after three rounds: its deck (0.6–0.7 m)
  stands over the 18 km² canal 135653587, 120 m above its mouth in the Magra's estuary polygon,
  whose spate stands 1.05 m over a bed of −0.5 m in the canal's 4 m line, 0.42 m over the deck,
  where the NC5 draws its last 300 m 8–24 m across (7.1 m would clear it). Round 1, the canals'
  measured widths (4 m), cleared the bridge 108369902 over the same canal 160 m up; round 2, the
  estuary polygon's width (median 170 m) for the Magra's line, brought the spate to 1.07 m a.s.l.
  and cleared the Colombiera 162856704, but a reach of 85 m is past the tile's halo (32 m) and
  `w` is one number a way; round 3, the flow width of every river polygon's waterways
  (`Water.span`, [The flow width of a river polygon's waterways](water-areas.md#the-flow-width-of-a-river-polygons-waterways)),
  cleared the Colombiera, the 19 boardwalks and paths over the estuary marsh (decks 1.0–2.2 m, x
  −13407…−12130; with a width that kept the circle out of the polygon's islands, the spate stood
  1.09 m a.s.l., 0.09–0.11 m over four decks of 1.0 m; with the islands' share taken off the
  circle, none) and Sarzana's closed footbridge 93746068 (0.11 m under the spate
  at (−17922.5, −2696.9) before), and gives the canal's two vertices in the polygon 247 and 280 m,
  120 m below the bridge, which it does not reach. No rule of the OSM data or the polygons does,
  and the NC5's channels are not among the raw inputs.
- **Luni's station is 45.7 m long**, shorter than a train, the ATR 220's 55.6 m
  (`railway.map-test.ts`'s `SHORT`), and its
  eastbound platform is a walkway ([The railway in the map](railway.md)), so only the westbound lines call there. OSM draws the
  platform 88 m long (way 1426257733, and 1426257737 on the other side, 109 m), but the steps
  of the footway subway (381510718, 381510721) are drawn across the bands, and their approaches
  lower the ground across the first's south-east half (10.3 m against its 15.2 m top at
  (−9095, −9703)), which `PLATFORM_DROP` cuts off, as Arcola's platform 2 is. The second stands
  3.17 m off the nearest track, past `PLATFORM_EDGE`, so no train's step reaches it.
- **The 1 km line through Marina di Carrara cuts roads that leave the play area and come back**
  (`pnpm footprint-check coast` on the shipped mask). The critic finds 37
  drivable loops, 19 within 150 m of the edge, which the bends cross (Viale Galileo Galilei and
  Via Battilana among them), and 18 longer (Via Moneta 805 m out, Via Monteverde 790 m, Lerici's
  tracks up to 629 m): 30 along the 1 km line (24 on Marina di Carrara's side, 6 on Fontia's) and
  7 at Lerici's cut at x −15000, each road capped where it leaves. The user chose the mask's one
  round of bends, which cleared 29 loops for 0.11 km², over the chain of 24 rounds that clears
  every loop within 150 m (+1.93 km² and about 4,000 of Marina di Carrara's buildings, 1.9 km into
  its street grid: nothing short of Avenza whole clears a cut through a continuous town). Four
  roads leave the OSM box and do not come back: Via della Bandita at (−4600, −7581), the SP28 at
  Zanego at (−15116, −11612) and the A12's two carriageways at (−7388, −12328), toward Carrara.
- **Zanego's cluster of 168 houses is cut by the mask's bend at x −15000.** The critic
  (`pnpm footprint-check coast`) finds 152 inside and 16 outside, the nearest 2 m from the edge
  (−15057.6, −11607.4)…(−15000, −11564.9); the hamlet's node (1073104419) is 235 m inside. The bend
  there holds the SP28 and three tracks, which a thin rectangle (x −15300…−15000) lets out past x
  −15000: the user's rule bends the mask round road loops within 150 m, never round a cluster of
  buildings. Zanego is one of the coast's 33 villages.

## Cesena's checks and the deck-end checks list the failures their data leaves

Each check below names its failures by OSM id and asserts that each still fails, so a fix drops the
id from the check's list, while any other failure fails the check.

- **Cesena's crossings** (`levels.map-test.ts`'s `KNOWN.cesena`, [Checks: rail and
  profiles](checks-rail-profiles.md#levelsmap-testts)): a micro-mapped knot of paths in the
  expanded region (1442543982 over 1442544012 and over 1442547826) and, within the bus's 5.53 m
  reach, the tertiary 28972899 over the railway 183061409 and the path 841400855 over the path
  840414820. `cesena.map-test.ts` lists the three road crossings its profiles leave short: the trunk
  bridges 24777299 and 164195764 and the primary bridge 28971586.
- **Decks climbed from under, and deck ends shut** (`under-decks-cesena.map-test.ts`, [Checks:
  decks and tunnels](checks-decks-tunnels.md)): a footpath or a road climbs from under each of the
  trunk bridge 24777298, the tertiary bridge 53601607 and the trunk bridge 188445047 up onto its
  deck (39.8 m or more along it), and the end of the primary bridge 28174657 stands against a wall of
  the data.
- **Deck ends that lift a walker** (`deck-end-lifts.map-test.ts` and
  `deck-end-lifts-cesena.map-test.ts`): on Lunigiana, at the SS1's fork by Sarzana (the primary
  bridge 86257908) the surfaces of two roads at grade blend into a ramp 5 m high over less than a
  metre; by the service bridge 100468174 the motorway's carriageway reaches 4 m in under the road's
  edge, too far in for a wall on it; by the service bridge 653819480 the walker crosses the road's
  edge where its own verge's walkers do, which the build keeps open (`waysOnto` in `end-steps.ts`);
  and the steps bridge 717897184 and the path bridge 717897185 lie in the micro-mapped knot by
  Aulla. On Cesena, the residential bridge 69810798's last end is the same case as 653819480's.
- **Cesena's primary bridge 29714176** is cut by the map's southern bound, so its parapets
  (`parapets.map-test.ts`) are excused there.
- **A bus at the SR445's tunnel mouth** (`lane-climbs.map-test.ts`): the road 552592649 steps up
  0.5 m within a metre at the tunnel's mouth, short of the 36% a bus starts on over its wheelbase
  but too sharp for its nose. Closed to buses for it, the SR445 would lose them.
- **Cesena's salt pans and Savio** (`water-areas.map-test.ts`): the coastal salt pans by Cervia (a
  level under a metre) sit in ground the 4 m grid reads at or under the sea, and the Savio's
  polygon where it meets the sea has its bed under the sea's level, so the lake checks skip both.
