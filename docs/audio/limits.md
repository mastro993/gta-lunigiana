# Known limits and tuning

## The mix and the levels

- **Traffic close by touches the limiter.** Traffic passing close and honks play over gain 1, so
  the limiter takes a few dB while they sound and the rest of the mix dips that much with them,
  with or without the weather: by the spawn in a storm an Ape at full throttle 2.5 m away took
  1.55 dB (1.19 dB on the same pass before the weather, revving less), a laden truck 3 m away
  3.75 dB (3.67 before), and a truck's and a Panda's honks 12–15 m away up to 5.8 dB. The
  weather's own sounds took none; the player's own horn and siren, held at their 2 dB cap, take
  none alone and at most 0.7 dB over their engine at full load, 1.1 on the tractor
  ([Calibration and mix](calibration.md#the-calibration-table)).
- **A cabin's balance is a car's only on the whole.** Its flat 22 dB under a 2 kHz lowpass takes,
  A-weighted, within 2 dB of what cars measured with the windows up for any kind of sound
  ([Inside a vehicle](hearing.md#inside-a-vehicle)), but band by band it is off: the cars let the
  bass under 250 Hz through 3–8 dB louder (14 dB of loss at 63 Hz against 22), 1 kHz 5 dB softer
  (27.5 against 22.3) and 8 kHz 14 dB louder (32 against 46). So thunder's and an engine's rumble
  through a cabin is thinner than in a car, and a horn's middle louder. The cars measured were
  three from 1972–74; a newer car's body may keep out more.
- **Beds against traffic.** Compressing the beds at their level lifts a quiet valley more than a
  car 10 m away (whose 20 dB of spreading stays physical): a car cruising past 10 m away stands
  some 10 dB over a village street's bed on the meter and 6 dB over a meadow's, not the physical
  20–30.
- **The own engine's range** is the voice's: idle to the redline under full load spans 17–26 dB
  (RMS), so with the cabin idling near −29 to −31 dBFS the Giulia peaks near −10.6 pulling away.
- **A worn engine masks as new.** Masking and the voice caps count what damage takes off an
  engine's gain (`engineQuiet`), not its duller tone (`WORN.dull`), so a battered car is culled a
  little later than it should be.
- **A clunk's level is estimated.** The suspension bottoming out plays at 85 dB(A) at 1 m at
  5 m/s, a guess with no recording measured; nor does it depend on the model beyond the truck's
  lower bump stops.
- **The tyres hear a car's skid, not each wheel's.** The sim reports every sliding wheel; the
  audio plays one voice per car, at the most any wheel went past grip, the fastest any slid, on
  the surface of the one furthest past, from the car's centre of mass.
- **Heavy tyres on wet and snowy roads rest on few measurements.** A truck's or a bus's tyres
  hiss as loud as a car's over their louder roll, so a wet road adds 40–60 % of a car's gain:
  Freitas et al. 2009 measured one two-axle and one multi-axle truck gaining 7–67 % of what cars
  did, whole vehicles with their engines. On snow the tyres are tuned by rendering to cars passing
  (4.1 dB(A) under dry asphalt at 50 km/h and 2.3 at 90, the tyres alone, against Danilevičius et
  al. 2023's 4.5 and 1.7, whole cars), and heavy tyres take the cars' law, unmeasured. Rutted snow,
  measured nearly as loud as dry asphalt, sounds as fresh snow does.

## Propagation and reverb

- **One edge.** Only the worst edge on the path counts, capped at 15 dB: two rows of houses are no
  quieter than one. Trees cost foliage loss but do not diffract.
- **Echoes inherit the direct path's occlusion**, and only rock faces echo.
- **The woods play dry.** A forest's tail reaches 10–16 dB under the direct sound 100 m away
  (Huisman and Attenborough 1991), so a bark, a bell or a crash heard across the woods should
  carry a faint tail, but only streets and tunnels send to the reverb.
- **The reverb is the listener's street or bore.** A source in a street or a tunnel heard from
  outside it plays dry: its tail, escaping through the street's or the portal's mouth, is left
  out. Every street shares one reverb time and every bore another (2.5 s, a starting value under
  the 5.5–6.4 s of long road tunnels); only the send scales. The own car's engine and tyres ring as
  loud in every road tunnel, where a cabin measured 3.4 dB(A) louder in one of 120 m and 6.6 in one of
  5 km (Ren et al. 2024), and the player's own train's wheels, packs and brakes stay dry in a bore,
  where trains' cabins measure 5–6 dB(A) louder (Choi et al. 2004).
- **A wide deck keeps the rain off a road's deck only.** Rail bridges are not looked for (a
  track's deck is drawn 3.2 m across), nor a building's arcade or a loggia; a road
  tunnel's rain fades over a fixed 50 m and a deck's over 2 m in from its edge, whatever the wind.
- **A tunnel's mouth is a point.** A sound leaves a bore from the middle of its mouth, and in a
  short tunnel, where the ways out of its two mouths lose as much, it moves from one to the other at
  once, its pan and its pitch with it (a train's pack by up to 92 cents, in 2 of 720 places round
  the Lucca–Aulla's portals). The voice glides over 50 ms.
- **The pitch follows the source, not its way out.** The Doppler shift takes a source in a bore at
  its own velocity past its mouth, so it runs on as the source comes out, but ears behind the portal
  hear a train still coming up to it as one already leaving: 76 cents low at 80 km/h, from 40 m
  behind it and 30 m aside.
- **A bore's depth jumps round a sharp bend.** It is how far the nearer mouth lies along the bore's
  line where the ears stand, so past a bend it jumps: walking every road tunnel of Lunigiana's map
  metre by metre (2026-12-31), the weather's share moves more than 6 % of full in a metre in 11 of
  578, ten footpaths and a service road, by 39 % at most (the path at (-12241, 6354)). Counting
  the march's own steps along the bore instead jumped in 32, motorways included, as it loses the
  line at joints.
- **Bells at the dev menu's rates:** a new hour's ring cuts what is left of the last, and frames
  that skip minute 0 (the fast rates) miss a ring.

## Weather and nature

- **The air's humidity is fixed for sound:** its absorption follows the weather's temperature at
  the listener but takes the air at 70 % humidity, as the simulation keeps none. Its cutoff strays
  at most 0.36 octave from ISO 9613-1's in air of 60–100 % humidity, 0.64 in hot air of 30 %, and up
  to 1.94 in cold, dry air (−9 °C, 30 %), where the fixed 15 °C air strayed 1.69
  ([Air absorption](propagation.md#air-absorption)). `thunderQuiet` stays as measured at 15 °C,
  while the air from −10 to 35 °C moves a thunder's A-weighted level by −1.2 to +2.0 dB (medians of
  24 renders from 300 m to 8 km).
- **The speed of sound is fixed** at 340.4 m/s (15 °C), by choice: from −15 to 40 °C it would move
  by −5 % to +4 %, a car's Doppler shift at 30 m/s by 10 cents at most and an echo off rock 400 m
  away by about 0.1 s, under what anyone hears.
- **The wind does not bend sound**, so a sound carries as far upwind as downwind.
- **Crickets sing by the sun's height alone:** none by day under thick cloud or in autumn.
- **Cicadas are one species in every tree:** every wood and olive grove under 500 m holds the same
  chorus of ash cicadas, whether its trees are pines, olives, oaks or chestnuts, where the Maremma's
  pinewoods held six times the singers of its olive groves (Patterson et al. 1997). A park's or a
  garden's trees hold none, nor does a lone tree in a field; their song keeps its rate in any air,
  and nothing sings in the hours of a hot night.
- **The wind's weather factor** is the low-ground wind over 3 m/s; the sim's altitude factor
  (`windAt`) is left out, since the director's own altitude law already raises the wind on high
  ground.
- **The night floor shows only where the wind is stillest:** in sheltered streets and in calm,
  clear weather. An open ridge in the usual wind stays at its wind's level.
- **Owls are rare near villages**, masked there: none was heard at the spawn in 93 s, the two
  within 600 m being 388 and 491 m off behind the village with the Lucido raising the floor. They
  call in the woods (the director's tests).
- **A flash not heard when it strikes is never thundered**, even if the listener then closes in.
- **The snow cover at the ears stands for the whole path**: its loss and the halved reverb send
  (thunder, aloft, is spared both, and the way inside a tunnel its loss).
- **Snow falls silent**: no voice plays the snow falling, only sleet's rain.
- **Under a narrow deck** (6 m across or less) the tyres roll on its dry road and a step on it
  makes no crunch, while the rain bed plays as beside it and a car's roof drums on: the ground is
  dry under every deck ([Shelter](../weather/ground.md#shelter)), the rain bed and the roof keep
  still only under a wide one ([Tunnels and decks](day-night-weather.md#tunnels-and-decks)).
- **Far thunder on phones:** in-cloud flashes keep 2.3–2.8 % of their energy above 180 Hz, an 8 km
  bolt 0.9 %, as the air leaves them, so a phone's speaker plays them faint or not at all; bolts
  within 2 km keep a third or more at 100–400 Hz. More upper partials would change the timbre on
  every speaker and need judging by ear on a phone.
- **Some thunder still renders on the main thread**, 7–20 ms in Node: that of a strike so near that
  it is first heard within 0.2 s, and any whose flash finds the [sound worker](host.md#the-sound-worker)
  not ready, busy or failed.

## Estimated levels and the world's sounds

- **Estimated levels:** the cicadas' full chorus, 48 dB(A) at the ears in any wood or olive grove:
  the loudest of the Maremma's pinewood sites in late July (47.8 dB at the ground, 1–10 kHz;
  Patterson and Cavallini 1996), where the pinewoods averaged 42.2 and the olive groves 39.0, so
  the game's groves sing about 9 dB louder than those measured. The roof's 66 dB(A) (no in-car
  measurement found) and thunder's 154 (anchored only on 88 dB(A) at 1 km) are
  estimates too. The roof has no model, so the Ape's open cab drums like the Panda's (its 6 dB cab
  lets the bed outside in louder anyway), and rain on water was tuned by measurement, not by ear.
- **The rain bed rises faster than measured rain.** Its law climbs 12 dB a decade of rate where
  three of four sites measured 8–10, so it plays up to 3 dB under their median in a drizzle and
  3 dB over at 40 mm/h ([Against measured rain](weather-voices.md#rain)). The sites, two rooftops,
  a wall among wooden houses and a gravel lot in Japanese towns, differ by 11 dB among themselves
  at 40 mm/h, and none is a valley's open fields or woods.
- **Water** loudness at the usual flow comes from width and grade, not from each reach's own
  catchment; a spate moves it by what the rivers carry but keeps the usual flow's colour
  ([A spate's loudness](propagation.md#a-spates-loudness)); the Cascata di Equi is hard-coded.
- **Water is looked for within 400 m:** a river in spate, still loud there in the open, fades out
  over the lookup's last 50 m, faster than the open would take it: the Lucido in its yearly flood,
  on the meadow north of Monzone, from −14 dB of gain at 360 m to −45 at 391 m, gone at 394.
- **Stereo** is a pan along the screen's right axis, with no front or back. It follows the view
  as drawn a frame late, and a held voice glides to its new pan over 50 ms. A one-shot or echo
  already on its way (a far bell stroke, a bark 200 m off) keeps the pan it was sent with.
- **What stands in the way lags a moving source** by 150–180 ms, 3–4 m at 80 km/h (driving behind
  a house, a car's eased loss matches the one measured every frame best 167 ms late): each path is
  re-measured at most every 150 ms and eased to the new measure over the next 150 ms, and later in
  a crowd, as at most 12 paths are re-measured a frame.

## Crashes and scrapes

- **A car rubbing along a wall** keeps a faint scrape held while the sim reports the small hits.
- **Crashes are tuned by measurement, not by ear.** Their features match the research's real
  recordings (onset, block length, crest, noisiness, kurtosis, octave balance, centroid,
  partials), the medians over twenty seeds within the critique's ranges on any twenty; single
  renders still miss one now and then (a rise over 25 ms or a crest over 15 dB in about one
  render in five, 63 Hz over −5 dB in about one in eighty, as the recordings themselves vary). A
  parking bump's crest is about 15.3 dB (a bumper tap's 13.7–15.2) and its −10 dB about 90 ms,
  both near the edge of their targets. A tree's tail is still brighter than the one recorded tree
  crash's (3.3 kHz of centroid after 0.6 s against 1.4). Nobody has listened to them blind
  against the recordings yet.
- **Near crashes play alike loud.** Within about 15 m in the open every crash's direct sound plays
  at its 8 dB cap, so nearer no longer sounds louder there: only the pan, the reverb and the echoes
  move. Uncapped, the limiter held them near −2 dBFS anyway, and gave their tails back as loud as
  the hit.
- **Near train honks play alike loud.** A train's honk reaches its 2 dB cap within about 90 m in
  the open (130 dB at 1 m: 40.8 dB over gain 1 less 20·log10 of the distance, before the ground),
  so nearer it only pans and echoes differently.
- **The road and the shells' clank are tuned by measured features only:** no recording of a car
  landing or rolling onto the road, nor of two cars' shells, was measured; their levels (`ROAD`,
  `SHELL`) are set so each kind stands apart from a house wall in the features above.
- **Crashes render on the main thread** when they play, 2–9 ms each, the heaviest reachable (two
  trucks head-on at 40 m/s) about 15 ms in Node and 13.5 in Chrome, so a pile-up stops the game for
  as long as its crashes take together.
- **Yells render on the main thread** too, 2.4 ms each in Node, at most 3 lines a frame.
- **Explosions, talk and calls start as late as they take to render**, in the
  [sound worker](host.md#the-sound-worker) or, without it, on the main thread, which then stands still: a
  blast 7.9 ms in Chrome (9.8 the worst), a chat line about 6 ms and a call 1.4–4.1 ms in Node;
  several times that on a phone.
- **An explosion's level is estimated.** 124 dB(A) at 1 m is a guess with no recording measured,
  set so a blast stands clear of the loudest crash; every blast sounds alike whatever blew up (the
  sim's blast is the same for every model) and whatever fuel was left. Within about 20 m in the
  open its direct sound plays at its 10 dB cap, so nearer no longer sounds louder.
- **Traffic brushes walls.** With the player standing near Monzone station, AI cars hit walls at 1.5
  m/s or more 3.9 times a minute (seeds 1–6, 2 min each, a car's hits merged as a crash plays them),
  none over 3 m/s, half of them on the parapet inside the SP10's bend at (−563, 199), where the
  driver aims short of the wall ([Steering](../gameplay/traffic.md#steering)) and still grazes it.
  At Equi Terme they hit them 4.3 times a minute, in Fivizzano's walled centre 5.5 and in Gragnola's
  13.4 (8.2 and 13.9 over 34 seeds), most of those backing up, turning round or just after, in the
  narrow streets. Each hit is a crash: distant bumps, now and then a loud one in a nearby street,
  its mirror and glass gone after the first.
- **What a crash leaves out:** a hanging part swinging (no model has one on screen to show for it);
  the zone is front, side, rear or under (no corners: an oblique hit on a front corner is the front;
  the roof is a side, sharing its wear). The shares of cars with an alarm and of horns that jam, how
  long those sound and a dying engine's coughs ([What a crash leaves
  sounding](vehicles.md#what-a-crash-leaves-sounding)) are estimates: no recording of them was
  measured, and an alarm flashes no lights.
  The ground is the road or earth by its surface, and setts scrape as asphalt does. A zone breaks
  once as a whole: a car's two sides share one mirror and one pane.
- **A scrape's level follows speed only.** The sim reports no contact force, so a car pressed hard
  along a wall grinds as loud as one brushing it.

## Voices

- **Speech and the animal calls are tuned by numbers, not by ear.** Their formant targets,
  durations and levels come from the literature and the tests' measurements; the vowel formants
  are Ferrero 1972's as commonly quoted, not checked against the original table. A voiced
  fricative's noise does not pulse with the glottis, and a line's loudness does not fall along it.
- **Some animal levels are estimates:** no measurement at 1 m was found for a moo, a yelp, a yowl,
  a meow or a hiss. The songbirds play their autumn calls at their spring songs' level (83 dB(A)),
  the only one measured, and the female owl's "kewick" plays at the male's hoot (92).
- **An animal's thud plays at a person's height** (1 m), whatever its size.
- **A conversation's lines are not counted** in the 3 lines and 2 calls that start in a frame.

## Trains

- **Trains rest on one type test and another train's brakes.** A power pack's 99 dB(A) and the
  wheels' 102.3 dB per metre play the ATR 220's type test at 7.5 m (starting 82 dB(A), passing at 80
  km/h 80), but how the 80 splits between its wheels and its engines is unmeasured: the game's
  packs, near idle at that speed, play 64 of it and the wheels the rest. Standing, it plays 54.5
  dB(A) on EN ISO 3095's mesh at 7.5 m where it measured 69: its packs idle 24 dB(A) under full
  power, as other engines' voices do, and no fans, compressor or air conditioning play. The brakes'
  loudest squeal, 108.5, is an ICE3's (91 dB(A) at 7.5 m, a high-speed train's high-performance
  discs; the ATR 220's brakes are unmeasured), and how a squeal grows with the brakes' force is a
  guess: an AI train, stopping at a tenth to a third of its emergency rate, squeals at least 7 dB
  under it. Near the track the squeal plays at most 2 dB over gain 1 (`MOST_DB.brakes`), so it
  does not duck the mix for seconds: on a platform 3.5 m off a stop plays as 82.5 dB(A) at the
  median and 83 at most, and an emergency stop, 97 at its full level, as 83 too (the limiter still
  takes up to 3.1 dB), where WMATA's trains squealed 87–95 in a subway station. The cab's 24 dB is a guess sized to TSI's 95 dB(A)
  under the horn, the own train's levels from its cab tuned to a car's seat (TSI lets a cab reach 78
  dB(A)), the tunnel's 0.05 dB a metre a guess. No ATR 220 recording was measured; only the bell
  was.
- **A welded line's insulated joints are left out.** The rails clack only at a line's switches,
  as on long welded rail ([Trains and level crossings](vehicles.md#trains-and-level-crossings));
  the glued insulated joints that end a signalling block, a small gap in the welded rail, are not
  in the map, so they never clack.
- **A train does not raise the masking floor.** A passing train masks no birds or steps, as no
  vehicle does.
- **No bridge boom:** a train rolls over a bridge as on grade. Schall 03 (16. BImSchV, Anlage 2) adds 3 dB to the rolling on a masonry or concrete
  deck with ballast, as render draws every rail bridge, and 6–12 dB on a steel one, but no source
  the map reads says what a rail bridge is made of (OSM tags none's material), so no bridge here is
  known to boom.
- **A train's brakes vent as a bus's do.** Released from holding it, they play the bus's sigh at
  the bus's level (`LEVELS.airBrake`, Reg. (EU) 540/2014's limit): no train's brake vent is
  measured or limited, and TSI Noise limits only the air dryer's exhaust (85 dB(A) LpAFmax at
  7.5 m). Only a release from the full service step or more vents: easing off a lighter brake,
  which on a real train vents a little too, plays nothing, nor does the air dryer purging as the
  train stands.
- **A train's crew door is the truck's.** Getting into a cab and out of it plays the truck's steel
  cab door (`CREW_DOOR`) at a car door's level: no train's crew door is measured.
- **A curve squeals by rule, not by chance.** Every train squeals through every curve tighter than
  300 m on dry rail, on every pass, where a real one squeals on some passes and not others
  (friction, wear and the weather move it); it stops on wet or snowy rail, but the louder squeal as a wet
  rail dries is not played. Its modes are other trains' (suburban stock on 75–200 m curves), its
  friction tuned against recordings of other trains and trams, its level the lower end of urban
  stock's on tighter curves: the ATR 220's own were not measured. It is a 10 s loop, played from a
  random place: a squeal held longer would repeat (passing at line speed, none lasts 10 s).
- **A train's crash is the truck's body on steel** (`TRAIN_BODY`, `STEEL` in `src/audio/rail.ts`)
  until a train's own is judged by ear; a crash's mass is held to 30 Panda masses, so 108 t plays
  as a laden truck.
- **H in a cab sounds only the high tone**; the low one plays only in an AI train's alarm.

## Where to tune

Where to tune:

| Where | What |
|---|---|
| `src/audio/director/levels.ts` | every source level and size (the owl's `OWL`, thunder's, a train's power pack's in `ENGINE` and its wheels' `ROLLING`, the player's own train from its cab, `OWN_TRAIN_DB`), the beds (`BEDS`, `GALE_DB`, the roof's `ROOF_DB`), the loudest water (`ROAR_DB`), heights and the animals' `MOUTH`, how much softer a woman's or a child's speech is (`SOFTER`), caps and hysteresis, the gain caps (`MOST_DB`: the crash's, the explosion's, thunder's and a train's honk's, and the held horn's, siren's, train cab's horn's and a train's squeal's), the bell towers, delay, the reverb send (and the snow's share of it), what keeps the weather off in a tunnel and under a deck (`SHELTER`), the echo floor and which one-shots echo |
| `src/audio/acoustics.ts` | `AMBIENT_DB`, `NIGHT_DB`, `CABIN` (a train's cab too), the snow's loss (`snowLoss`), the mix rule (`L_REF`, `K`, `FULL_SCALE`), the air's humidity (`HUMIDITY`) and the diffraction table |
| `src/audio/index.ts` | when a still vehicle is heard (`STILL`), when its wheels are off the ground (`AIRBORNE`) |
| `src/sim/zones.ts` | the zone a hit lands on, and of each face that strikes the ground (shared with the crash debris' glass) |
| `src/audio/rail.ts` | a train's revs from its power (`trainRevs`), what a train struck sounds like (`STEEL`) and its own body in a crash (`TRAIN_BODY`) |
| `src/audio/director/rail.ts` | a train's source heights over its rail head (`OVER_RAIL`), the crossing bell's (`BELL_HEIGHT`) |
| `src/audio/director/ways.ts` | a tunnel's loss a metre (`BORE_DB`), the turn at its mouth (`TURN_DB`, `TURN_M`), how near a mouth the ears hear through its tunnel (`TUNNELS_REACH`) |
| `src/audio/places/track.ts`, `src/audio/synth/rail.ts` | how near a piece's end must lie to a line to be a switch (`ON`); a bogie's wheelbase (`WHEELBASE`), the wheels' nominal speed (`RAILS_TOP`), the roughness the roar follows (`ROUGHNESS`), the clacks' lookahead and speed, the layers' gains (`ROAR`, `RUMBLE`, `CRACK`, `THUMP`), the squeal's bands and gain; the chord a curve's radius is measured over (`CHORD`), the gaps bridged in a curve (`GAP`) and how short a tight stretch is no curve (`LEAST`, from the bogies' spacing), the radii a curve squeals from and at its loudest (`CURVE`), the wheel's modes it squeals at (`CURVE_MODES`) and how often each (`MODE_SHARES`), its friction, roughness, rings, hiss and stretches (`STICK`), its loop (`SQUEAL_LOOP`) and gain |
| `src/audio/synth/crossing.ts`, `src/audio/synth/horns.ts` | the bell's measured partials (`PARTIALS`), its stroke (`STROKE`) and click; the train horn's tones (`TRAIN_TONES`), voicing and attack (`TRAIN_HORN`), an AI train's blasts (`LONG_BLAST`, `ALARM`) |
| `src/audio/director/vehicles.ts` | when tyres roll and how long a skid holds, the beeper sounds, a hit crashes, clunks or scrapes, hits merge; the ground's materials; the groan and door timings, the train's crew door (`CREW_DOOR`); how much of the cabin the own horn and siren pass |
| `src/audio/director/stricken.ts` | which parked cars have an alarm, its length and beat (`ALARM`, `ALARMED`), how hard a crush jams a horn, how often and for how long (`STUCK`), how a destroyed engine coughs out (`DYING`) |
| `src/audio/director/people.ts` | jumps, running, the robbed driver's radius (`THIEF_NEAR`), the cue gap (`CUE_GAP`), who screams (`SCREAMERS`), how often gatherers speak (`HELP_RATE`), how near a victim lies (`BODY_NEAR`), the lines a frame (`LINES_PER_FRAME`, `STALE`) |
| `src/audio/director/talk.ts` | when two chat (`PAIRED`), the pause between turns (`GAP`), the turns' shares (`TURNS`), the conversations voiced (`VOICED`), a party's bursts and lulls (`BURST`, `LULL`) |
| `src/audio/director/animals.ts` | how often each species calls on its own, what each cries, the gap between calls (`CALL_GAP`), the calls a frame (`CALLS_PER_FRAME`, `STALE`), a big dog's size (`BIG_DOG`) |
| `src/audio/director/world.ts` | the wind law (`ALTITUDE`, m above the sea, `CALM`, `GALE`, `OPEN`, `STREETS`) and the snow's stilling of its leaves (`SNOW_LEAVES`), the beds (the cicadas where trees stand) and water compressed at their level, the rain's reach to water (`WATER_RAIN`), birds, owls (`OWL_MEAN`, `OWL_REST`), farm dogs, the bell hours (`BELL_HOURS`) and strokes, how often water, farm dogs and owls are looked up |
| `src/audio/director/sky.ts` | the day's and the weather's laws: the floor by the sun (`floorDb`), the songbirds' and the owls' activity, the crickets' (`CRICKET_SEASON`), the cicadas' season and air (`CICADA_SEASON`, `CICADA_AIR`), the usual wind (`USUAL_WIND`) and gusts, the faintest rain heard (`RAINING`) |
| `src/audio/director/thunder.ts` | how wide thunder pans (`WIDTH`), how soon one must be heard to be rendered on the main thread (`SOON`), how many roll at once and how much quieter over another (`AT_ONCE`, `OVERLAP`), the power's law (`POWER_DB`, `WEAKEST`) |
| `src/audio/director/occluder.ts` | the obstacle refresh rate and ease, per-frame budget and forgetting |
| `src/sim/map/struck.ts` | what a wall hit struck: the barriers that count and the reach and slack of the search (shared with the crash debris) |
| `src/sim/map/surface.ts` | surfaces: the road surface names, the cover each surface is, the verge (shared with the tyres' grip) |
| `src/audio/places.ts`, `src/audio/places/animals.ts`, `src/audio/places/water.ts` | wall materials, ambience (its trees: `TREED`) and its block cache, street probes, the echo search and the rock's reflection loss, bells; farm dogs, bird trees and owl territories (`places/animals.ts`, which `places.ts` re-exports); water power, fountains and the Cascata |
| `src/audio/synth/engine.ts` | how an engine's build sets its sound (`CYCLES`, the formant's size law, `timbreOf`), each model's measured `TRIM`, `KNOCK` and `EXHAUST` voicing and how far under its nominal it plays (`FILTERED`), the variants' spread, the engine law, what damage does to it (`WORN`) |
| `src/audio/synth/fire.ts` | a burning wreck's roar and its flicker (`ROAR`), its crackle (`CRACKLE`: pops a second, bands, decays, peaks) |
| `src/audio/synth/explosion.ts` | the blast: each layer's top (`TOP`), the soft clip (`SATURATE`), the thump's saturation (`DRIVE`), the roar's swell, spread and billowing (`ROAR`), the crack, the boom, the thump's glide and the debris in their functions |
| `src/audio/synth/crash/` | the crash: its level law, the mass's 1/√ and timing (`hit.ts`), the crunch, partials, contact and the shells' clank (`render.ts`, with `SCALE`, the reference crash's output scale, and `SHELL`), each model (`bodies.ts`), each material and the road (`targets.ts`, with `ROAD`), what breaks and falls (`parts.ts`), grit, trains and landings by surface (`textures.ts`) |
| `src/audio/mixer.ts`, `src/audio/speaker.ts` | master gain, limiter, the street's and the bore's reverb (`REVERBS`) and their return; the one-shot cap |
| `src/audio/synth/*.ts` | each synth's own table: horns, tyre grounds (the snow's `SNOW` and the wet road's `HISS` too) and the skid's fade-in, the clunk (`BOTTOMED`), the scrape's materials, treads (the snow's `SNOW` too), the scream and groan, calls (the owl's too), bubbles, the rain's layers and surfaces (`RAIN_LAYERS`, `SURFACES`, `WATER`), the thunder's channel and roll (`CHANNEL`, `PEARL`, `ROLL`), the cicadas' song (`ECHEMES`, `PEAK`, `CLICKS`) and chorus (`SINGERS`, `AMP`); the animal calls' contours, tracts and `MEOW_QUIET` (`synth/animals.ts`) |
| `src/audio/speech/` | the lexicon, fillers, gibberish weights and `PROFANE` (`lines.ts`); timing, tempo, F0, tract and voice quality, the yell (`plan.ts`); the synth's bandwidths, glides and noise levels (`render.ts`) |

The papers and measurements behind the numbers are in [Audio sources](sources.md).
