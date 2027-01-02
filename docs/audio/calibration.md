# Calibration and mix

## The calibration table

`src/audio/director/levels.ts` is the mix's one calibration table:

- `ENGINE`, `OWN_ENGINE_DB`, `LEVELS`, `ROLLING` and `OWL`: each kind's level at 1 m and size, as
  in the catalogue (`LEVELS.thunder` also stands `aloft`: 154 dB(A), `rMin` 300 m, no ground
  effect; `ROLLING` is a train's wheels per metre of train, at 130 km/h).
  Every synth peaks near 0.5 (−6 dBFS) at the loudest params it is meant for and scales itself
  with its physical params: an engine idles 17–26 dB (RMS, 23–29 A-weighted) under full load at
  the redline, tyres follow the rolling law, a crash its speed. The level in the table is the one
  at that peak.
  `talk` and `yell` are a man's: `speechLevel` puts a woman's or a child's 3 dB under talking and
  7 dB under yelling (`SOFTER`; Pearsons, Bennett and Fidell 1977 measured women and children at
  55 and 82 dB(A) against men's 58 and 89).
- `GUNSHOT`: each gun's level at its muzzle (134, 138 and 140 dB(A) at 1 m), which mainly sets how
  far off it still plays at its cap: every take is scaled to the same nominal peak, a gun's takes
  matched by the RMS of their first 100 ms (`takeGains`, `synth/gunshot.ts`).
- `BEDS`: the wind, cricket and cicada beds at the ears at full strength and density (60, 42 and 48
  dB(A)), and the rain's in a 60 mm/h downpour (64); `GALE_DB` (65), the loudest the wind bed plays;
  `ROAR_DB` (79), the loudest water plays; `ROOF_DB` (66, behind `roofDb`), the roof's drumming
  in a downpour. `windDb`, `rainDb` and
  `roofDb` (here), `cricketsQuiet` (`synth/nature.ts`), `cicadasQuiet` (`synth/cicadas.ts`),
  `rainQuiet` (`synth/rain.ts`, the drops' kinetic energy), `thunderQuiet` (`synth/thunder.ts`, the
  air on its way), `WALK_DB` (`synth/steps.ts`), `engineQuiet` (`synth/engine.ts`, A-weighted:
  the engine's gain law, 11 dB under at idle, and what its filters and its light drive take,
  measured per model (`FILTERED`), so 23–29 dB under idling with no load, none at the redline under
  full load, 2 dB more at full damage),
  `clunkQuiet` (`synth/impacts.ts`), `crashQuiet` (`synth/crash/index.ts`, the crash's level law: 18
  dB under at a 2 m/s bump, none at the 15 m/s reference, 6 dB over from about 30 m/s, 2 dB more for
  a ringing guard rail or sheet wall), `breakQuiet` (`synth/breaks.ts`, a fence or a hedge giving
  way: 6 dB under per halving of the speed under 14 m/s, 12 at most), `animalQuiet`
  (`synth/animals.ts`: a plain meow 12 dB under a yowl), `railsQuiet`, `brakesQuiet` and
  `curveSquealQuiet` (`synth/rail.ts`: a train's wheels 30 dB under per decade of speed under 130
  km/h, its brakes and its curves by their squeal): how far the wind, rain, crickets, cicadas,
  thunder, walking-step, engine, clunk, crash, break, meow, wheel, brake and curve synths play under (or over) that, so masking counts the sound
  actually played. All but `windDb`, `rainDb` and `roofDb` live beside the synths they describe,
  derived from the same numbers.
- `MOST_DB`: the most a one-shot's direct sound or a held voice plays over gain 1, a one-shot's
  echoes keeping the way's own level and a held voice's own fade (its `quiet`) counted. A gunshot
  at 4 dB: recorded on the audition page in headless Chrome (2027-01-02, each gun's single shots
  and a 2 s burst 5 m off, in a street, a valley and a tunnel) it peaked at −4.4 to −6.7 dBFS and the
  limiter took at most 0.5 dB, the Motosega held down too; 300 m off it peaked at −13 to −24, and in
  the tunnel, whose bore takes 15 dB of it by then, at −28 to −36. A
  crash at 8 dB, where the limiter takes a few dB of a 15 m/s crash's peak (nearer, at
  about 25 dB over, it took 20 dB off the hit and gave the sub-hits back as loud as the hit: an
  echo); an explosion at 10 dB, 2 dB over a crash, as its crest is 6–7 dB where a crash's is 13
  (below); thunder at 2 dB, because its loud part lasts seconds, so its crack stays under the
  limiter's −6 dBFS going in; a train's honk at 2 dB, as thunder: at 130 dB it would come 14.7 dB
  over gain 1 from 20 m in the open, and its loud part lasts 1.2–2 s, the alarm again every 2 s
  while a train is held. Rendered through the mixer with a 40 Hz pilot to read the limiter's gain:
  at 8 dB a long blast was ducked 2.1 dB centred and 3.1 dB at the widest pan, the alarm 3.3 and
  4.4 dB, for 1.3–1.6 s; at 2 dB, 0.6 and 0.1 dB, the alarm 0.8 and 0.3 dB, the output peaking at
  −8.8 to −4.7 dBFS. The player's own horn and siren and a train cab's horn at 2 dB, as thunder,
  since they last as long as H (or a train's N) is held: through the cabin a closed car's horn would
  play 4.4 dB over gain 1, the Ape's 20.4, the tractor's 16.4, the siren 3.0 and the cab's horn 8.3, louder
  than an AI train's honk beside the train. Held through the mixer in headless Edge (the
  limiter's `reduction` read every 128 samples, its mean over 3 s), the limiter took nothing of a
  closed car's horn or the siren alone, 11.3 dB of the Ape's and 8.1 of the tractor's, and 0.3–1.0
  dB of a closed car's horn or the siren with the own engine at 90 % of its redline under full
  load; at 2 dB, nothing alone (every horn's peak going in −9.1 to −12.6 dBFS, the cabin's lowpass
  taking the voicing) and at most 0.7 dB with the engine (the siren over the Giulia's), the
  tractor's 1.1. A-weighted, a closed car's horn at its cap plays 1.3–3.4 dB under that engine and
  7.8–8.2 dB over it cruising (half the redline, a third of the load). A curve's squeal at 2 dB,
  its own fade (`curveSquealQuiet`) counted so a gentle curve keeps its level, as thunder, since it
  too lasts seconds.

## Engine trims

**Engine trims.** Each model's `TRIM` (`synth/engine.ts`) is 1 / its own peak at the redline under
full load, measured on the audition page: "Render all" plays every model at {rpm: redline, load: 1}
and at idle, and flags a redline row whose peak falls outside 0.42–0.6 as "off nominal". With the
derived timbres and the old hand-set trims (0.538, 0.336, 0.435, 0.48) the redline rows peaked at
0.551, 0.531, 0.587 and 0.512 (three runs in headless Chrome within 0.001 of each other), so the
trims are 0.488 (Panda), 0.316 (Ape), 0.371 (truck) and 0.469 (Giulia), which peak at 0.499–0.501.
The ATR 220's power pack peaked at 0.485 on the truck's trim, so its trim is 0.382, which peaks at
0.499–0.500 (seven runs). The 500, the Grande Punto, the Duster and the Tipo SW were trimmed the
same way: 0.492, 0.481, 0.405 and 0.376, which peak at 0.499–0.501 (three runs); the Ducato's
0.408 (0.4 peaked at 0.490) peaks at 0.500 (three runs), the tractor's 0.347 (0.4 peaked at
0.577) at 0.500 (three runs), the bus's 0.374 (0.36 peaked at 0.481) at 0.500. Their knocks were
measured as the seeded idle at damage 0.9 with the knock against the same with every `KNOCK` at 0
(the sample-wise difference against the second's RMS): 16.2 dB under the tone (500), 16.4 (Grande
Punto), 16.4 (Duster), 16.4 (Tipo SW); the same render puts the Panda at 16.8, the truck at 15.8
and the Giulia at 15.6. The Ducato, first set to a knock of 6, played 16.7 dB under its tone; 6.2
plays 16.4. The tractor's was measured so (its seeded idle rendered twice in one page, Math.random
seeded alike, differs by 1e-9; the same render puts the Ducato at 16.35): first set to 6.5, it
played 16.56 dB under its tone; 6.6 plays 16.43. The bus's was measured so beside it (the tractor's
16.43 again): first set to 7.5, it played 16.32 dB under its tone; 7.4 plays 16.43.
Idle plays under the redline by (RMS) 20.4 dB on the Panda, 25.8 on the Ape (its 250 Hz highpass
and its lowpass closing to 2.5 kHz), 17.0 on the truck (its clatter), 22.1 on the Giulia, 20.7 on
the 500, 20.1 on the Grande Punto, 18.6 on the Duster, 19.5 on the Tipo SW, 17.9 on the Ducato,
17.2 on the tractor and 17.2 on the bus.
Worn to damage 0.9 at the redline under full load they peak at 0.406–0.419 (Panda), 0.385 (Ape),
0.403 (truck) and 0.433–0.436 (Giulia) over two runs (the wobble is random), 0.411 (500), 0.419
(Grande Punto), 0.402–0.403 (Duster, three runs), 0.397 (Tipo SW) in one, 0.400–0.403 (Ducato,
four runs), 0.392 (tractor, one seeded run) and 0.403 (bus, one run), under the nominal; the
truck's loudest knock (at the redline off the throttle, damage 0.99) at 0.139. "Render all" flags
any engine row over 0.6 as "over nominal". The fire peaks at 0.33–0.38 (−22.5 to −22.9 dBFS RMS)
over two runs; every explosion at 0.5, scaled there by the renderer (−20.5 to −22 dBFS RMS over
its 2.9–3.6 s). The train's and the crossing's synths were fitted the same way, so their loudest
rows peak near 0.5: a train rolling on at 130 km/h at 0.49–0.69 over fifteen runs (RMS −19.5 to
−19.9 dBFS; the clacks' bursts are drawn at random, and "Render all" flagged none of its rows),
over six runs at 80 km/h 0.30–0.33 (−25.5 to −25.9) and crawling at 20 km/h 0.043–0.058 (−44.2 to
−44.5); over four runs the brakes braking hard at 2 m/s 0.46–0.57 (−19.2
to −19.9; the judder is random); the wheels grinding round a 220 m curve over six rows, each from
its own place in the loop and its gate, 0.78–0.84 (−10.3 to −18.7, as much of the row as the gate
shuts), round a 280 m one 0.39–0.41 (−15.8 to −17.2): it is set to the A-weighted level of the
single tone it replaced, which peaked at 0.39–0.49, its clicks rounded off at 2.5 times its RMS,
and "Render all" flags none of its rows; the bell 0.50 (−28.8, its centroid 4.5 kHz); the player's horn
0.466 (−13.8) at its high tone and 0.572 (−14.7) at its low one, both on one gain, and an AI train's
long blast 0.466, its alarm 0.569 (its low blasts). Through the cab at the 2 dB cap the low tone plays
1.8 dB(A) under the high one, and the limiter takes none of either (peaks −10.4 and −12.6 dBFS out).
The car horns peak at 0.498–0.503: the Panda 0.499, the Giulia 0.502, the
Grande Punto 0.500 and the Tipo SW 0.503 on the Giulia's gain, the 500 0.499 and the Duster 0.498
once their gains, first set as the Panda's (0.2) and the Giulia's (0.112), peaked at 0.452 and
0.531 and were scaled to 0.221 and 0.105. The Ducato's pair (280 + 350 Hz) first peaked at 0.274 on
a gain of 0.11 and was scaled to 0.201, which peaks at 0.500; its RMS is −14.4 dBFS, 5 dB over the
other pairs' at the same peak, its two low tones leaving a lower crest. The tractor's single square
tone (330 Hz) first peaked at 0.537 on a gain of 0.2 and was scaled to 0.186, which peaks at 0.499;
a square wave's low crest puts its RMS at −12.7 dBFS, the Panda's at −16.7. The bus's pair (250 +
315 Hz) first peaked at 0.557 on a gain of 0.12 and was scaled to 0.108, which peaks at 0.502. The
air brake's sigh peaks at 0.486 (−25.1 dBFS RMS, its centroid 5.9 kHz: a valve's jet, its Strouhal
peak some 0.2 × 340 m/s over a port of 10–15 mm, an estimate; with no lowpass over its hiss it sat
at 9.9 kHz).
- `HEIGHT`, `MOUTH`, `WATER_R_MIN`: source heights (each species' mouth) and the water's 1 m
  clamp.
- `CAPS`, `KEEP_DB`, `TOWERS`: the voice caps and their hysteresis.
- `DELAY_FROM` (40 m), `REVERB` (with `snow`, the share of the send a full snow cover takes),
  `ECHO_MIN_DB` and `echoes(sound)`: delay, the reverb send and echoes.

## From level to gain

`mixGain` (`acoustics.ts`) turns a level into a gain. Real levels span 54 dB from a running step
to a horn, too much for a game mix, so only the source levels are compressed, around 120 dB(A) by 0.6;
the losses on the way stay physical, so distance and occlusion cues keep their size:

gain = 10^((120 + 0.6·(L1m − 120) − losses − 85.2) / 20)

The 85.2 (`FULL_SCALE`) puts a running step on stone heard from 1 m (62 dB(A)) at gain 1: its
synth's nominal peak. After compression a horn is 32 dB above a running step at 1 m instead of 54.
A number in the table moves one kind against the others and nothing else.

The beds and water are known by their level at the ears, so that level is what is compressed:

- the wind at its strength, 60 + 40·log10(strength) dB(A). Its voice (body and leaves alike follow
  strength²) already plays that far under its nominal by itself, so the bed's gain gives back what
  the compression leaves of it; past strength 1 the voice stays at full and the bed's gain carries
  a gale up to `GALE_DB`;
- the rain at `rainDb`, its voice already `rainQuiet` under its nominal, likewise; the roof at
  `roofDb`, at the seat through no cabin; the cicadas at `BEDS.cicadas` less `cicadasQuiet`, their
  voice already that far under, likewise;
- water at the line-source level `places` finds at the ears, with only the obstacles and the cabin
  as losses, so a river 200 m away is not compressed as if it were a louder source 1 m away. It
  plays and masks at most `ROAR_DB`, gain +10.2 dB: rendered centred through the real emitter and
  mixer, a river's voice lost next to nothing to the limiter at +8.9 dB of gain, 1 dB or less at
  +10.8 and about 3 dB at +14.9 (2.7 at `flow` 1, 3.6 at 0.4), where the Lucido's rapids 2 m off
  would play in the yearly flood, and a held voice holds that dip over the whole mix.

The crickets' density moves their level by up to about 12 dB (fewer singers in a quieter chorus)
and is played as is.

## Measured levels

What comes out, on the game's meter (`gta.audio.level()`, the master's RMS over 43 ms of the mono
downmix (L + R) / 2, which reads a centred voice at its per-channel level, 3 dB under the voice
before the pan, and a panned one lower):

