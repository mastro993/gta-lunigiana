# Animals

Dogs and cats live in the villages, cows and pigs on the farms out in the country. `Animals`
(`systems/animals.ts`) moves them, running from what `scare` (`systems/fright.ts`) finds them
afraid of, `Startle` (in the same file) scares cats and pigs at a crash, and `PopulateAnimals`
(`systems/populate-animals.ts`) keeps them around the player.

| Species | Radius (m) | Mass (kg) | Walk (m/s) | Run (m/s) | Home range (m) | Lethal (m/s) | Shoulder height (m) | Swim (m/s) |
|---|---|---|---|---|---|---|---|---|
| dog | 0.3 | 25 | 1.2 | 7 | 20 | 9 | 0.55 | 0.9 |
| cat | 0.15 | 4.5 | 0.7 | 7 | 12 | 7 | 0.25 | 0.4 |
| cow | 0.75 | 600 | 0.9 | 4 | 35 | 22 | 1.4 | 0.6 |
| pig | 0.4 | 120 | 0.6 | 4.5 | 8 | 13 | 0.7 | 0.5 |

`FAUNA` (`src/sim/fauna.ts`): the radii fit the drawn bodies; a cat weighs 3.5–4.5 kg; a Bruna
Alpina cow 600–650 kg (the local Pontremolese 450 kg, ARAER breed sheet); a cow led between pasture
and milking parlour walks 0.92 m/s (55 m/min, Massey University grazing studies). The other walks
are estimates; the runs, home ranges and lethal speeds (the impact speed that kills half the time)
are TUNED; the shoulder heights fit the drawn bodies (the water lifts an animal off its feet at
0.7 of it) and the swimming speeds are estimates. Each animal is 0.85–1.15 × its species' usual size (estimate), its radius × that and its
mass × its cube. Coats, by share (estimates): dogs black, brown, tan, white (a Maremma sheepdog),
or tan, black or brown with white; cats grey tabby (35 %), black, black and white, orange, white,
calico; cows crossbred 30 %, Limousine 25 %, Bruna Alpina 15 %, Frisona 15 %, Chianina 12 % (Tuscan
herds are mostly crossbred, Limousine and Chianina beef cows: University of Florence survey of
Tuscan cow-calf farms) and the Pontremolese, Lunigiana's own breed with 35 head in 2022 (ARAER), 3 %;
pigs pink 70 %, black 10 %, Cinta Senese (black with a white belt) 20 %.

### What they do

