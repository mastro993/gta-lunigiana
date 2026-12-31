# Audio tests: in a browser

How to measure the sound of the running game, and what it measured.

1. `pnpm dev`, open http://localhost:5173 and, once the title card says "Press any key", press a
   key: it dismisses the card and starts the sound.
2. In the console (dev builds only), `gta.audio.context()?.state` should read `"running"`, and
   `gta.audio.level()` returns the master's RMS in dBFS (−100 when silent). `gta.audio.speaker` is
   the speaker: wrap its `hold` and `play` to count requests or check placements.
3. The Ritmo monitor (backslash) lists the audio schedule beside `update` and `render`.
4. To hear the night or the weather, set them from the debug menu (P) or the console, after the
   card is gone (the clock is held behind it): `gta.sky.setTime(2 * 3600)` for 02:00,
   `gta.sky.force("storm"); gta.sky.settle()` for a thunderstorm at its height, and
   `gta.sky.force(null)` to hand the weather back to the day's plan.

Measured in headless Chrome (`?seed=3`, keys sent over CDP, `gta.audio.level()` every 100 ms):
standing at the spawn −40 to −42 dBFS, walking there with step peaks up to −20, 15 m from the
Lucido in the clear −25, in the Carabinieri Giulia driving with the siren on −10.5 (peaks −3.5),
in a stolen Panda honking −13 (peaks −3.5); no console errors and no non-finite placement or
param. With the engines on the sim's revs (the speaker's `hold` wrapped to read the own engine's
params): in the Giulia idling −28.7 (750 rpm, load 0), pulling away from a standstill at full
throttle for 4 s a median of −13.4 to −13.7 and peaks −10.2 to −10.6 over three runs (1800 rpm
at the launch to 5419–5498, load 1 between shifts, to 13.6–14.6 m/s); in a parked Panda idling
−30.5 (800 rpm), the same pull-away −14.4 and peaks −13.2 (1800 to 5714 rpm, to 13.8 m/s), a
handbrake turn onto grass −9.9 (its tyres played at skid 1, sliding 27.9 m/s). On the audition page
"Render all" gives 141 rows in 7.1–8.4 s, none of the train or crossing rows flagged over 13 runs
(the crickets at 5 °C, a row these changes left alone, came out silent in 2 of them: its slowest
chirp can fall outside the 2 s measured). Measured apart, the damage and the weather gave 116 in
6.0–6.1 s, none flagged (104 with the weather alone, in 5.3–5.5 s, and 100 with the damage), and the
speech and the animal calls 102 in 3.9 s, none flagged (the speech rows peak at 0.5, a plain meow at
0.126). With sand's three rows, 144 rows in 7.6–7.9 s over four runs, none flagged: in sand a full
slide at the Giulia's top speed peaks at 0.18–0.22 (−26.2 to −26.4 dBFS RMS) with its centroid at
940–970 Hz, where the same slide squeals on asphalt at 2.35–2.38 kHz and the truck half sliding on
gravel at 15 m/s crunches at 5.0–5.1 kHz, a standing spin at 0.08–0.14 (−38.0 to −39.1) and
1.54–1.56 kHz, and a running step at 0.10–0.15 (−34.3 to −37.7) and 2.5–2.9 kHz, under gravel's
4.0–5.0 kHz and 0.14–0.26. At `?seed=7`, standing at the spawn
reads a median of −38.0 dBFS (−38.8 with crash damage in the game, nothing damaged yet); with
the nearer Carabinieri Giulia burning about 6 m away, −29.7, its crackle peaking at −18.6. With
that Giulia spawned burning in a playtest copy and blowing up at step 300 (5 s in; the meter at a
median of −32.6 over the 1.5 s before, `gta.audio.level()` and each channel's sample peak every
20 ms): its fire's voice is last held the frame before the blast, which plays once at its 10 dB
cap (pan 0.43, a reverb send of 0.8), its render and play taking 12 ms; the meter reads −10.5
within 60 ms, at most −10.8 over 0.1–0.3 s, −12.8 over 0.3–0.6 s and −15.4 over 0.6–1 s, falling
with no swell back up, while the louder channel's sample peak holds at −2.9 to −3.7 dBFS for
0.6 s, under full scale. An echo off a rock face follows 1.83 s later at −39.8 dB, the shell lands
0.73 and 1.03 s later (a clunk, then a 5.9 m/s crash on the road, at its cap), a fleeing
pedestrian cries out 2.65 s later; no console error, no non-finite placement.
Trains (`?seed=1` and `?seed=2`, 100 s and 75 s from the spawn, the speaker's `hold` wrapped): the
AI train idling at Monzone is masked, its two power packs held only once it pulls away (56 s in
at `?seed=1`); Via Riolo's bell rings for 19 s from about 35 s in; the wheels are held from 7 s
after the packs, all released by 111 s; no console error ([Calibration and mix](calibration.md)
has the gains).
Crashes (a Panda driven by CDP keys into a house, a stone wall, a tree and a bank at 5–15 m/s and
into parked cars at 9–15 m/s, `gta.audio.level()` and each channel's sample peak every 20 ms): the
played speed is the car's at contact (wall hits within 0.3 m/s of it, an oblique tree hit 0.5 under;
before the sim reported it, a 15 m/s hit played as 2.9 then 9.9 m/s); from the seat each peaks −0.3 to
−1.9 dBFS (the meter −12 to −14 over a cabin at −15 to −20 under throttle; −1.3 to −2.2 and the
meter −12.2 to −13.2 with the cabin balance on the crunch); on foot 6.6 m from an
11.4 m/s hit −2.8 (the meter −10), 10.5 m from a 5.1 m/s one −9.8; a play's render 1–8 ms, no long
task, no console error, no non-finite placement.
