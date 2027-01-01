# Trains: driving one, crossings, limits

## Driving a train

The player steals and drives a train as a car, with the same controls (`EnterExit`, `PlayerDrive`,
`RideAlong`; `rail/boarding.ts`, `rail/collisions.ts`):

### Boarding

A train has a crew door each side 2.5 m behind each nose. Within 2 m of one (`ENTER_GAP`), the
player's `Footing` on the rail's level there (within 2 m of the rail head, `onOneLevel`: not from a
road bridge's deck over it, nor from the road tunnel under it), with no walk wall between, and the
train moving slower than 1.5 m/s (`BOARD_SPEED`, a walk), the action key gets in: the nearest door,
unless a vehicle's body is nearer still. The HUD prompt offers the same (`ATR 220 Swing`, `carjack`
while an AI driver is aboard).

### Stealing

Taking an AI train removes its driver (`TrainRun`), who gets out of the active cab, across it from
the player when the player boards there, else by its left door first, or, with no door there to step
down from (on a bridge, in a tunnel), out of the far cab, and flees along the verge as a carjacked
driver does; with no door free at either, none appears. The first boarding tags the train `Stolen`
and scores a theft.

### The far cab

Boarded at the far cab, that cab becomes the active one: the train's nose is that end, the cab faces
the other way, and the power keeps its pull.

### Controls

