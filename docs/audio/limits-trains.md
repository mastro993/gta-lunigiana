# Known limits: trains

What the trains' and the level crossings' sounds leave out or estimate. The rest of the audio's
limits, and where to tune every part, are in [Known limits and tuning](limits.md).

## Trains

- **Trains rest on one type test.** A power pack's 99 dB(A) and the
  wheels' 102.3 dB per metre play the ATR 220's type test at 7.5 m (starting 82 dB(A), passing at 80
  km/h 80), but how the 80 splits between its wheels and its engines is unmeasured: the game's
  packs, near idle at that speed, play 64 of it and the wheels the rest. Standing, it plays 54.5
  dB(A) on EN ISO 3095's mesh at 7.5 m where it measured 69: its packs idle 24 dB(A) under full
  power, as other engines' voices do, and no fans, compressor or air conditioning play. The cab's 24 dB is a guess sized to TSI's 95 dB(A)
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
- **A train's brakes squeal 35 dB under a measured train's, by ear.** An ICE3's disc brakes squealed at 91
  dB(A) 7.5 m off (a high-speed train's high-performance discs; the ATR 220's are unmeasured), and
  WMATA's trains at 87–95 in a subway station. Played at 91 and held to 2 dB over gain 1, 3.5 m from
  the track on Equi Terme's platform, a stop raised the mix 15.8 dB(A) for 19 s. At 56 (TUNED,
  `LEVELS.brakes`), over the last metres only, it raises it 3.5 dB(A) for 8 s and the limiter takes
  nothing; from 15 m off it is barely heard, from 60 m not at all
  ([Calibration and mix](calibration.md)). Do not raise it back to the measurement. How a squeal
  grows with the brakes' force is a guess, and every stop squeals, where a real train's may not.
- **A curve squeals 25 dB under the measured level, by the user's ear.** Round tight curves
  wheels squeal at 100–110 dB(A) 7.5 m from the track, 15–20 dB over the rolling (Vincent et al.
  2006, Kim et al. 2019). Played at the lower end, 100, 15 m beside the 269 m curve past Monzone it
  raised the mix 15.5 dB(A), masked the wheels' roar at 500 Hz and the river from 1 kHz, and the
  limiter took up to 5.6 dB of the whole mix: the user heard nothing else. At 75 (TUNED,
  `LEVELS.curveSqueal`) the limiter takes none of it there, and the wheels, the power packs and the
  river below 2 kHz stay heard under it ([Calibration and mix](calibration.md)). Do not raise it back to
  the measurement.
- **A curve squeals by rule, not by chance.** Every train squeals through every curve tighter than
  300 m on dry rail, on every pass, where a real one squeals on some passes and not others
  (friction, wear and the weather move it); within a curve it comes and goes as the gust signal
  opens a gate, not as the wheels' contact does. It stops on wet or snowy rail, but the louder
  squeal as a wet rail dries is not played. Its modes are other trains' (suburban stock on
  75–200 m curves), its grinding chosen by ear and set beside recordings of other trains and trams:
  the ATR 220's own were not measured. It is a 10 s loop, played from a random place: a squeal held
  longer would repeat (passing at line speed, none lasts 10 s).
- **A train's crash is the truck's body on steel** (`TRAIN_BODY`, `STEEL` in `src/audio/rail.ts`)
  until a train's own is judged by ear; a crash's mass is held to 30 Panda masses, so 108 t plays
  as a laden truck.
- **H in a cab sounds only the high tone**; the low one plays only in an AI train's alarm.
