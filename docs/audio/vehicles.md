# Sounds: engines, trains and bells

## Engines

Each engine's sound comes from how the sim says it is built (`VEHICLES[model].engine`: fuel,
strokes, cylinders, displacement, aspiration, idle and redline), through `timbreOf` in
`synth/engine.ts`; the revs and load it plays are the sim's drivetrain's. The rules were fitted to
the four hand-tuned engines they replaced:

- **Pulses** per crank revolution: half the cylinders on a four-stroke, all of them on a
  two-stroke. The firing frequency is rpm / 60 × pulses.
- **The cycle and fuel** set the class: the waveform (a petrol four's sawtooth, a diesel's 0.3
  pulse, a two-stroke's sharp 0.12 pulse), the mechanical noise (a diesel's knock gated at the
  firing rate at 0.6, a two-stroke's rattle at 0.15, a petrol four's valve train not gated), the
  formants' Q, gains and spacing (the second at 3.3× the first on a four-stroke, 2.3× on a
  two-stroke) and the waveshaper's drive (2.5; 4 on a two-stroke).
- **Size scaling**: the first exhaust formant is 330 Hz for 1242 cm³ and goes as the cube root of
  the displacement (a resonance goes as 1/length), 1.3× higher on a two-stroke's expansion
  chamber. The idle lowpass sits 2.7× above it (2× on a two-stroke), the highpass at an eighth of
  it (a fifth on a two-stroke), never under 30 Hz. The sub (the half-order triangle) is 0.25 at
  310 cm³ a cylinder, rising 0.15 per decade of the size of each cylinder, held to 0.1–0.4.
- **The redline lowpass** keeps a number of harmonics of the firing frequency there: 20 on a petrol
  four, 11 on a diesel, 66 on a two-stroke.
- **A turbo** whines (0.015, the diesel's bigger one 0.02), tightens the formants' Q by 0.8,
  lifts their gains to 0.8 and 0.35, the drive by 1 and takes a fifth off the noise.

| Model | Pulses | Wave | Sub | Formants (Hz) | Lowpass idle–redline (Hz) | Highpass (Hz) | Noise gated | Turbo |
|---|---|---|---|---|---|---|---|---|
| Panda (1242 cm³ petrol four) | 2 | sawtooth | 0.25 | 330, 1089 | 891–4133 | 41 | no | no |
| Ape (50 cm³ two-stroke single) | 1 | 0.12 pulse | 0.13 | 1252, 2879 | 2503–7480 | 250 | 0.15 | no |
| Truck (12 880 cm³ turbo-diesel six) | 3 | 0.3 pulse | 0.38 | 151, 499 | 409–1265 | 30 | 0.6 | 0.02 |
| Giulia (1995 cm³ turbo petrol four) | 2 | sawtooth | 0.28 | 211, 697 | 571–4000 | 30 | no | 0.015 |
| 500 (1242 cm³ petrol four) | 2 | sawtooth | 0.25 | 370, 1220 | 998–4133 | 46 | no | no |
| Grande Punto (1242 cm³ petrol four) | 2 | sawtooth | 0.25 | 297, 980 | 802–4133 | 37 | no | no |
| Duster (1461 cm³ turbo-diesel four) | 2 | 0.3 pulse | 0.26 | 266, 877 | 717–1650 | 33 | 0.6 | 0.02 |
| Tipo SW (1598 cm³ turbo-diesel four) | 2 | 0.3 pulse | 0.27 | 303, 1001 | 819–1650 | 38 | 0.6 | 0.02 |
| Ducato (2287 cm³ turbo-diesel four) | 2 | 0.3 pulse | 0.29 | 242, 800 | 654–1540 | 30 | 0.6 | 0.02 |
| Tractor (3200 cm³ turbo-diesel four) | 2 | 0.3 pulse | 0.31 | 193, 635 | 520–898 | 30 | 0.6 | 0.02 |
| ATR 220 power pack (12 816 cm³ turbo-diesel six, the MAN D2876) | 3 | 0.3 pulse | 0.38 | 152, 500 | 409–990 | 30 | 0.6 | 0.02 |

### The ATR 220's power pack

The ATR 220's power pack is a train's (`TRAINS.atr220.engine`, through `engineSpec`): built like the
truck's six, it differs only in its redline lowpass, its rated 1800 rpm against the truck's 2300.
It idles at 600 rpm, firing at 30 Hz, on the 30 Hz highpass: the tone rests on the formants and
the shaper's harmonics, and plays 16.9 dB (RMS) under its rated revs at full power, the truck's
17.0. Trains take no damage, so its `KNOCK` is 0.

Geometry alone is wrong for the Giulia: its 2 l would put its formants at 282 and 930 Hz, barely
under the Panda's, but its sports exhaust is voiced darker, so `EXHAUST` scales its formants by
0.75. It is wrong too for the cars that share an engine or nearly: the 500 and the Grande Punto
have the Panda's 1.2 FIRE, so the 500's short tailpipe plays 12 % higher (1.12) and the Punto's
longer one 10 % lower (0.9); the Duster's 1.5 dCi and the Tipo SW's 1.6 MultiJet would sit 3 %
apart, so the Duster's longer, larger system plays 15 % lower (0.85); the Ducato's 2.3 MultiJet
would sit 1 % from the Duster's (269 against 266 Hz), so the long exhaust under its floor plays
10 % lower (0.9: 242 Hz, between the Giulia's 211 and the Duster's 266); the tractor's 3.2 would
sit 1 % from the Ducato's (241 Hz), so its short upright stack off a big muffler plays 20 % lower
(0.8: 193 Hz, between the Giulia's and the truck's 151); the bus's 6.7 l six would sit 2 % under the
tractor's (188 Hz), so its big silencer boxed in the engine bay plays 10 % lower (0.9: 169 Hz,
between the tractor's and the truck's). Each vehicle also draws a
`variant` from its entity id (`hash01`), which moves its pitch ±2 % and its formants ±4 %, so two
Pandas side by side do not sound alike; the calibration renders and the ignition's catch play the
nominal 0.5. Each pair's formants stand more than 1.04 / 0.96 apart, so their ranges never overlap
whatever the variants, though at their nearest only 1.2 % apart (a high Duster under a low Ducato, or
a high tractor under a low Giulia; 2.6 % for a high Grande Punto under a low Panda, 3.4 % for the 500 over the Panda): the Punto's
slower starter (`CRANK`), its horn pair and its length tell it from the Panda too.