- **Water.** Animals keep out of the water as people do, unless they bolt; a cow wades a shallow
  slack stream to its pasture, and in deeper or faster water an animal paddles for the nearer
  bank ([water.md](../water/in-the-water.md#people-and-animals-in-the-water)).
- **Roaming.** An animal rests (a cat 4–20 s, a dog 3–12, a cow 8–40 grazing, a pig 4–15; TUNED),
  then walks to a random point within its home range of home, in the play area (`inPlay`: a cow 3 m
  inside an L's notch once walked at a point past the outline), where it may stand: cows on pasture
  cover (meadow, grassland, a ski piste, farmland), pigs on open ground, cats and dogs anywhere
  outdoors. A point on the railway's track at grade or over it is brought back to the animal's side,
  3 m off the centreline beside where it was drawn (`ownSide`, `rail/bodies.ts`, with the same
  draws), so animals never wander onto the line. A line on a bridge or in a tunnel is no barrier
  where the walk meets it (passing under a viaduct), but one at grade there is, whatever the line
  does beside the point drawn: judged beside the point, 210 of 212 walks from 8 m off the track 12 m
  short of a bridge to 4 m off it on the other side 2 m onto the bridge, two at each of the 106
  places on the map's lines where a bridge 10 m long or more begins after 20 m at grade (counted
  along each line), crossed the track at grade short of the bridge. Where two lines run side by side
  the one nearer the animal counts first, as its walk meets it first: taken in the order the lines'
  grid met them, 408 of 1,059 points 8 m beside a track at grade with another 2.5–6 m beyond it,
  drawn 20 m across both, came back short of 3 m off the nearer track's centreline, as near as 0.01
  m, at Aulla and in Sarzana's part (`bodies.test.ts`). Blocked for 1 s on the way it picks another
  point; with 4 points that will not do, it rests again.
- **Fear.** What scares each species (TUNED; a crash is `Startle`'s, below):

  | Species | A vehicle | A person | A horn | A train's whistle | A crash or a body struck | Cries out (`Cry`) |
  |---|---|---|---|---|---|---|
  | cat | faster than 3 m/s within 8 m | on the move (faster than 0.3 m/s) within 2.5 m | | within 30 m | within 20 m | fright, 50 % |
  | dog | faster than 8 m/s within 6 m | | | within 20 m | | fright, 30 % |
  | cow | faster than 8 m/s within 10 m | | an AI `Honk` within 15 m | within 40 m | | surprise, 50 % |
  | pig | faster than 5 m/s within 8 m | within 3 m | | within 30 m | within 20 m | fright, 80 % |

  A train's car counts as a vehicle by the distance to its body (a car's middle can be 10 m from
  an animal beside its end), and only on the animal's level. So does a vehicle: its level read
  toward the animal (`onOneLevel`, as people read it) stands within 2 m of its `Footing`: a cow
  grazing 8 m off a road on a 30% side slope, 2.4 m over it, stays as a car speeds by. Under the
  SR445's viaduct west of Gragnola a cat, a dog, a cow and a pig stay as a Panda rolls over them on its
  deck, where before they ran 15.2, 13.9, 7.8
  and 9.7 m, the cat, the cow and the pig crying out; at the foot of a 30% lane a cat runs from a
  Panda coming down at it 7.8 m off, its wheels 2.3 m over it (6.2 m off, read under its middle).
  A train's horn sounds 120–125 dB(A)
  at 5 m (UIC 644), about 20 dB over a car's (an estimate), so its whistle carries further than an
  AI horn.

  A scared animal runs at its running speed for 2–5 s away from the threat, and from a vehicle off
  its path (away from the point beside it on the car's path ahead); scared again while running, it
  runs at least 2 s more. It cries out only when the fright is fresh.
- **Startle** runs right after `Perceive`: cats and pigs within 20 m of a vehicle's crash at 4 m/s
  or more, or of a person or an animal struck, run in the step it happens. It reads that step's
  `Impact` events, which a save does not keep. The struck animal itself is skipped: it bolts when it
  gets up.
- **Barking.** A free dog that is walking or done resting barks (a `Cry` in anger) at the player on
  foot within 12 m (about once a second), at a walker coming within 6 m (30 %) or a vehicle faster
  than 2 m/s coming within 10 m (40 %), then stands facing them for 8 s: at most one bark every 8 s.
- **A dog on a lead** keeps its place by its walker by the same rule as a person
  ([Walking together](people.md#walking-together)), up to its own run of 7 m/s; it stands when the walker
  stands and runs when the walker flees. When the walker is gone or knocked down it lets go and
  stays where it is; when the walker is killed it lies by the body for 60 s (`MOURN`, TUNED), then
  wanders from there.
- Knocked down or dead, an animal slides to a stop; knocked down, it gets up after 2.5 s and bolts
  from the nearest vehicle for 3 s ([Knockdowns, deaths and score](damage.md#knockdowns-deaths-and-score)).
- Traffic brakes for an animal in its way, standing or lying dead, and waits for a living one as
  for a person ([Traffic AI](traffic.md)).

### Where they live

A farm (`src/sim/population/farms.ts`) is a farmhouse, barn, metato, shed or silo whose centre lies
on meadow, grassland, ski piste, farmland, farmyard, vineyard or olive grove cover (a farmhouse in
its olive grove is a farm, as it was when the grove was meadow). It is rural when fewer than 60
residents live within 140 m (`RURAL`, TUNED), and a pen (pigs live there) when it is a barn or shed,
or stands on a farmyard. Finding them reads the land cover under every building, so the build does
it (`bakeFarms`) and each tile file keeps the farms whose building's centre it holds
(`TileData.farms`, each with its building's index in the whole map's buildings); a farm's centre is
worked out from its building where its tile's farms are first read (`buildingCentre`), and its own
building is read from the tile at its centre (`farmBuilding`). A pasture for a herd is meadow,
grassland, a ski piste or farmland no steeper than 0.47 (25°, TUNED), 15 m from any building, 5 m
from any road's edge (roads in tunnels left out) and within 250 m of a rural farm. A ski piste is
grass cleared of its woods ([Pistes and lifts](../map/features-ski.md#pistes-and-lifts)), so the Zum Zeri runs count as
pasture and as open ground like the meadows beside them.

`PopulateAnimals` runs every 0.5 s and keeps each kind's count near the player (`ANIMALS`); cows and
pigs come out only where the player is out in the country, with fewer than 60 residents within
140 m, and only from 07:00 to 19:00 Rome time, every day (`farmAnimalsOut` in
`src/sim/population/outings.ts`, farm hours, an estimate); cats and free dogs are out at any hour:

| Kind | How many | At most | Where they come out | Despawned beyond |
|---|---|---|---|---|
| Cats | 0.02 × the residents within 140 m (Italy keeps about 0.2 pet cats a resident, 11.9 M cats for 59 M people, Assalco–Zoomark 2025; about one in ten out on the street at a time is an estimate) | 5 | 90–120 m out, on a peopled walk edge's verge 0.3–1.2 m past the walkers' line, or 1–3 m off the wall of a house along it | 140 m |
| Free dogs | 0.3 × the farms within 140 m (TUNED: about three farm buildings in ten have a dog lying out in the yard) | 3 | 90–140 m out, 4–8 m off a farm building in the play area (`inPlay`: a farm in an L's notch is not in the play area), on open ground | 140 m |
| Cows | 0.25 × the rural farms within 250 m (TUNED) | 8 | a herd of 2–5 around a middle 90–140 m out on pasture, each within 8 m of it on grass inside the play area (`inPlay`), 2.5 m apart | 180 m: a herd grazes up to 35 m from where it came out |
| Pigs | 0.15 × the rural pens within 140 m (TUNED) | 5 | 1–3 by a pen in the play area, 5–15 m off it on open ground | 140 m |

- Each run brings out at most one cat, one dog, one herd and one litter, never indoors and clear of
  walk walls, the water's edge and the railway's track at grade (3 m or more off a line's
  centreline, `offTrack` in `rail/bodies.ts`: 18 of 362 animals brought out along the line came out
  on it before, and a train braked for them). Every animal beyond its kind's reach is despawned, the
  dead and dogs on a lead included. Outside the farm hours the living cows and pigs beyond 90 m go
  in at once; those in view stay until the player leaves them behind. Dogs on a lead come with
  their walkers ([Parties](population-people.md#parties)) and count for no kind.
- Free dogs come out in village outskirts too, where houses stand on meadow or grassland cover
  (Monzone's start has 10 farms within 140 m, Equi Terme 19, Gragnola's centre none).
- With the player staged at each spot for 30 s: Gragnola's centre 4 cats; Vinca 3 cats and
  3 dogs; Monzone Alto 2 cats and 3 dogs; Monzone's start 1 cat and 3 dogs; Equi Terme 2 cats and 3
  dogs; the SR445 none; the farm at (375, 388) 5 cows, 2 pigs and 3 dogs.