- on foot in Monzone's street the valley sits near −40 dBFS (the wind bed at the 35 dB(A)
  background, the Lucido behind the houses), a meadow near −43 by day and −37 on a warm August
  night, its crickets singing, a windy ridge near −31;
- the player's own walking steps peak near −22 dBFS (−20 at the loudest);
- the Lucido 15 m away in the clear reads −25; behind the houses it plays 15 dB lower through a
  2.8 kHz lowpass;
- a car cruising past 10 m away at 14 m/s peaks near −20 dBFS, 71 cents sharp coming and 69 flat
  going;
- the player's cabin idles near −30.5 (Panda) and −28.7 (Giulia), and pulling away from a
  standstill at full throttle for 4 s (the revs the sim's drivetrain reports climbing from the
  clutch's launch through the gears, load 1) reads a median of −14.4 (Panda, peaks −13.2) and
  −13.4 to −13.7 (Giulia, peaks −10.2 to −10.6);
- the loudest near sounds go past gain 1 and the master limiter holds them near −2 dBFS: a honk
  10 m away, and the door slam and starter heard from the seat (a train's crew door 12 dB over,
  getting into the cab at Monzone, `?seed=1`, and out);
- the player's own horn and siren, which through the cabin's 22 dB would play 4.4 and 3.0 dB over
  gain 1, play at their 2 dB cap (above). In the Carabinieri car at the start of `?seed=3` the
  siren reads a median of −16.7 dBFS on the meter (−28.7 before it) and the limiter takes nothing;
- crashes, as the sample peak of either channel. Within about 15 m in the open a crash's way
  would play it more than 8 dB over gain 1 (the player's own comes 21–26 dB over, no cabin, 2–3 m
  from the contact point), so its direct sound plays at that cap: in Chrome (single renders, the
  output captured) a Panda at 12 m/s into a house peaks −6.4 dBFS and into another Panda −7.2, an
  8 m/s roll onto the road −5.4 and a 7 m/s landing on it −3.6, each 11–21 dB under its peak
  300 ms later. Played at 25 dB over, the limiter took up to 20 dB off the same hits and, released,
  held the output within 1–3 dB of the peak 300 ms on, the crunch's sub-hits as loud as the hit.
  Further away (the game's own chain rendered offline, the median of six renders, before the cap,
  which does not reach them): a Panda into a house at 10 m/s peaks −15.5 dBFS 30 m away (−27 on
  the meter), at 5 m/s −23.5, at 15 and 20 m/s −12.6 and −9.7; a Panda–Panda, a tree, a bank, the
  guard rail and a stone wall at 10 m/s −12 to −20 at 30 m.
- the player's own clunk plays 10.3 dB over gain 1 (no cabin, from the seat) and peaks, into the
  limiter, at −8.1 dBFS bottoming out at 1.5 m/s, −5.6 at 2 m/s, −2.1 at 3 m/s and +2.1 just under
  a crash's 5 m/s (its buffer's 0.5 peak × the speed's gain × the director's × the master's 0.8),
  so from about 2 m/s the limiter takes it, and the rest of the mix dips for its 0.25 s release.
- explosions. Within about 20 m in the open a blast's way would play it more than 10 dB over gain
  1, so its direct sound plays at that cap, 2 dB over a crash's: the blast's crest is 6–7 dB where
  a crash's is 13, so it is louder at the same peak. Through the game's mixer offline in Chrome
  (four renders each, the output's sample peak of either channel): centred, a blast at its cap
  meters −7.3 to −8.6 dBFS and peaks −3.3 to −3.4, the limiter taking 2.3–2.5 dB; a 40 m/s Giulia
  wreck at the crash's cap −12.8 (peak −2.7, the limiter taking 5.3) and the reference crash −14.2.
  At 12 dB the limiter took 4.1–4.3 dB off the blast, at least 1 dB held into the roar for up to
  0.8 s. Panned 0.43 in a street (a reverb send of 0.8, as at `?seed=7`'s spawn), the blast meters
  −9.8 to −11.1 and peaks −2.9 to −3.0, the limiter taking 4.2–4.4 dB (at least 1 dB for
  0.5–0.8 s), against the wreck's −14.2 to −14.6 (7.1–7.3 dB) and a 12 m/s Panda's −15.5 to −17.3.
- a settled storm at the spawn (5 mm/h) reads a median of −29.5 dBFS (loudest −23.9), about
  10 dB over a dry day, as `rainDb` says it should.
- a train, from the spawn in Monzone (`?seed=1`, the director's gains recorded in the game for
  130 s): the ATR 220 idling at the station is masked, its power packs 24 dB under their nominal
  (`engineQuiet`); Via Riolo's bell, 81 m off, at −38.9 dB for the 19 s it rang (the warning and
  the arms coming down); then the train pulling away from 53 s, its power packs held from 50 s in
  as they rev up and rising to −24.8 dB, its wheels from 55 s to −20.6 dB as it passed, all
  released by 107 s. The meter's median read −38.9 dBFS, the street's traffic and the Lucido as
  loud.
- a train squealing round a curve, 15 m beside the 269 m curve past Monzone toward Gragnola. In
  the game (`?seed=3` at noon, line 0's train pulling out of Monzone, 2026-12-31) its wheels
  squealed unbroken for 8.1 s at the measured level; replaying a director's frames through the
  game's voices, emitters and mixer offline read the game's meter within 0.1 dB. So the pass was
  replayed at 15 m/s with every voice the director holds there (the wheels, the power packs, the
  Lucido, the wind) and a car passing 20 m behind the ears. At the measured 100 dB(A) at 7.5 m the
  squeal played up to 8.8 dB over gain 1: the meter's median rose 7.7 dB through the curve (−20.5
  dBFS against −28.2 muted), A-weighted 15.5 dB (19.9 while it squealed), the limiter took up to
  5.6 dB of the whole mix, and the squeal stood 9 dB over the wheels' roar at 500 Hz. At 75
  (`LEVELS.curveSqueal`) it plays 6.2 dB under gain 1 at its loudest: the meter's median rises
  1.7 dB through the curve and 2.8 while it squeals (its gate open in about a third of the
  curve), A-weighted 3.3 dB (9.2 while it squeals, its energy at 2–8 kHz, where the train has
  little), and the limiter takes nothing. By octave bands the wheels stand 2–17 dB over it in
  theirs (63–500 Hz), the packs 17–30 dB (63–250 Hz) and the river 6–18 dB up to 1 kHz, under it
  only from 2 kHz. 60 m off across the open side it raises the meter 0.4 dB (0.7 while it
  squeals; at 100 it rose 2.8 and 7.7), the passing car still heard over it, and 60 m off on the
  near side, where the train is 26 dB fainter than at 15 m, it is culled under the Lucido. In the
  player's own cab, at 64 dB(A) at the seat (`OWN_TRAIN_DB.squeal`), the meter rises 0.1 dB,
  A-weighted 1.0 (1.9 while it squeals), the wheels and packs over it in all their bands. 3.5 m
  from the curve it plays at its cap, 2 dB over gain 1, where the train alone makes the limiter
  take up to 3 dB and the squeal adds up to 4.
- a train stopping at a station, heard from its platform 3.5 m from the track (2027-01-01): the AI
  driver's own stop, its brakes at 0.1–0.4 of the emergency rate, replayed offline as the curve's
  squeal was, with every voice the director holds there. Before, at the 91 dB(A) an ICE3's brakes
  measured 7.5 m off, held to 2 dB over gain 1 and opening from 6 m/s, the squeal lasted 19 s: at Equi
  Terme the median rose 15.8 dB(A), the meter's 6.5 dB, and the limiter took 0.4 dB; at Aulla, a car
  passing 20 m behind, 15.8 dB(A), 5.5 and 0.7. At 56 (`LEVELS.brakes`), opening from 3 m/s, it lasts
  8 s and raises Equi Terme's mix 3.5 dB(A) and Aulla's 3.2 (4.4 and 4.1 while it is loudest), the
  meter 0.4 and 0.2 dB, and the limiter takes nothing. By octave bands the wheels, the packs, the car,
  the wind and people talking 2 m off stand over it in all of theirs; at Equi Terme it covers only the
  faint brook's 2 and 4 kHz. 15 m off it adds 0.3–0.6 dB(A) (10.3–10.5 before), and 60 m off nothing
  (0.5–1.2). An emergency stop 3.5 m off raises the mix 7.5 dB(A) for 2 s (16.5 for 5), the limiter
  taking nothing. In the player's own cab, at 52 dB(A) at the seat (`OWN_TRAIN_DB.brakes`), a stop on
  the full service brake squeals for its last 4.4 s, 4.0 dB(A) over the cab's mix (at 64, from 6 m/s,
  7.8 for 8.7 s).
- a train's brakes venting, on Monzone's platform 3.5 m from the track (`?seed=1` at noon): the
  train dwelling there released its brakes after 51 s, one sigh at 4.6 dB over gain 1 from its
  wheels' place. The meter's median rose from −25.0 dBFS over the 3 s before to −19.8 for the
  0.6 s it lasted, then to −12.7 over the next 2.4 s as the power packs spooled up.

## The weather and the limiter

The weather's sounds stay under the limiter. Below, the peaks per channel going into it (after the
0.8 master) and the most it took (`DynamicsCompressorNode.reduction`, sampled every 1,024 samples).
"Replayed" means the real director's plays and holds, recorded in the game, rendered offline
through the real voices, emitters, mixer and limiter:

| Scene | How | Peaks in, L / R | Limiter took at most |
|---|---|---|---|
| the spawn in a settled storm (5 mm/h), 60 s: 9 thunders, 9 echoes, 1 cut short (seed 1) | live | −8.0 / −7.9 dBFS | 0.00 dB |
| under the west flank's rock (782 m): 40 mm/h, a 12 m/s gale with gusts of 2.3, a bolt 150–390 m off every 5 s and in-cloud flashes | replayed | −3.5 / −5.4 dBFS | 0.67 dB (0.33 % of blocks over 0.5 dB, none over 1) |
| the same without thunder echoes | replayed | −5.3 / −6.2 dBFS | 0.06 dB |
| the same with a bolt every 2 s | replayed | | 0.54 dB |
| inside the Panda, 60 mm/h, through a 15 dB cabin (today's 22 dB lets less in) | replayed | | 0.35 dB |
| the weather and the valley alone (rain, roof, wind, thunder, crickets, water, birds, bells), 60 s of storm, seeds 2 and 3 | replayed | −7.0 and −8.7 dBFS | 0.00 dB |

The knee starts at −9 dBFS and the threshold is −6, so the rain's loudest ticks reach the knee and
are never limited. The larger takes in a storm come from traffic, as before the weather (see
[Known limits and tuning](limits.md)).