### How damage wears an engine

Crash damage (the sim's `Damage`, [gameplay.md](../gameplay/damage.md#damage)) wears the voice (`WORN` in
`synth/engine.ts`). An engine as new plays exactly as built: its damage nodes are made only on the
first update with any damage (few engines ever take some). Its output gain only falls with damage,
while the knock and the backfires it adds are sized so a worn engine still peaks under its nominal
(0.385–0.436 at the redline at damage 0.9, measured below).

- **Duller and weaker** from the first crash: the lowpass closes by up to 35 % and the load's drive
  by up to 30 %, and the output loses up to 2 dB, which `engineQuiet` counts.
- **Rough** from damage 0.2, before any smoke shows: slow brown noise (its corner at 77 Hz: lumps,
  not hiss) wobbles the output under its unity gain up to 0.4 deep and jitters the firings' pitch
  up to 40 cents.
- **Knocking** from the medium stage: a 1.4 kHz band of noise (Q 3) struck once a crank turn, at
  each model's measured `KNOCK` (Panda 4, Ape 1.5, truck 8, Giulia 5.5, 500 4, Grande Punto 4.5,
  Duster 6, Tipo SW 5.5, Ducato 6.2, tractor 6.6, bus 7.4, so that idling at damage 0.9 it plays 16 dB (RMS) under the
  firing tone),
  half as loud under full load, which masks a real knock.
- **Misfiring** from the severe stage, when the sim's drivetrain does (`misfire`, its 0.25 s
  windows, so the cough heard is the lurch felt): the voice falls toward 0.15 with a 5 ms time
  constant (settled in about 25 ms) and each misfire pops a backfire, a thump at about 180 Hz and a
  crack at about 1.5 kHz.
