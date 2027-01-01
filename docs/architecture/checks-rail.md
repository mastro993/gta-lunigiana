# Checks: railway tests

The railway's tests (`src/sim/__tests__/trains*.test.ts`, `trains*.long-test.ts` and
`src/sim/rail/__tests__`), beside the others in [Checks: simulation, streaming and HUD
tests](checks-sim-hud.md):

## The whole game with trains

- `src/sim/__tests__/trains.test.ts` (and `trains.long-test.ts`): the service (a new game's train
  dwelling at the station
  nearest the start and its body passing the line's point nearest the start within 2 minutes, for
  seeds 1–8; a train running the whole line both ways, calling at every station within 3 m of its
  stop on dry and wet rail and under snow, never reaching a road box before its arms are down,
  laying over and removed the step it runs past the drawn run, whistling for the long tunnels;
  keeping 30 m behind a train ahead, and dropping back to it from 15 m behind a moving one; the
  dispatcher waiting for its braking distance clear, 1 m either side of it, and stopping behind on
  its plan; `SetTrains`, a call sent before the first update applied after another schedule's
  tick; a dwell held while the clock stands), Via Riolo's cycle for a train leaving Monzone, a
  train standing short of an open box closing it and waiting where it stands, one past its hold
  point never on the road before the arms are down, one standing 900 m out demanding the box from
  its strike-in and never braking for it, no train past its run-out's end and dry rail in tunnels,
  `RailRng` never reaching traffic, people or `Rng` (with other dwells, and with no trains at
  all), a `Determinism.check` over 60 s of the whole `update` on a staged map (a train leaving
  Monzone over the crossing through its whole cycle, one arriving at a station, one whistling into
  a tunnel), and a save taken while the arms come down playing on alike. Its long runs step the
  railway alone (`railStep` in `src/sim/rail/testing.ts`). Beside it, with the whole `update`:
  `trains-traffic.test.ts` and `trains-traffic.long-test.ts` (a queue at Via Riolo's closed box
  clear of the box and of the junction
  before it, patient, and a walker holding short of the track, all going on once it opens; a queue
  for a box a standing train holds down honking 6 s after 120 s, and a walker there going another
  way after them; keep-clear at an open box, and of a car standing on the road's axis past the box
  with the widest lanes, no car at cruise standing on the track; the warning's gentle stop or
  clearing; no car onto the track from Via Riolo's south-east arms, the arms down or no room past,
  nor a truck from the north-west at 13 m/s), `trains-strikes.test.ts` and
  `trains-strikes.long-test.ts` (a car struck at 80 km/h wrecked and thrown off; a car into a
  standing train taking a wall's hit; the player sprinting
  into a standing train's side stopped, not knocked down; a train creeping into a car pinned
  against a wall across the track (`acrossWall()`) shoving it unharmed, one at 6 m/s wrecking it
  with two hits in all; a car shoved
  against a wall beside the track (`besideWall()`) scraped past at a walk, unwrecked and never hit;
  a man on the track running off at the alarm and the train stopping short; a train held for a car
  sounding the horn 10 s, keeping the box ahead down and creeping on; the player stepping on and
  off the track's edge in front of a held train hearing its alarm every 2 s, never two at once;
  someone too near struck, the player killed and back at the start; a `Determinism.check` over 20
  s of a train held, striking and wrecking a car, and a save taken mid-hold playing on alike) and
  `trains-world.test.ts` and `trains-world.long-test.ts` (a car and a walker under the two rail
  bridges by Monzone as with no train; a swimmer under the Aulella's rail bridge in a spate as
  with no train; the player on the track over a road tunnel struck, and a man there held for;
  walking in along every road into the road tunnels under the line (`underpassWays()`), the
  footing their floor under the track, and the player there not struck by a train passing over;
  walking down a road onto a level crossing (`downToBox()`), struck by a train passing over;
  animals brought out along the line within 1.5 km of Monzone station (`broughtOut` in
  `railway.ts`: 40 games 125 m apart, 164 animals), none on its track at grade (along the whole
  line in `trains-world.map-test.ts`); a cow over the tunnel unmoved and one beside the track at
  grade running from the train's body and from a whistle, a cow keeping to its side of the track
  for 3 minutes, and traffic, people, animals and `Rng` the same with a train far off as with
  none) and
  `trains-driving.test.ts` and `trains-driving.long-test.ts` (the player's train, driven with
  `liveKeys`, keys a test plays as it
  goes, through `start`'s `input`, or seated aboard with `aboard`: a train stolen at Monzone, its
  driver running from the cab's other door; the lever forward ringing Via Riolo's bell before the
  train moves; an AI train boarded at its far cab with its active cab on a bridge, its driver out
  of the far one; driven to the next station and stopped on its platforms, backed up no faster
  than 30 km/h and boarded at its far cab; no getting out above 1.5 m/s, over a stream or inside a
  tunnel's mouth, where the player goes through to the far cab, and stepping down at grade over a
  road underpass and under a road bridge; the view's ground on the highest rail bridge; SCMT
  stopping it at the buffer stop, and one too fast striking it; a train driven into an AI train,
  running or dwelling, both stopping; a stolen train left removed once out of view and its line's
  next train due; a knockdown scored; a save taken while driving playing on alike; and a
  `Determinism.check` over 30 s of the theft and the drive).

