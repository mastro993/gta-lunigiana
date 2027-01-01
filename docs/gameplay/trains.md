# Trains: service, AI driver, physics

One AI train runs each line of the map end to end and back, calling at every station, with no
timetable; level crossings close for it, traffic queues at them, people hold short of them and
animals keep off the line. A train stops for what is on its track if it can and strikes what it
cannot avoid, but only what is on its level. The player can steal one at its cab and drive it
([Driving a train](trains-player.md#driving-a-train)). The systems are in `src/sim/rail/`
([architecture.md](../architecture.md)); the render draws the trains, lit at both ends, and the
crossings' arms and lights ([Trains and crossings](../architecture/render-rail.md#trains-and-crossings)), and the
audio plays the trains, their horns and the crossings' bells
([Trains and level crossings](../audio/vehicles.md#trains-and-level-crossings)).

## The service

The same on every line, from `MAP.railway` alone (`rail/service.ts` drives the trains,
`rail/dispatch.ts` brings them in and takes them off), so a map with more railways needs no new
code:

### A line

**A line** (`LINES`, `rail/lines.ts`) is the map's running track from one terminal to the other,
or to a terminus inside the map, where OSM's train routes end
([The railway in the map](../map/railway.md)), joined into one polyline in
arc length s (0 at its first terminal) and run on past its terminals along the map's track beyond
them (`runOuts` in `MAP.railway`,
[Run-outs](../map/railway.md#run-outs)), straight and level past where that ends (and from a terminal with none): over
the drawn run (`DRAWN_RUN`, 192 m, which the render draws, as far as its apron reaches) to the
end of the run-out, where trains enter out of view. Each run-out is sized from
the line speed at its end (`runOut`): the strike-in of a box at the map's edge
([Level crossings](trains-player.md#level-crossings)) plus the longest train's length, and never less than the
drawn run, so a train entering at that speed is beyond view and finds even that box down before
it would brake for it: 1128.6 m at 85 km/h, 2057 m at 130. A terminus has no run-out. The lines
run where OSM's train routes run ([The railway in the map](../map/railway.md)),
each direction of a double line's service on its own track, a line to itself. Today's seven
(issues #19, #20):
- **Lucca–Aulla**, from the play area's edge at Pieve San Lorenzo (x 6700, in the Galleria del
  Lupacino, which OSM tags 140 km/h: its run-out is 2298.6 m, all in the bore, which runs on level
  to the box's edge at x 10600) to its terminus at Aulla Lunigiana's track 4, 25,880.1 m, with
  Minucciano-Pieve-Casola at s 1558.6–1667.1, Equi Terme at 5921.4–6057.0, Monzone at
  8493.3–8597.0, Gragnola at 11911.6–12057.8, the Fivizzano-Gassano halt at 14454.2–14550.9,
  Fivizzano-Rometta-Soliera at 17205.9–17295.4 and Aulla Lunigiana at 25659.4–25880.1 (16,854.7 m
  to Fivizzano's west edge by Rometta before Aulla's part);
- **the Pontremolese's**, from the north edge (the Borgallo tunnel's border end, where the track
  runs on under Emilia: past it they run on 1,941.0 m) through Pontremoli, Filattiera,
  Villafranca-Bagnone, Aulla Lunigiana and Santo Stefano di Magra: the Parma–La Spezia's on its
  down track through Vezzano Ligure to the west edge (47,662.3 m; 39,988.1 m before the Cisa's
  part and 21,430.6 m before Pontremoli's) and the La Spezia–Parma's on its up track (47,495.0 m;
  39,821.1 and 21,265.9 m), and the Milano–Livorno's and Livorno–Milano's over the link at Santo
  Stefano to the Genova–Pisa and through Sarzana to the south-east terminal at the coast's outline
  (60,239.4 and 60,242.2 m; 52,565.2 and 52,568.3 m with the coast's and Pontremoli's parts,
  before the Cisa's, 54,018.5
  and 54,026.1 m to the south-east edge with the Cisa's and Pontremoli's, before the coast's,
  34,009.9 and 34,011.3 m to the terminal with the coast's part alone, 46,344.4 and 46,352.2 m to
  the edge before both, 27,789.1 and 27,795.3 m before Pontremoli's; the Livorno–Milano's, on the
  westbound track, calls at Luni's and Arcola's halts too), the four sharing the
  single track north of P.P. Chiesaccia. At the link the Milano–Livorno's leave the down track,
  shared with the Parma–La Spezia's, for the Genova–Pisa's eastbound track, shared east of it with
  the La Spezia–Pietrasanta's, and the Livorno–Milano's leave the westbound track, shared with the
  Pietrasanta–La Spezia's, for the up track, shared with the La Spezia–Parma's
  ([The railway in the map](../map/railway.md));
- **the Genova–Pisa's two tracks**, the Pietrasanta–La Spezia's and the La Spezia–Pietrasanta's
  (17,226.7 and 17,166.9 m), from the south-east terminal through Luni's halt (the westbound; the
  eastbound platform stands 3.17 m off its track, a walkway), Sarzana, Arcola's halt (the
  westbound) and Vezzano Ligure to the west edge. Past their ends there the run-outs follow OSM's
  line 3,634–3,638 m past the south-east terminal and 5,735–5,828 m to the west edge (3,748–3,828
  m with the box's west edge at x −23100). Before the coast's part they ended at the south-east
  edge (11,010.6 and 10,946.0 m, run-outs 1,438–1,447 m), and before Sarzana's part the
  Pontremolese ran two lines, one a track, from the north edge to the south edge at y 3900
  (9,715.8 and 9,715.4 m).

### At a terminus

**At a terminus** the train dwells as at any station, its driver changing ends as the dwell starts
(`Dispatch` turns it round: its motion faces the other way and it is boarded at its far cab), and
then runs back down the line, calling at every station again. It never leaves by the terminus:
past its last station it runs on out of the line's open end and is removed beyond view, and the
line's next train enters from that end, after a layover.

### Shared track

Lines that run on the same pieces of `MAP.rail`, or past the same terminal, share that track
(`SHARED`): one line's s there maps onto the other's, either way round, one stretch for as many
pieces in a row as they share (`sharedTrack` joins them, so two trains meeting over a joint are
pushed apart just to touch). The build makes such lines at every junction, a branch sharing the main
line up to it. Each AI train keeps clear of every train on its track, whichever line it runs, and
each level crossing closes for the trains of every line crossing it. Trains of two lines sharing
track run it the same way: a new game faces them so, and no train enters toward another line's train
running at it there (below). Two AI trains that still meet head-on both brake to a stand 30 m apart
([The AI driver](#the-ai-driver)). Measured on a map with a second line running the first's whole
track the other way round (`service.test.ts`): 2 h of game time from a new game in each of seeds
1–6, 25–28 trains run, none strikes another and no two stand face to face.

### One train per line

It calls at each station in turn, stopping centred on the platforms, and dwells 30–60 s (`DWELL`:
opening, the passengers, the 3 s closing warning and closing take about 30–45 s at such halts, after
Rail Engineer's door timings, and the timetable books 1 min). A dwell runs on the game clock: while
the day stands still (behind the title card, or at the dev menu's rate 0) the train waits on. Past
its last station it runs on at line speed and is removed in the step its whole body runs past the
drawn run, beyond view (`Dispatch`). The line's next train is then due after a layover of 60–180 s
(`LAYOVER`), from that end, going the other way. The dwells and layovers are the "small random
delays"; they draw from the railway's own stream, `RailRng`, never from `Rng`, so the railway's
draws change nothing traffic, people or animals draw (a train in a car's way still changes when it
draws its next turn).

### A stolen train

**A stolen train** is its line's one train while the player has it: the line gets no other
(unless a `SetTrains` call brings one in, which keeps 30 m behind it as behind any train). Once
the player has left it and all of it is out of view (`VIEW_REACH`, 90 m, as people and cars are
quietly removed), it is removed, and the line's next train is due after a layover, from the end
nearer where it stood. Left in view (Monzone's platforms are 58.6 m from the start, where the
player comes back too), it stays, and so does the line's wait.

### Entering

A due train enters with its tail at the run-out's end, at line speed, once no AI train runs on its
line, no train is on its run-out and none lies within its braking distance ahead of its nose, short
of `KEEP_BEHIND` (`entryClear`: the driver's plan, 0.6 m/s² begun 1.5 s early, plus 30 m; 530 m from
85 km/h), and no AI train of another line runs the other way on track the two share, on it or still
ahead of it (a train still on its own track runs onto the shared one later, and a terminus line's
train runs its whole line back): it would meet that one head-on, so it waits until that one has run
off. Trains entering the same step count, so one train comes in where two lines' entries share a
run-out. Measured on the real map, 2 h of game time from a new game, `railStep` alone, seeds 1–6:
38–39 trains (3 Lucca–Aulla, 5 on each Pontremolese line but 4–5 Livorno–Milano, 7–8 Pietrasanta–La
Spezia and 8–9 La Spezia–Pietrasanta), 2 turned round at the terminus, no train struck, and no train
standing outside a dwell for more than 1.5 s, but 18.3 s in seed 6, 1 h 16 min in: a train on the
Milano–Livorno line held 86 m behind one on the La Spezia–Pietrasanta line dwelling at Sarzana's
platform, both running west on the track the two lines share, until that one left (27–29 trains, 3 s
at most, on the three lines before Sarzana's part). Entering 1 m outside that clearance of a train
standing on the line, it stops 30.2 m behind it, braking at 0.609 m/s² at most.

### A new game

**A new game** starts with each line's train already dwelling at the station nearest the player's
start whose platforms no train placed already stands on, with 30 m to spare (lines sharing track
take the next nearest; a line with every one taken gets its first train from a run-out), its dwell
drawn from `RailRng` (`FillTrains`). It faces the way that takes it past the line's point nearest
the start, so it passes the player (drawn from `RailRng` where either way does), unless a train
placed already ahead that way on track the lines share faces it, or would meet it there head-on
(a terminus line's train on its way back too): then the other way, and, facing one either way, the
next station. The player starts 36.8 m from the line at Monzone, 81 m from Via
Riolo's crossing: the train leaves Monzone toward Equi Terme and passes the line's point nearest
the start 44–68 s after play starts in seeds 1–16 (behind the title card the day, and the dwell,
stand still), unseen at 1280×720 ([The first train passes out of view](trains-player.md#train-limits)).

### `SetTrains`

**`SetTrains`** makes a train due now on every line no AI train runs on (`ApplyTrains`), and a
line whose train could meet another line's head-on stays due until it can enter: the
tests send it, and so do the dev debug menu's "Call trains now" (P, Trains) and
`gta.trains.call()`. Measured at seed 1 with the player's stolen train standing at Monzone: the
call made the line's train due, and it entered at once from the end past Equi Terme, in the
Galleria del Lupacino by Pieve San Lorenzo, at its line speed of 140 km/h.

Measured over a round trip from the east end before Aulla's part (2026-11-07), on the 16,854.7 m
line from Pieve San Lorenzo's terminal to Rometta's, a train entering at Pieve San Lorenzo and
coming back from Rometta (`railStep` alone; dry rail unless named; the dwells are those seed 1
draws; the leading end's time from one terminal to the other); the in-and-back trip to Aulla's
terminus, 25.9 km each way, has not been timed so, and `trains.long-test.ts` bounds it at 4,942 s
(`TRIP`):

| Run | Terminal to terminal | Of it dwelling | Top speed under each limit, in running order |
|---|---|---|---|
| east to west, dry | 1187.3 s | 202.7 s | 130.0 / 85.0 / 80.0 / 85.0 km/h under 140 / 85 / 80 / 85 (130 is the ATR 220's top speed) |
| east to west, wet / under snow | 1188.5 s / 1195.9 s | 202.7 s | the same |
| west to east, dry | 1289.0 s | 223.3 s | 85.0 / 80.0 / 77.6 / 98.2 km/h under 85 / 80 / 85 / 140 (77.6 on the climb from Equi Terme through the Ugliancaldo tunnel, 21.7 ‰; 98.2 at the terminal, 1.6 km out of Minucciano-Pieve-Casola) |
| west to east, wet / under snow | 1290.3 s / 1299.7 s | 223.3 s | the same, but 98.0 km/h at the terminal under snow |

Every stop of those runs landed 0.22 m short of its stop point, and the hardest braking was 0.615
m/s². Coming back, the train enters on Rometta's run-out at 85 km/h and climbs 8.2 m along it to
the terminal, which it passes at 84.2 km/h (2026-11-07, with the run-outs on the real track).

## The AI driver

`TrainAI` (`rail/service.ts`, with `rail/driver.ts`) works each AI train's lever (`CarInput`):

### The speed it may run at

**The speed it may run at** is the least of the line speed (OSM's `maxspeed`, the lowest under the
train until its tail clears; a stretch with none at its lower neighbour's, a line with none at 80
km/h, rank B on a secondary line) and the braking curves to everything within 2000 m ahead (`LOOK_AHEAD`) it must meet slower:
a lower limit, its next station's stop point, 30 m behind any train ahead on its track
(`KEEP_BEHIND`, at that train's speed, on its own line or another's shared track; nearer, 0.5
m/s slower than it per metre short, `FALL_BACK`, so it drops back: from 15 m behind at 8 m/s it
is 20.5 m behind 4 s on), 30 m short of where a train coming at it on its track stands once its
driver brakes as this one plans to (its braking distance on, so two meeting head-on both stop
30 m apart: 30.2 m from 20 m/s each, 1500 m apart), and 30 m
short of a level crossing whose arms are not down (`CROSSING_HOLD`: the crossing's protection
signal clears only once they are, RFI's signal rules art. 53), ahead with its near edge short of
its next stop.

### At a crossing not yet down

**At a crossing not yet down**, standing (under 0.5 m/s) with that hold point within its
braking distance from the line speed there (the plan below from that speed: 445 m from 80 km/h),
it waits where it stands until the arms are down, so it never moves off only to brake again;
past the hold point it brakes to a stand. Standing ready, it has the box closing already
([Level crossings](trains-player.md#level-crossings)). Standing in state `run` 50–450 m short of Viale 20
Settembre (80 km/h there), it waits the 19 s the arms take and moves off 0.7–1 s after they are
down, the brakes letting go; 550–1300 m short it moves off at once; it never slows for the box.

### Each curve

**Each curve** is planned at `min(0.6, 0.8·μ(v)·grip·g + g·rise/d)` m/s² (0.6: RAIB's middle
braking step; 0.8 of the rail's adhesion, which the wheel-slide protection sheds past 0.9; the
rise or fall to the target over at least 20 m) and begun 1.5 s early, the brakes' ease time. On
the curve (within 0.5 m/s of the speed it allows, `SLACK`) the driver asks the dynamics for the deceleration that meets its target; off it, it
closes on the speed at 0.5 m/s² per m/s. Once it and the speed it may run at are both under 0.5
m/s, it lets go of the lever and the brakes hold the train.

### Calls

Stopped (under 0.01 m/s) within 3 m of its stop point or past it, it dwells and opens its doors
(`DoorsOpen`): passengers get off and on ([Passengers](trains-passengers.md)). When the dwell ends
it runs on to the next station, or off the line past the last.

### Whistle

30 m before the mouth of a tunnel 200 m long or more (RFI's signal rules, art. 5: curved tunnels and
long straight ones), it sounds a moderately long whistle (`Whistle`, about 1.5 s, for the audio to
play), running into it from either end (`LINES`' tunnels, measured on 2026-11-22): on the
Lucca–Aulla line the Ugliancaldo tunnel (3194.6 m) and those of 271.0 and 225.2 m (271.1 and 225.0 m
with Fivizzano's part) and, by Aulla, of 693.4 and 584.5 m, while the 169.3 and 66.8 m ones get
none; on the Pontremolese the 7.09 km tunnel and one of 325 m between Aulla and Santo Stefano di
Magra and three of 726–882 m north of Aulla, while three of 60–105 m north of Aulla get none; west
of Santo Stefano the Pontremolese's of 290 and 295 m and the Genova–Pisa's of 345 and 364 m, one on
each track, and, running west only, the bores of 383–397 m at the west edge. A mouth past a
terminal, on its run-out, gets none, nor does a bore's end at a terminal, which is where the map
cuts it: a train coming in at Pieve San Lorenzo's end is in the Galleria del Lupacino's bore already
(1324.6 m of it in the map, and all of the 2298.6 m run-out past the terminal), and whistles only
running into it from Pieve, 30 m before its portal; one coming in at the west edge enters the
Genova–Pisa's or the Pontremolese's bore 161–337 m past its terminal, silent.

### The look-out

**The look-out** (`rail/lookout.ts`; RFI's signal rules art. 5(e): people on or next to the track
call for the whistle; the Italian investigation report on the Caluso crossing crash of 2018, of a
driver at Bojano: the urgent brake and the horn together). A person, an animal or a vehicle on the
track ahead holds the train (`TrainRun.state` `braking`, `horn`, then `creep`): their body within
the train's half-width and 0.3 m of the centreline (`CLEARANCE`), on its level (their ground
within 2 m of the rail head, `onOneLevel`), on a platform only reaching into the train's body
itself
(at its very edge, 1.7 m off the centreline), ahead of the nose within its emergency stop and 20 m
more (`lookoutReach`: v²/(2 × 1 m/s²), the emergency brake under snow, plus 1.5 s of brake ease:
334 m from 85 km/h, 20 m standing), and short of its next stop by no more than 5 m. Held, the
driver pulls the emergency brake and sounds the alarm (an urgent `Whistle`, 1.6 s long) on taking
the hold and every 2 s after it; standing with the track still fouled within 60 m (`HELD_SIGHT`,
so what it stopped short of keeps it held), it sounds the horn until 10 s (`HORN`) after the
alarm's last beat (8–10 s from the stand), the alarm going on every 2 s, then creeps on at no more
than 1 m/s (`CREEP`), its nose pushing what is there off the track, until the way is clear; then
it runs again. The alarm keeps its 2 s beat however often the train is held again
(`TrainRun.until`, the step the next is due from), so no two overlap: with the player stepping
half a pace on and off the track's edge (1.4 and 2.4 m off the centreline) in front of a held
train every 0.5, 0.8, 1.2 or 2 s for 48 s, the alarms sounded 2.0–4.0 s apart (taking each hold
with the alarm at once, every 0.5 s they would start 1.0 s apart, each over the last). A vehicle
touching its body alongside, within 0.1 m of its side (`SCRAPE`), from its nose to its tail, holds
it too (`touchingAlong`): one it shoved aside and now scrapes past, pinned by a wall, or one that
ran into its side. So it creeps past at a walk and runs on only once its tail is by. A held train
is ready to go: it keeps the boxes ahead within their strike-in closed. Measured at Via Riolo: a
car standing across the track 120 m short of the box, the train 420 m short at 80 km/h, stops 39 m
short of it, sounds the horn 10 s, creeps 40 m in 40 s, pushes the car 16 m along and 3.4 m off
the centreline (at 1 m/s: no hit, no damage) and runs on, the box down throughout; a man standing
on the box, the train 320 m off, hears the alarm at once and runs off the track, and the train
stands short of where he stood, then goes on.

## Train physics

`TrainPhysics` (`rail/systems.ts`, with `rail/dynamics.ts`) moves every train, AI or not, as one
rigid body along its line, the single-mass model of OpenRails and TrainRuns.jl:
`m·ξ·dv/dt = traction − brakes − (A + B·v + C·v²) − m·g·grade − m·g·curve`.

| ATR 220 Tr "Swing" (`TRAINS`, `rail/models.ts`) | Value | Source |
|---|---|---|
| Cars | 19.535 + 16.5 + 19.535 m = 55.57 m, on Jacobs bogies at the joints, the outer bogies 2.5 m in from the noses | pesa.pl (55.57 m); the FSE poster's side drawing (±0.5 m); pl.wikipedia (B′2′2′B′) |
| Width, height over the rail, floor | 2.883 m, 4.185 m, 0.6 m | pesa.pl, FSE poster, pl.wikipedia |
| Mass, rotating-mass factor | 108 t in service, ξ 1.08 | pl.wikipedia; TrainRuns.jl after Wende 2003 |
| Power at the rail, starting force | 640 kW, 95 kN | estimates: 2 × 390 kW (pesa.pl) × about 0.82 through the hydrodynamic transmission; fitted to the FSE poster |
| Driven share of the weight | 0.5 (4 of 8 axles) | pl.wikipedia |
| Running resistance A, B, C | 2.0 kN, 76 N·s/m, 5 N·s²/m² | Dittus et al. 2011's 100 t DMU, × 1.08 for the mass |
| Top speed | 130 km/h | pesa.pl |
| Full service, emergency brake | 0.9, 1.2 m/s² | RAIB Report 25/2006 |
| Engines | 2 × MAN D2876 LUE623: diesel six, 12,816 cm³, turbo, 390 kW at 1800 rpm, idle 600 rpm, torque 2300 N·m from 1300 rpm (estimate), one per end car; crew doors 2.5 m behind each nose | MAN, pesa.pl |

- **Traction** is the least of the starting force, the power over the speed and the driven axles'
  adhesion, `μ(v) = 7.5/(3.6·v + 44) + 0.161` (Curtius–Kniffler, OpenRails' constants: 0.33 at rest,
  0.23 at 60 km/h), times the rail's grip: 1 dry, 0.6 fully wet (OpenRails' lowest rain factor), 0.5
  under snow, from the weather's wet and snow at the train's nose (`groundAt`); in a tunnel the rail
  is dry. It cuts out past 130 km/h, and backing up past 30 km/h.
- **Brakes** are a share of the emergency rate, held to 0.9 of the rail's adhesion (the wheel-slide
  protection); the curve's drag is Röckl's, 650/(R − 55) N/kN from 300 m up and 500/(R − 30)
  under; the grade is the rise between the train's ends over its length.
- **The lever** (`CarInput.throttle`, −1…1, toward the active cab's facing) is power along the
  motion or from rest, and the brake (up to full service) against it; the handbrake is the
  emergency brake. The power eases from none to full over 2 s, the brakes over 1.5 s (estimates for
  engine spool-up and brake-cylinder fill).
- **Brakes and resistance never reverse a train**: they hold it like static friction at rest. The
  grade does: released on 25 ‰ it rolls back. Below 0.5 m/s with the lever at rest the brakes hold
  it at full service, as a driver's would. No train runs past the ends of its line's run-outs, and
  the player's not past the buffer stops ([Driving a train](trains-player.md#driving-a-train)).
- **Trains that meet** on one track (one line's, or track two lines share) strike each other in
  one dimension, inelastically (restitution 0: what a train strikes is pushed, not bounced off):
  they are pushed apart to touch, the
  lighter the more, and go on together at their common speed. Closing faster than 0.5 m/s
  (`TOUCH_SPEED`: trains couple at a walk) it is a `train` `Impact`, its `car` the train that ran
  faster into the other, `other` the one struck; slower they only touch. A train takes no damage
  and never derails. An AI train with another train against either end (within 0.5 m, `AGAINST`)
  is held as for something on the track ahead ([The AI driver](#the-ai-driver)): the emergency
  brake and the alarm, then the horn and a creep on once the way is clear; one dwelling, shoved
  along, pulls the emergency brake.
- Measured on level track: 0–40 km/h in 16.9 s (0.66 m/s² on average; the FSE poster: at least
  0.5), 0–60 in 32.4 s over 315 m, 0–80 in 56.0 s over 779 m; it holds 97.5 km/h up 15 ‰ and
  72.0 up 25 ‰, and starts on 27 ‰ (the poster: it does). From 80 km/h the full service brake
  stops it in 275 m (24.5 s), the emergency brake in 215 m dry, 221 m wet and 254 m under snow.