- **Dead** once destroyed or drowned ([Damage](../gameplay/damage.md#what-a-crash-costs-and-what-it-shows)):
  the horn and the siren stop with it. A destroyed one's fire takes over until the blast, and its
  engine coughs out over 2.4 s (`dyingEngine` in `director/stricken.ts`). Its revs run down
  from what they were (at most 60 % of the redline) to 40 % of its idle, its ignition cut but for
  five ever shorter, ever weaker catches, each cut popping a misfire's backfire. One switched off
  whole just stops (0.3 s), as a drowned one does even in a burning car: the water in its
  cylinders locks it at once. A wreck met already burning has no engine left to hear.
- **A wildfire** ([Wildfires](../gameplay/wildfire.md#wildfires)) crackles with the same `fire` voice,
  one for each 16 m patch that burns, 72 dB at 1 m for one cell and 10·log₁₀ of their count over it
  (`WILDFIRE`, TUNED): a patch wholly alight plays 2 dB over a burning car. The two loudest fires sound.

### What a crash leaves sounding

Two horns may go on by themselves after a crash (`director/stricken.ts`). They play the car's own
horn voice under the horns' cap (the three loudest, at most 2 dB over gain 1), so a crash renders
nothing more for them, and both end by themselves, or when the car burns
or drowns. A wreck, destroyed or drowned, sets off neither:

- **A parked car's alarm.** Half the cars of the models sold with one (Panda, 500, Grande Punto,
  Duster, Tipo SW, Ducato), drawn by entity id, sound it when a crash hits them where they stand:
  0.4 s on, 0.4 s off for 27 s, inside UN R116's 25–30 s, as long on as off, 1–3 times a second. A
  hit while it sounds adds nothing; one after it sets it off again. Getting in and starting the car
  cuts it, and a car that someone has driven has its alarm off from then on.
- **A stuck horn.** The first crush of a car's nose at 10 m/s or more (barrier-equivalent) jams 30 %
  of the horns on, for 3–8 s, both drawn by entity id; it can happen once to each car.

The traffic sets off neither by itself: near Monzone station, in four seeds of 3
minutes, it hit no parked car and crushed no nose at over 5 m/s.

## Trains and level crossings

A train is heard as the sim moves it, car by car (`director/rail.ts`):

- **Power packs.** One engine voice under each end car (`engine:id:0` under the active cab,
  `engine:id:1` under the far one), at the train's `trainRevs`: idling at 600 rpm with the power
  off, up to 1800 under full power, whatever the speed (the hydrodynamic transmission). Each
  draws its `variant` from the train's id and its index.
- **Wheels and clacks.** One `rails` voice per train, at the nearest point of its cars in the open
  ([A train's wheels are a line source](propagation.md#a-trains-wheels-are-a-line-source)). Its params carry each axle's s (8 on the ATR 220's B′2′2′B′: two per bogie, 2.6 m
  apart, `WHEELBASE`, the outer bogies 2.5 m in from the noses, the Jacobs bogies at the joints)
  and the switches near them on the line (`switchesBetween`): wherever an end of a piece of track
  the line does not run on lies on it (the Gragnola loop's two, found from the map's geometry, so
  any line's switches are found alike). Between them nothing clacks: RFI lays running track as
  long welded rail (its design manual, as Italferr's 2022 designs for the Pontremolese quote it),
  and the Lucca–Aulla's rails from Fornaci di Barga to Aulla were welded in 2015 (Il Tirreno, 10
  August 2015). The voice schedules each axle's clack 0.3 s ahead (`LOOKAHEAD`, as the fire's
  crackle) when it will reach a switch, keeping per axle the s up to which it has scheduled
  (`clacksAhead`): each switch clacks once per axle per pass, at any frame rate, and a reversal or
  a stall starts afresh. Under 0.5 m/s nothing clacks. So the bogie pairs give the "ta-tak" of a
  train running through a station's switches, 72 ms apart at 130 km/h.
- **Brakes** squeal from the wheels' place while the train brakes harder than a tenth of its
  emergency rate over its last metres, below 3 m/s, in full from 1 m/s: an AI train's stop squeals
  for 8 s, the player's on the full service brake for 4. It plays quietly, by ear
  ([Known limits: trains](limits-trains.md#trains)); the player's own, from its cab, 52 dB(A) at the seat
  (`OWN_TRAIN_DB.brakes`). Released from holding it (from the
  full service step, `serviceShare`, or more: standing, the lever's full brake, the emergency
  brake), their air vents once from the same place, the bus's sigh (`airBrake`): a standing train
  hisses as it pulls away. Easing off a lighter brake vents nothing.
- **Curves** grind and squeal while a bogie rounds a curve tighter than 300 m (`curveSqueal`),
  coming and going within it, loudest at 260 m and under: 100 of the bogie's 2.6 m wheelbases, where a bogie's angle of attack passes
  10 mrad and squeal becomes likely (Vincent et al. 2006). It comes from the bogie on the curve
  nearest the ears, heard out of a tunnel's mouth (`director/ways.ts`) only while that bogie is in the tunnel. A curve is a
  stretch where the circle through the line's points 60 m either side stays under 300 m, gaps under
  20 m bridged, longer than a train's bogies stand apart (17 m), so a train squeals through it
  unbroken from one bogie to the next (`curveAt` in `places/track.ts`); it reads as one radius, its
  tightest. Over 20 m the CTR's vertices, every 12–21 m, read as bends of 157 m by Monzone, and over
  40 m a single vertex turning 6.3° by Pontremoli read 272 m, and each bogie squealed past it in a
  burst of its own. Wet or snowy rail silences it, as rain does a real curve's (Thompson et al.
  2018), dry in a tunnel. On the built map a train squeals on two curves of 269 m past Monzone toward
  Gragnola (one in a tunnel), at Gragnola (280 m), on the Lucca–Aulla's approach to Aulla
  (226–259 m) and on the Pontremolese from Filattiera north past Pontremoli (18–22 curves of
  215–292 m on each line that runs it, 7–8 of them under 260 m), and faintly on bends of 285–296 m
  by Minucciano, Monzone, Gragnola, Fivizzano and Vezzano Ligure; passing at line speed, a train
  holds each squeal at least 2.4 s. The player's own train squeals from its cab as its brakes do, at
  64 dB(A) at the seat (`OWN_TRAIN_DB.squeal`) through the cab's lowpass.
- **Horns.** The player's H in the cab holds the high tone and N the low one, from the roof at the
  nose, through the cab; the lever gives one at a time, the high one while both keys are held. An AI train's `Whistle` plays its honk there, echoing off rock faces.
- **Tunnels** and **the cab** as above ([Tunnels](propagation.md#tunnels), [Inside a vehicle](hearing.md#inside-a-vehicle)).
  Riding through a tunnel (the cab's car in a bore, `seatOf`), no wind, rain, roof drumming,
  crickets or cicadas play, the masking floor is the stillest air's, and the bore's reverb rings round the
  cab ([Tunnel reverb](hearing.md#tunnel-reverb)); the own wheels play as in the open
  (6.0 dB over gain 1 in the 225 m tunnel past Monzone, as just before it), where the wind bed had
  blown as loud as them and the ground effect, both ends of the path under the terrain, had taken
  4.5 dB of them.
- **The crew door.** Getting into a train's cab plays its door opening and closing 0.7 s later where
  the player now sits, heard through no cab, as a car's door is; getting out plays it where they
  stand. It is the truck's steel cab door (`CREW_DOOR` in `director/vehicles.ts`), the nearest
  analogue, at a car door's 82 dB(A) at 1 m: no train's crew door is measured. No starter plays:
  the power packs idle whoever drives.
- **Hits** with trains crash as steel ([Data flow](data-flow.md#data-flow)): a car into a train, two trains, a
  buffer stop; a person or an animal a train strikes thuds, groans or cries out as from a car.

A level crossing rings one bell per box (`plBell:index`), at its centre, while `crossingAt` says so:
two bells on its posts started apart would flam. Inside its posts it gets no louder: its `rMin` is
the distance from the centre to its nearest arm's post (`posts`, 5.2–8.9 m on this map), where the
real bells stand; at its 0.3 m Via Riolo's bell played 15.6 dB louder at the centre than at the
posts and ducked the whole mix 8.8 dB on every stroke. Each box's bell is its own unit (`variant`,
from its index), detuned up to ±20 cents (±1.2 %, pitch and stroke rate together; an estimate):
Gragnola's two boxes, 242 m apart, go into their warning in the same step, and two copies of one
loop started together would fuse into one bell between them. The bell (`synth/crossing.ts`) is the
trains research's measurement of an Italian automatic crossing's (Commons, "Il segnale acustico di
un passaggio a livello automatico", CC BY-SA 4.0, analysed only): single strokes every 1287.4 ms (9
intervals of 1285–1291 ms), each ringing until the next, falling −12 dB in 100 ms and −30 dB in
about 1 s, its partials at 1233.5, 1526, 1720 and 2502.6 Hz (the hum, T60 5–8 s), two doublets at
3737/3762.7 and 5157/5182 Hz beating at 25–26 Hz (the stroke's brightest, T60 1.2–2.5 s), 4398,
6720, 8536 and 10314 Hz (0.4–0.65 s). One period is rendered in pure TypeScript per context: each
partial's ring summed over every stroke before it in closed form (a geometric series), so the loop
holds the steady ring of a minute of strokes and wraps on a stroke with no seam; a 1.2 ms seeded
click marks the stroke. It plays from offset 0, so it starts on a stroke, and stops within 0.3 s
when the arms are down.