## The railway's modules

- `src/sim/rail/__tests__/*.test.ts`:
  the lines (their s, run-outs from the end speeds, a stored run-out run out to the run-out's
  length and straight on along its heading at its last height past it, points, speed limits,
  `linesNear`, stops, shared track over three synthetic lines, one stretch over their joints; the
  map's within 4 km of Monzone station, `lines.test.ts`, each run-out on the stored track vertex
  by vertex and straight and level past its end, and over the drawn run, within the bounds, off
  bridges and out of tunnels, the terrain at most 0.05 m over its bed and 0.5 m under it, the
  rail bed's `BED` and `BANK`: `checkTerminals` in `railway-checks.ts`, which the map before the
  run-outs failed, 16.75 m over the bed 192 m past Rometta), the cars on their pivots, the
  crossings' cycle, demand and
  strike-in (`barriers.test.ts`), the boxes within 4 km of Monzone station (all five today), their
  lines at grade and their approaches with a second box on one road (`crossings.test.ts`), the
  train's dynamics against the FSE poster's figures, the AI driver's stops and limits, and in
  `service.test.ts` (and `service.long-test.ts`) a map whose second line runs the first's track
  the other way round: every box
  closing for either line's trains, an AI train keeping behind the other line's, and the
  dispatcher keeping an entry clear of it on their shared run-out, and the two lines' trains
  meeting on it, two AI trains running at each other both stopping 30 m apart, the dispatcher
  holding a train back from the other line's running at its end, a new game standing their first
  trains on platforms apart and the same way, with no hit and nobody face to face in its first 15
  min, and two trains overlapping over a piece joint pushed apart just to touch; boarding and
  getting out (`boarding.test.ts`), how many passengers wait at a station and where, a train's
  doors on the platform and the way off it (`platforms.test.ts`, and in `passengers.long-test.ts`
  those waiting at the start getting in before the train leaves, as many getting off one that stops
  and walking off to the street, none getting into a train standing driverless, nobody new coming
  while the doors are open, and a passenger after a reaction waiting again, leaving by the way off
  or, off the platform, giving up; `platforms.map-test.ts` has a train call at every station with a
  way off, running either way, and everyone who gets off reach the street or go down the stairs, clear
  of every track; the long tests have one who takes fright on Sarzana's platform run down them, off every
  track too), where the stairheads stand (`stairheads.test.ts`),
  SCMT, the end stops and trains meeting (`collisions.test.ts`);
  the trains as bodies, fouling the track and the animals' side, kept 3 m off the nearer of two
  lines side by side at Aulla and short of a bridge it crosses at grade (`bodies.test.ts`), the
  look-out's reach, its held states and its alarms at least 2 s apart, held again and again for
  someone stepping on and off the track included (`lookout.test.ts`), the crossing rules for
  traffic, a car already braking stopping at 6 m/s² in the warning and one too fast for the line
  holding short of a full way in's junction included (`roads.test.ts`), and the senses with the
  train's death curve (`senses.test.ts`).