**Controls** (`CarInput`, [Train physics](trains.md#train-physics)): up powers toward the cab's way and
down away from it; against the motion either brakes, up to the full service brake; from a stand
down backs the train up, no faster than 30 km/h (`REVERSE_MAX`: its power cuts out past it and
the train's SCMT brakes it, down a grade too); Space is the emergency brake; left and right do
nothing, so on a touch screen ◀ ▶ hide in a train; H is the horn key, as in a car,
sounding the train horn's high tone. With no key held the train coasts, and below 0.5 m/s its brakes
hold it.

### Riding

The player rides at the active cab's driver's place, 2.5 m behind the nose, facing its way, moving
with the train; the camera follows them as a car. The view carries the cab's ground (`PlayerView.z`,
the rail head there), so the camera stays on the train on a rail bridge, where the map's ground is
the valley below.

### Getting out

Only slower than 1.5 m/s (`boardable`, which the HUD prompt and the touch action button ask too, so
neither offers `exit` faster), at a door of the active cab, on the side of a station's platforms
where the door is along them, else its left first (the driver's side, as in a car), then its right,
0.6 m out from it: where the door is at grade (on no bridge and in no tunnel) between the line's
terminals, with ground there on the rail's level (the ground on foot nearest the rail head: beside
the track over a road underpass, or under a road bridge, it is the track's bank, not the tunnel's
floor or the deck), clear of walk walls with none between it and the track. The player stands on the
ground there on the rail's level. None that is: the player goes through the train to the far cab,
which becomes the active one, so a train stopped on a viaduct or in a tunnel can be driven back the
way it came, and the action key there again gets out at that cab where it can. The train is left on
its emergency brake.

### SCMT and the buffer stops

The player's train runs no farther than the end of the drawn track, 192 m past each terminal along
its run-out (`DRAWN_RUN`, the drawn run): a buffer stop there; and at a terminus the line's end
itself, where the render draws a buffer stop of rail steel with a red board facing the train coming
in (`buffersOf`, `src/render/buffers.ts`), its head against the beam's face. Its SCMT (`supervise`;
on overspeed SCMT warns, cuts the traction and brakes, then applies the emergency brake, Lupi's
railway course, University of Pisa 2022–23) watches its speed against the braking curve to the
buffer ahead, the AI driver's plan (0.6 m/s², or what the rail's adhesion allows, begun 1.5 s
early), and, backing up, against 30 km/h: over it, it cuts the power and applies the full service
brake; 5 km/h over (`OVER`, the tolerance of SCMT's continuous supervision), the emergency brake. A
train that still reaches the buffer stops dead against it, and faster than 0.5 m/s that is a `wall`
`Impact` with the train as its `car`. Measured toward the buffer past Rometta's terminal, on its
run-out, before Aulla's part, with the up key held from 1500 m short (2026-11-07): from 20, 30 and
36 m/s the train tops out at 99.1, 115.9 and 130.0 km/h, begins braking 671, 911 and 1140 m short,
at the service brake (never the emergency), and stops touching the buffer, under 0.5 m/s; one 60 m
short at 25 m/s pulls the emergency brake and strikes it at 22.7 m/s.

### What it meets

Other trains ([Train physics](trains.md#train-physics)), and vehicles, people and animals as any train ([What
a train strikes](trains-around.md#what-a-train-strikes)): someone it knocks down scores a hit, as the car's do.

### Left behind

**Left behind**, a stolen train goes once all of it is out of the player's view
([The service](trains.md#the-service)).

Measured, the player's train stolen at Monzone toward Equi Terme, driven on a 0.6 m/s² braking curve
(the test's driver): 2.56 km, climbing 58 m (23 ‰ on average), in 175 s at most 70 km/h, stopped 0.8
m short of Equi's stop point, its body on the platforms; backing up from there, down the grade, at
30.03 km/h at most. Driven at 12 m/s into an AI train running 3 m/s ahead it strikes at 6.6 m/s;
together at 10 m/s, the AI train on its emergency brake (and sounding the alarm) and the player's on
full service, both are under 0.5 m/s 10.6 s later. Into a train dwelling at Monzone at 12.5 m/s,
they stand 6.5 s later, the dwelling train shoved 22 m along.

## Level crossings

`MAP.railway.crossings` gives the boxes (`CROSSINGS`, `rail/crossings.ts`; the cycle and demand
are in `rail/barriers.ts`): today Lunigiana's 13, all on the Lucca–Aulla railway (Sarzana's part
brought none): Via Riolo by Monzone, Viale 20 Settembre, Via Castel dell'Aquila (over Gragnola's
two tracks), Via Nuova, an unnamed road by Gassano and, from Rometta to Aulla, the SP72, the SP18,
the SS63 (Via Filippo Turati), Via Guido Rossa, the SP57 and a track, all automatic full barriers
(half barriers need a median the roads lack, CdS art. 44, though OSM tags some by Aulla so), and
two foot crossings, paths over the track: Equi Terme's runs the same cycle with no arms, light or
bell, for walkers, and Pieve San Lorenzo's crosses only its loop, which no line runs. The boxes,
the lines each crosses and their approaches (`CROSSINGS`, `CROSSINGS_ON`, `APPROACHES`) are built
at load from the global file: each box's road line is the copy the build keeps beside the railway
(`MAP.derived.crossings`), and its width and class are the road's (`MAP.roads`). So no tile is
read, though 12 of the 13 boxes lie 2.4–11.6 km from the start.

- **The lines it crosses** (`on`): every line whose track passes within 0.5 m of one of the box's
  nodes (each node is a vertex both the road and a rail piece have; parallel tracks lie 4 m apart),
  at grade there, each with its s, the carriageway's reach either side of it along the line (the
  road's half-width over the crossing angle's sine) and its strike-in. So a box on track two lines
  share, or over two lines' tracks, closes for the trains of each, and it is level-aware: a line
  passing over the road on a bridge, or under it in a tunnel, does not cross it. Today each box has
  one, the map's line; Gragnola's loop, which Via Castel dell'Aquila also crosses, is no line's.

- **Each road approach** has a stop line whose nearer corner stands 3.75 m from the nearest track
  centreline (3.5–4 m keeps a waiting car's nose clear of the train), the box entry and the arm 1 m
  past it, and the arm's post on the right of the way in, 0.5 m off the carriageway, with the steady
  red road light (CdS art. 44). Down, the arm spans the road: 5, 7, 8 and 7 m (RFI's 4–8 m arms, the
  shortest that reach the far edge). The traffic steps leading in, up to the first junction, another
  box or 100 m back, are tabled with their distances to the stop line, the entry and the far side
  (`APPROACHES`), each step into the box it reaches first; Via Riolo's south-east stop line falls
  inside the junction 6.5 m from the box.
- **The cycle** (`LevelCrossings`): a demand lights the light and rings the bell 7 s before the arms
  move (`WARNING`; the law asks at least 5 s, DPR 495/1992 art. 186), the arms come down over 12 s
  (`LOWERING`; the TD96/2 box sets 10–15 s) and stay down; 2 s after the last demand (`RELEASE`)
  they rise over 12 s (`RAISING`). The bell rings in the warning and while the arms come down (art.
  186 c.4); the light is lit from the warning until the arms are up (`crossingAt`, shared with the
  render and the audio). A demand while they rise lowers them again from where they are. Drawn,
  each way in has its arm with three red lamps and a hanging skirt, and the red road light on its
  post; the lamps and the light are lit, by day too, while the light is. The arm hinges on a white
  housing beside the road, each way in has a white stop line, and the track crosses the road on a
  concrete panel, its rails laid over the road
  ([Track and stations](../architecture/render-rail.md#track-and-stations)).
- **The strike-in** (`strikeIn`) is fixed by the line speed at the box, as a real crossing's
  closing point is: the run in which a train at that speed covers the warning, the lowering and 4 s
  to spare (`SPARE`, room for the driver's slack), then brakes on its plan to the hold point 30 m
  short, so the arms are down before it would brake for them. 1073 m at 85 km/h, 45 s there, as a
  strike-in set for 45 s of warning at line speed (the law asks at least 30 s for half barriers,
  art. 187); 986 m at 80 km/h, 2.0 km at 130. A train braking, crawling or standing ready inside it
  keeps the box down rather than letting it rise and come down again.
- **Demand**: a train on a line crossing the box with any part within the box and 2 m either side
  (`MARGIN`); one moving toward it (over 0.5 m/s) with the end leading its motion within the
  strike-in, or within the strike-in at its own speed if it runs faster than the line; or a train
  standing ready to go with the box ahead within the strike-in: an AI train running, or 20 s before
  its dwell ends (`DEPARTURE`: the 19 s the arms take, and 1 to spare), and the player's with its
  lever forward (the bell rings the step the up key goes down, before the train moves; backing up,
  it demands the boxes once it moves). An AI train does not demand a box
  whose near edge (the carriageway and 2 m) lies past its next stop: that one waits for its
  departure, so Via Riolo stays open while a train from Gragnola comes into Monzone and dwells
  there, until 20 s before it leaves; a box its head would stop on is demanded on the way in.
- Measured closures, the bell to the arms fully up, for a train calling at every station (dry; wet
  rail adds at most 0.3 s, snow 2.0 s):

  | Crossing | East to north | North to east |
  |---|---|---|
  | Equi Terme's foot crossing | 73.9 s | 52.4 s |
  | Via Riolo | 66.5 s | 57.7 s |
  | Viale 20 Settembre | 61.7 s | 71.8 s |
  | Via Castel dell'Aquila | 54.2 s | 71.0 s |
  | Via Nuova | 69.8 s | 62.9 s |

  The arms were down every time the train's leading end reached a road box, the bell having rung
  34.7–53.6 s before (35.8–55.4 s under snow); the foot crossing's cycle began 32.1–52.1 s before.
  An estimate from the legal minimums and the TD96/2's settings gives 45–75 s for a regional train
  at 70–100 km/h.

## Train limits

### One train per line, no track reserved

On single track there is no opposing train to protect against. Lines that share track run it the
same way, and since issue #19 no train enters or is placed where it would meet another line's AI
train on track they share the other way, whether on it or still ahead ([The service](trains.md#the-service)),
so two AI trains no longer come to stand face to face for good; no block table is kept.

### A terminus is a piece end where OSM's routes end

The build makes a line end inside the map only there (`lines.map-test.ts` fails on any other end off
the edge), and its buffer stop, drawn and in the sim (`buffersOf`), stands at the line's end, the
only one there: on through track (Aulla's track 4 runs on north as the Lucca branch, a loop no train
drives) the map's track is drawn on past the beam. A route ending mid-piece (the Pisa => Aulla
Lunigiana route at track 5's stop) gives no terminus.

### A run-out with no track past it goes straight on

Past a terminal the run-out follows OSM's track beyond the play area as far as it runs in the built
terrain's box, profiled from the terminal's level as the rail in play is, then straight and level
along its heading. A terminal on the box's own edge (Cesena's four, the L's two) has none: its
run-out crosses the apron (the edge's heights drawn on outward, which only a track square to the
edge would lie on) straight on at its level, and the render draws it where the trains ride: Cesena's
at most 0.7 m over that ground, the L's 8.1 m under it 180 m past Equi Terme's end of the foot
(10.3° off square, along its hillside) and 8.8 m over it past the leg's north end. A run-out is
profiled on its own, so the line in play keeps its profile (by Rometta, before Aulla's part carried
the line on in play, the grade turned from −6.1 ‰ to −24.8 ‰ at the terminal). Nothing lowers the
ground under a run-out's bridge or draws a portal at a run-out's bore within the drawn run. No drawn
run crosses a bridge today, but since Sarzana's part one leaves a bore: past the west edge's
westbound track (the Parma–La Spezia's and the Pietrasanta–La Spezia's terminal) the run-out comes
out of the hill 161.4 m on, beyond the play area, and its last 31 m of drawn run lie in the open,
past a mouth with no portal.

### A run-out over a notch rides no ground of the game's

Where no tile is listed ([Tiles and the listed tiles](../map/files.md#tiles-and-the-listed-tiles)) the build profiles a run-out on the edge's
heights drawn on and writes no ground there, while the game's ground there is the nearest listed
node's. No run-out crosses a notch today: the Pontremolese's south run-outs ran through the notch
west of Fosdinovo's part until Sarzana's part filled it and took its lines on to the west and
south-east edges, whose run-outs stay over listed tiles, and Rometta's ran over the north-west notch
before Aulla's part, up to 13.7 m over that ground, out of view.

### SCMT watches only the buffers and backing up

The player may run at up to 130 km/h anywhere, over the line speed, through a box whose arms are not
down and onto another train. The lever forward rings the bell at once, but driven off Monzone at
full power the train's nose reaches Via Riolo, 115.6 m on, 18.3 s later at 11.7 m/s, the arms still
coming down (they take 19 s); an SCMT hold short of a box not down, as the AI's, would change the
controls and is not built.

### One line's train at a time

While the player has a line's train, the line runs no other, so the crossings and stations along it
wait until the stolen train is left and removed.

### A standing AI train ready to go

**A standing AI train ready to go** keeps every box within its strike-in ahead down for as long as
it stands there, as a real crossing stays closed for a train held in its approach.

### The arms are no wall

A car whose body already reaches the envelope when the arms start down clears the box under them,
and a walker holds by choice: the arm is drawn down through a car still under it.

### A dead end beside the track

A car that reaches a dead end within its turning circle of the track (Via Castel dell'Aquila's, 5.9
m from it by Gragnola) still turns round there, over the track, and may stand on it; traffic is
never brought out heading into a dead end and never picks one while another way goes on, so only a
car pushed or lost there gets in.

### Fleeing walkers keep to no crossing rule

Someone running from a car may cross a closed box, as the look-out then holds the train for them.

### A train keeps its speed

**A train keeps its speed** whatever vehicle, person or animal it strikes, and a car it drags is
never let go until the wall that held it ends. Trains are never damaged. A car wedged where it can
move neither off nor along (walls across the track ahead of it and beside it) is not moved at
all: the creeping train passes through it, up to 1.34 m deep for 1.1 s, measured under the road
bridge by Equi Terme while that bridge's parapets still stood at every level, across the track
(#91); a train that stopped for it instead would block its line for good.

### Animals can still end up on the track

Brought out off it and walking only to its own side, an animal that bolts runs straight away from
its fright, over the track too, and a cow shoved by its herd can stand inside the envelope (by
Gragnola, one rested 1.3 m off the centreline after bolting, another 2.5 m off after a shove). The
look-out then holds the train for it.

### The first train passes out of view

Every window shows the same ground on foot since the picture is about 540 texels tall ([ADR
0016](../adr/0016-a-picture-540-texels-tall.md)): a 16:9 one ±30 m across and ±33.75 m deep about
the player (a 1280×720 window is 640 × 360 texels at 10.7 texels a metre), and the line's nearest
point is 36.8 m from the start. A 1920×1080 window, which showed that ground before, caught the
train in the frame's top-right corner for 6.0–6.4 s in seeds 1–16, under the HUD's score, and a
1280×720 one, which then showed ±26.7 × ±30 m, never; now both show what the 1920×1080 one did.
Showing it longer would take a start nearer the line or a wider view there.

### No platform passengers

Nobody waits on the platforms or boards.

### Nobody on a rail deck

The track over a rail bridge is no ground to stand on, so walk walls round a bridge's deck, on the
deck's level, stop whoever walks the track onto it or steps onto it from beside it ([Collision
walls](../map/walls.md)): one across the rail bed at each end, and one along each side wherever the
ground beside it stands on the deck's level, so walking in at an angle or round an end's tip ends
at a wall too. Onto the bridge over the underpass east of Monzone's station the player stops at its
end on the rail bed, 5.5 m over the road's cut under the deck. Someone walking beside the track goes
on past the deck outside its wall.
Whoever is under the deck, a level or more down, never meets the walls. Two ways onto a deck stay:

- Where a road or a platform meets a deck on its level, at an end or beside it, the wall opens for
  its walkers, and someone walking on through the opening still steps off onto the ground under the
  deck, at the ends the map checks list ([Checks: decks and
  tunnels](../map/checks-decks-tunnels.md#under-the-decks-and-at-their-ends)).
- The walls stop walkers alone: a vehicle driven along the track meets none at a bridge's end.
  Someone who gets out of it on a deck less than a level over the ground under it stands on the
  walls' level, and where no road or platform opens them cannot walk off. They leave in the vehicle
  or, should it be destroyed there, by boarding a train: one in service stops for them and creeps
  past slowly enough to board ([The look-out](trains.md#the-look-out), [Boarding](#boarding)). On a
  track no train runs on, only reloading the page gets them out then.

A deck walkers stand on (where a train would strike them) would close both.

### No derailment

A train keeps to its line at any speed and whatever it strikes, though by a rule like OpenRails'
(unbalanced lateral acceleration over 2.5 m/s² for a second or two derails, over 3.5 m/s² tips) one
would leave a 300 m curve at 116–125 km/h. The lines in play curve no tighter than 200 m over 40 m
chords (the CTR's own drawing reads 191 m over 20 m), but a run-out follows OSM's polyline as drawn:
Rometta's turned 15° at one vertex 471 m past the terminal, a curve of about 76 m over 20 m chords,
before Aulla's part took it into play.
