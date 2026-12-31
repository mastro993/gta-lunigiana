# Sound catalogue

Levels are dB(A) at 1 m at the synth's nominal peak, with the source's size `rMin` in brackets.

A dense texture of the kit's grains (the wind's leaves, the rain's dense drops and the roof's
patter, the tyres' gravel crunch) is never a plain loop of the kit's 3 s buffer: a loop repeats its
pattern every 3 s, every 1.5 s at the wind's double speed, where the same crackle landed on the same
footstep at a walk and read as a mechanical rustle in every wood. `shuffled` (`synth/graph.ts`)
plays segments of 0.3–0.9 s from random places in the buffer, each cross-faded into the next over
30 ms at equal power and scheduled 0.5 s ahead (the fire's crackle 0.3 s). Rendered offline in
headless Chrome over 120 s, 3–6 kHz, the wind in a full wood at strength 0.84 matched itself 1.5 s
later at r = 0.50–0.57 as a loop and 0.00 shuffled, the rain on leaves 3 s later at 0.36 and 0.00,
and the roof's patter at 0.55 and 0.01; the leaves' share stayed within 0.4 dB (3.6–3.7 dB over the
same wind with no woods as a loop, 3.7–4.1 shuffled), and "Render all" flags no row.

## Continuous voices

Held every frame they play:

| Kind | Made of | Plays when | Level |
|---|---|---|---|
| `engine` | `synth/engine.ts`: an oscillator at the firing frequency (a sawtooth, or a band-limited pulse for the Ape's two-stroke and the truck's diesel), a half-order sub, a waveshaper driven by the load, two exhaust formants, noise gated at the firing rate, and a turbo whine on the truck and the Giulia, all from how the engine is built ([Engines](vehicles.md#engines)). The revs, load, `damage` and `misfire` are the sim's: damage makes it duller, weaker, rough and knocking, and a misfire cuts it out with a backfire ([Engines](vehicles.md#engines)); each vehicle's `variant` (from its id) moves its pitch ±2 % and its formants ±4 % | a vehicle runs (AI traffic, or the player at the wheel) and is not destroyed, once its starter, if any, has caught; a train's two power packs always, one under each end car, at its `trainRevs` | at the redline under full load: Panda, 500 and Grande Punto 90 (2 m), Ape 92 (2 m), Duster and Tipo SW 92 (2.5 m: their turbodiesels 2 dB over the petrol fours), Ducato 93 (3 m: its 2.3 turbodiesel a dB over them), tractor 95 (2.5 m: its 3.2 turbodiesel under a thin bonnet and out of a short stack 2 dB over the Ducato, an estimate; Directive 2009/63/EC allows a tractor 89 dB(A) at 7.5 m, a limit, not a measurement), truck 98 (4 m), bus 96 (4 m: its 6.7 l six boxed in at the back of a long body 2 dB under the truck's 12.9 l, an estimate; Regulation (EU) 540/2014 allows a bus of its power 78 dB(A) at 7.5 m, a limit, not a measurement), Giulia 93 (2.5 m), an ATR 220's power pack 97 (3 m: TSI Noise's diesel-unit starting limit, 82–83 dB(A) at 7.5 m for both); the player's own car's 68 from the seat, their train's pack 66 from its cab (`OWN_TRAIN_DB`) |
| `tyres` | `synth/tyres.ts`: rolling noise rising as (v / 70 km/h)^1.5, a sett rumble at v / 0.14 m on stone, a two-tone squeal (980 and 1460 Hz) on asphalt and stone while the tyres skid, a gravel crunch on loose ground that grows with the skid (the kit's grains, shuffled so they never repeat, in a band at 1.8 kHz), and in sand a soft, dark roll and a low hiss instead (the grains three times as dense in a band at 900 Hz, cut over 1.6 kHz); the truck's and the bus's 6 dB louder and darker. A film of water on asphalt and setts hisses: white noise at 2–10 kHz at 0.45 × a light tyre's roll × the ground's `wet`, so a Panda on a fully wet road plays 4.3 dB(A) over dry at 30 km/h, 3.4 at 50 and 2.6 at 100 (95 % of the gain over 2 kHz), as roads measure (Harmonoise D09 §5.5 and §6.10.6, Freitas et al. 2009), a damp road (0.2) 0.2 dB, and the truck, hissing no louder over its louder roll, 2.6, 1.7 and 1.1, as trucks measure less than cars; loose ground soaks the film up. Snow on the ground blends every surface toward its sound by its cover: a dull, dark roll (0.42 × asphalt's level, its lowpass 0.4 × as high), no setts and no squeal, and a soft crunch as the tread packs it and throws it up, growing as the speed cubed (the grains twice as dense in a band at 1.5 kHz, cut over 4 kHz, as a step in snow): a Panda on snow plays 4.1 dB(A) under dry asphalt at 50 km/h and 2.3 at 90, where cars measured 4.5 and 1.7 (Danilevičius et al. 2023). A dry, bare road plays as it did before the weather reached the tyres, sample for sample. The skid is the sim's: its `amount` past grip, faded in as the tyre slides from 0.5 to 2.5 m/s, so a standing burnout and a locked wheel in a straight line squeal, an ABS stop at the limit (0.25) faintly | its wheels are down and it moves faster than 1 m/s or skids (a skid holds 0.05 s). The surface is the skidding wheel's, else the road's OSM surface on a carriageway (or within 0.5 m of its edge), else the land cover's; its wetness and snow cover are the ground's under the car's centre at its wheels' level, as the physics reads them for the grip (`underfoot`, [Wet ground, snow and grip](../weather/ground.md)), and the voice glides into a change of them, with no click | 98 (2 m) |
| `scrape` | `synth/scrape.ts`: the wall's surface played at the car's speed, ringing the car's panels and the wall's own modes, by `material` (below) | a car hits a wall at under 1.5 m/s while still moving faster than 2 m/s, or slides faster than that with its body down on the ground (`hullDown`: a corner of its box on the ground, on its roof, side or belly; the physics reports no hit for a slide); held 0.2 s past the last such frame, along the material of the wall or of the ground under the car (below). The wheels bottoming out do not grind; a landing hard enough to put the belly on the ground (the Giulia from about 0.6 m) does | 105 (2 m) |
| `horn` | `synth/horns.ts`: Panda 420 Hz, 500 500 Hz, Grande Punto 350 + 440 Hz, Duster 300 + 380 Hz, Tipo SW 450 + 560 Hz, Ducato 280 + 350 Hz, tractor 330 Hz (square), bus 250 + 315 Hz, Ape 610 Hz, truck air horn 150 + 185 Hz, Giulia 410 + 500 Hz | the player holds H at the wheel of anything but the Giulia, unless it is destroyed | 116 (2 m) |
| `siren` | `synth/horns.ts`: the Italian *bitonale*, 466 and 622 Hz for 0.75 s each (D.M. 20/03/1979) | toggled by H in the Giulia the player drives; it stops when they get out or the car is destroyed | 117 (2.5 m) |
| `beeper` | `synth/horns.ts`: a 1 kHz tone, 0.5 s on and 0.5 s off | a running truck reverses (faster than 0.3 m/s backwards) | 100 (2 m) |
| `fire` | `synth/fire.ts`: the roar, brown noise under 500 Hz flickering with the gust signal played 24× faster (0.75–12 Hz), and the crackle, noise bursts drawn at random and scheduled 0.3 s ahead: about 10 sharp pops a second at 2–6 kHz (2–6 ms), one deeper snap a second at 600–800 Hz (12–18 ms), mostly faint (each peak the square of a uniform draw), so it never repeats over the 5–10 s a wreck burns | a vehicle burns: destroyed (its `Damage` at 1) and not yet blown up, however still it lies, until the blast 5–10 s after it caught fire (or it is removed out of view) | 82 (2 m), TUNED: no recording measured; it sits 3–6 dB over an idling Panda at the same distance |
| `water` | `synth/water.ts`: bubbles ringing at their Minnaert frequency (van den Doel's model, `synth/bubbles.ts`), a pink-noise bed, and in rivers a boulder rumble and a slow surge. `body` is `river` (OSM rivers, and water 8 m wide or more), `stream` or `fountain`; `flow` comes from width and grade | the 4 loudest bodies within 400 m | from the water's level at the ears ([Water loudness](propagation.md#water-loudness)) |
| `wind` | `synth/nature.ts`: a brown-noise band breathing with gusts, a whistle on strong gusts, leaves in proportion to the crowns in leaf around ([Day, night and weather](hearing.md#day-night-and-weather): a bare wood's only in its evergreens; stilled by snow on the ground): the kit's grains at double speed in a 4 kHz band, shuffled (`shuffled` in `synth/graph.ts`) so the rustle never repeats. `gusts` 0…1 deepens the swells from half to 0.95 of its level and quickens them from half to twice the pace; the valley's usual is 0.5 (`VALLEY_GUSTS`) | always, one bed | 60 at the ears at strength 1, never under the floor (35 by day, 28 at night), up to 65 in a gale (`GALE_DB`) |
| `rain` | `synth/rain.ts`: a pink hiss, the drops near the ears coloured by what they land on, a runoff roar in heavy rain, bubbles on water ([Rain](weather-voices.md#rain)); `rate` mm/h, and the ground's `forest`, `built` and `water` shares | rain at the ears of 0.1 mm/h or more (`RAINING`) | `rainDb`: 64 at the ears in a 60 mm/h downpour (`BEDS.rain`, estimated), 43 at 1 mm/h, 50 at 4, 55 at 10, 62 at 40 |
| `roof` | `synth/rain.ts`: the drops ringing the roof panel's and the windscreen's modes, a dense patter, the roar of a sheet of water | rain at the ears while the listener sits in a car | `roofDb`: 66 at the ears at 60 mm/h (estimated), 45 at 1 mm/h, 52 at 4, 57 at 10, 64 at 40, heard through no cabin |
| `rails` | `synth/rail.ts`: the wheels' roar, pink noise in a band at v / 2.5 cm (the rails' roughness: 890 Hz at 80 km/h) with a brown rumble under 160 Hz, both (v / 130 km/h)^1.5, and a clack (a 1.9 kHz crack and a 130 Hz thump, rising as v / 130 km/h) as each of the 8 axles runs over a rail joint (every 36 m, `JOINT`) or a switch ([Trains and level crossings](vehicles.md#trains-and-level-crossings)) | a train moves: masked under about 0.5 m/s | a line source of 99.9 dB(A) per metre at 130 km/h along the cars in the open (`ROLLING`), 30 dB less per decade of speed (`railsQuiet`) |
| `brakes` | `synth/rail.ts`: white noise in three bands of Q 50 at 2.85, 4.1 and 5.6 kHz (disc brakes squealing), juddering with the gust signal ×40 | a train braking harder than a tenth of its emergency rate, opening up from 6 m/s to a stand (`brakesTargets`), from its wheels' place | 95 (3 m), TUNED: no recording measured |
| `plBell` | `synth/crossing.ts`: an Italian crossing's bell, measured: one stroke every 1.287 s of twelve partials (1.2–10.3 kHz, two beating doublets), a loop of its steady ring ([Trains and level crossings](vehicles.md#trains-and-level-crossings)) | a road's level crossing from its warning until its arms are down (`crossingAt`), one voice per box at its centre | 92 (0.3 m, raised to the box's posts' distance): at least 90 dB at 1 m (the Wegh eLCSP's data sheet), heard from at least 100 m by law |
| `trainHorn` | `synth/horns.ts`: EN 15153-2's high tone, 660 Hz, a sawtooth climbing out of a 5 % droop over a 0.12 s attack, voiced at 1.2 kHz | the player holds H in a train's cab | 130 (2 m): TSI's 115–123 dB 5 m ahead, its lower end at 1 m; through the cab 97.6 dB(A) at the ears |
| `crickets` | `synth/nature.ts`: six Italian tree crickets (*Oecanthus pellucens*) on a 2.6 kHz carrier, chirping at the rate Dolbear's law gives for `celsius`, the air at the ears (once a second at 22 °C; `chirpRate` never slower than the 10 °C rate, so a voice held in the cold still chirps) | open ground outweighs buildings around the ears (`open − built` > 0; a beach's sand and the sea count as no open ground, as a river's gravel and a lake do: `none` in `AMBIENCE`, `places.ts`), in air of 10 °C or more (`echemeRate` > 0) and dry (under 0.1 mm/h) | 42 at the ears at density 1 |

### The scrape

The scrape is built from what the wall is made of. Each material has a surface: 32 m of wall
ridden at 10 m/s (3.2 s), rendered in plain TypeScript once per material, ahead of the first scrape
([Loops made ahead](host.md#start-pause-and-hidden-tabs)). It holds a pink bed (equal energy per octave, as in the reference recordings), grit (micro-impacts
with power-law heights), level dips at the joints between stones or sheet ribs, and damped knocks:
a guard rail's posts every 2 m and splices every 4 m, glazing bars, chips. The voice loops it at
v / 10 m/s like a record, so stones pass at v / 0.3 m and rail posts thump at v / 2 m. The loop
rings 8–12 of the car's panel resonances, drawn fresh for every scrape (Q 60–120, 150–3000 Hz),
and the wall's own modes:

- the guard rail: 12 bands at Q 300–500, half of them near its 176, 428 and 771 Hz bands, and a
  stick-slip squeal below about 3 m/s;
- sheet cladding: a wobbling ring;
- a tree: a short wood bank.

Masonry, stone and rock add grit and chips only; masonry is finer and brighter, stone swings
10 dB at every stone, rock is the harshest. Earth rings nothing: a dirt hiss at 0.8–3 kHz. Glass
adds a rare shard screech. The judder (the gust signal ×40) shakes the grind and opens the squeal
and the screech. The level rises 4.5 dB per doubling of speed (roughness noise, v^0.75), up to
full at 12 m/s, where every material peaks near 0.5. Doppler moves every band. A car sliding from
one wall onto another switches to the new material once it has met it for 0.25 s (a trunk passed
along a wooded bank, or contact jitter, keeps the old one) and crossfades in about 0.3 s; the voice
fades out over 0.3 s once it is no longer held.

Measured in Chrome at 12 m/s against the closest reference (a car's slide and grind after a BBC
crash: centroid 1.5–1.8 kHz, band flatness 0.33–0.51, octaves within 5 dB from 125 Hz to 2 kHz):

- the walls: centroid 1.8 kHz on stone and 2.0–2.1 on masonry, rock and sheet, band flatness
  0.36–0.45, octaves within 6 dB from 125 Hz to 2 kHz;
- the rail is the tonal one (band flatness 0.18–0.31);
- a tree is the darkest (1.5 kHz), earth sits at 2.4 kHz and glass at 3.8 kHz.

## One-shots

| Kind | Made of | Plays when | Level |
|---|---|---|---|
| `crash` | `synth/crash/`: rendered on demand from its exact params (pure TypeScript, a few ms; an echo replays the same render): each body's crunch, the parts that break and fall, what it hit: a wall's or the ground's material, or the other car's shell ([Crashes](crashes.md#crashes)) | a `wall`, `car` or `ground` Impact of 1.5 m/s or more, but an underbody one under 5 m/s (a clunk). One hit spans a few steps: within 0.1 s of a car's crash or clunk only a 1.5× harder hit plays again. Its params (below): the closing speed, the mass behind it (t), both bodies and their wear, the wall's or the ground's material, the surface debris lands on | 115 (2 m) for the reference crash; the render plays its own level under or over that. Its direct sound plays at most 8 dB over gain 1 (`MOST_DB.crash`) |
| `explosion` | `synth/explosion.ts`: rendered on demand (pure TypeScript, about 8 ms; an echo replays the same render): the blast wave's crack, the boom and thump of the fuel going up, the fireball's roar and whoosh, debris raining down on `surface` ([Explosions](crashes.md#explosions)) | an `Explosion` event, from the wreck's centre of mass, its debris landing on the ground under it (a bridge's deck, not the river under it) | 124 (3 m), TUNED: no recording measured; 9 dB over the reference crash, 5.4 in the mix. Its direct sound plays at most 10 dB over gain 1 (`MOST_DB.explosion`) |
| `break` | `synth/breaks.ts`: a fence giving way (posts snapping, two rails ringing thinly at about 310–2150 Hz, wire and bolts rattling down) or a hedge (a dull thump of stems under a dry rush of leaves and twigs), three variants each | each wall hit that broke one (`broke`), at the speed into it: louder with it, full from 14 m/s (`breakQuiet`); the car's own crush is a `crash` at the speed it lost, where that is one | 100 |
| `clunk` | `synth/impacts.ts`: the bump stops' rubber thump (110 → 55 Hz, the truck's a third lower), the suspension's steel clunking at about 330 and 760 Hz, loose trim ticking; three variants each, light and heavy | an underbody `ground` Impact of 1.5–5 m/s: the suspension bottoming out over a hump or on a light landing, several a second on a rough road, a landing's few steps merged like a crash's | 85 (1.5 m) at 5 m/s, 20 dB under a Panda's crash at that speed, 6 dB less per halving of speed down to 14 dB under; estimated, not measured against a recording |
| `melee` | `synth/melee.ts`: three 0.14 s sounds rendered once per context, a cloth sweep (`swing`: noise between 220 Hz and 2.3 kHz, swelling and fading), a dull body strike (`hit`: a falling 107 Hz thump under a short cloth slap) and a sharper guarded contact (`block`: a 183 Hz knock and a longer slap); a heavy punch plays 16 % lower, ±9 % in rate | a `MeleeSound` event, at torso height: the contact frame of each committed punch (`people.ts`) | 74 (0.65 m) for a heavy hit; a block 4 dB under it, a swing 11 dB under, and a light punch 3 dB under its heavy one (`LEVELS.melee`). Its direct sound plays at most 4 dB over gain 1 (`MOST_DB.melee`) |
| `thud` | a low thump and a cloth swish, full level from 12 m/s | a `person` or `animal` Impact (a knockdown, a kill, a cow struck), by a car or a train | 85 (1 m) |
| `groan` | `synth/voices.ts`, a formant voice in the person's own register (`cueVoice`: a man's from the lower half of the voice range, a woman's from the upper, a child's from its top) | 0.25 s after a thud, from a person hit who lives; a killed one is silent | 72 (1 m) |
| `door` | per model: opening (latch clicks, the seal), closing (thump, latch, panel ring) | the player gets in (open, then close 0.7 s later) or out (at their new spot), not when the blast of their car throws them out | 82 (1 m) |
| `ignition` | the starter whirring with a dip at each compression, then the engine catching: the engine voice blipped 70 % of the way from idle to the gearbox's `launch` revs at 70 % load for 0.12 s, settling back with a 0.25 s time constant | the player gets into a car whose engine was off; the engine voice takes over after `CRANK` (Panda 0.8 s, 500 0.7 s, Grande Punto 0.95 s, Duster 1 s, Tipo SW 0.9 s, Ducato 1.1 s, tractor 1.3 s, bus 1.4 s, Ape 0.4 s, truck 1.5 s, Giulia 0.6 s). Carjacking a running car plays doors only | 85 (1 m) |
| `honk` | one long or two short presses of the model's horn | a `Honk` event | 116 (2 m) |
| `airBrake` | `synth/impacts.ts`: the valve's thump (brown noise under 220 Hz, 35 ms) and the air venting, a hiss of 1.2–8 kHz peaked at 4 kHz dying over 0.2 s; three variants, ±5 % in rate | an `AirBrake` event: a bus comes to stand at a bus stop ([gameplay.md](../gameplay.md)) | 89 (1.5 m): Regulation (EU) 540/2014, Annex V, allows the vent after the service and parking brakes 72 dB(A) at 7 m from the body, 89 at 1 m, a limit, not a measurement |
| `trainHonk` | `synth/horns.ts`: the train's horn, one high blast of 1.2–1.8 s (RFI's "fischio prolungato moderatamente"), or `urgent` the alarm: four 0.3 s blasts, high and low in turn, 0.1 s apart (more than three short) | a `Whistle` event, at the train's nose (in a tunnel, at its portal) | 130 (2 m), as the player's; its direct sound plays at most 2 dB over gain 1 (`MOST_DB.trainHonk`: 20 m away in the open it would play 14.7 dB over) |
| `step` | `synth/steps.ts`: heel then ball, per surface (asphalt, stone, gravel, dirt, grass, leaves, sand) and gait, plus a snow crunch (`snow`, the `SNOW` tread): 64 steps baked, four variants each, played ±8 % in rate and ±2 dB | everyone on foot, at 2 steps a second at a 2.2 m/s walk and 3 at a 5.5 m/s sprint, counted from the distance actually moved (none while down or dead, none for someone moved over twice as far as their speed explains and 0.2 m more in a frame, as a teleport moves them); a run above 3.5 m/s; crunching where snow covers half the ground or more (`snowCoverAt`). The player's steps come from under the ears | 62 (0.5 m) for a running step on stone; walking 4 dB under |
| `scream` | `synth/voices.ts`: a sawtooth glottis on a pitch contour, breath noise, three vowel formants and a fast roughness, in the person's own register (`cueVoice`), so a child screams at the top of a woman's range; each person keeps one voice | a fright `Cry` from a child, and from 35 % of grown-ups (by id, `SCREAMERS`, TUNED); at most one cue per person per 4 s | 100 (1 m) |
| `talk` | `src/audio/speech`: a line of Italian-sounding speech in the speaker's own voice ([Speech](weather-voices.md#speech)) | a turn in a conversation, a gatherer's question to the victim ([Conversations and cries](weather-voices.md#conversations-and-cries)) | 58 (1 m) for a man, 55 for a woman or a child (Pearsons, Bennett and Fidell 1977: normal effort) |
| `yell` | the same line, yelled: higher, brighter, its vowels longer | a person's `Cry` that is not a scream, a gatherer's call, a robbed driver ([Conversations and cries](weather-voices.md#conversations-and-cries)) | 89 (1 m) for a man, 82 for a woman or a child (Pearsons et al. 1977: shouted) |
| `bell` | `synth/nature.ts`: a bell's inharmonic partials (hum, prime, tierce, quint, nominal...), each split to beat; four primes rendered, any pitch resampled from the nearest | the game clock, in Rome time: the hours only (1–12 strokes, 2.5 s apart) from 07:00 to 21:00, from the 4 loudest towers in earshot, each starting up to 6 s late by a seed hashed from its building's id (`Bell.seed`), which no part that reorders the map's towers moves ([Day, night and weather](hearing.md#day-night-and-weather)) | 118 (5 m) |
| `bird` | `synth/nature.ts`: autumn calls of the robin, great tit, blackbird ("chink" or "seee") and chaffinch ("pink"), 35/30/20/15 %; the tawny owl (`owl`): the male's hoot sequence, about 6 s, or in 30 % of calls the female's "kewick" (0.46 s) | songbirds from a tree 15–70 m away: 0.3 calls a second in full forest, plus 0.05 near houses, by the sun and the rain (`birdActivity`); owls at night from their woods ([Day, night and weather](hearing.md#day-night-and-weather)) | songbirds 85 (1 m); the owl 90 (1 m, `OWL`, estimated) |
| `bark` | `synth/nature.ts`: two to five barks of a big or a small dog through a formant tract | 4,116 farm dogs on Lunigiana with Sarzana's part (953 with Fosdinovo's; about one in eight homes, barns and sheds with open ground, a vineyard or an olive grove and no paving 5 m out): those within 200 m bark every 45 s on average, four times as often while the player runs or drives within 30 m; and a free dog's anger `Cry` in the sim, a big dog's bark from 0.95 of the usual size (`BIG_DOG`), a small dog's under it | 96 (1 m) |
| `moo` | `synth/animals.ts` ([Animal calls](weather-voices.md#animal-calls)) | a cow on its own (every 40 s on average), its `Cry`, its pain after a hit | 92 (1 m), an estimate between a man's shout and a bark |
| `grunt` | `synth/animals.ts` | a pig on its own (every 6 s on average), a `Cry` that is not a fright | 70 (1 m), an estimate within pigs' 60–90 dB |
| `squeal` | `synth/animals.ts` | a pig's fright `Cry`, its pain after a hit | 105 (1 m): piglets peaked at 101.9 dB (Engenharia Agrícola 2018), a grown pig's squeal is commonly put at 110–115 |
| `yelp` | `synth/animals.ts` | a dog's fright `Cry`, its pain after a hit | 90 (1 m), an estimate |
| `meow` | `synth/animals.ts`: a meow, or a cat's yowl of pain (`yowl`) | a cat on its own (every 60 s on average) and half its fright `Cry`s; the yowl after a hit | 75 (0.5 m) for the yowl, an estimate; a plain meow 12 dB under it (`MEOW_QUIET`) |
| `hiss` | `synth/animals.ts` | half a cat's fright `Cry`s | 65 (0.5 m), an estimate |
| `thunder` | `synth/thunder.ts`: rendered on demand in plain TypeScript from the flash's `distance` (horizontal), the ears' height over its ground (`ears`), `bolt` and `seed`: a near bolt's crack and boom, a far one's low rumble, an in-cloud flash's rumble with no crack, at most 20 s ([Thunder](weather-voices.md#thunder)) | each `lightning` happening heard at all, once its sound reaches the ears | 154 (300 m, aloft): 88 at 1 km and 66 at 5 km after its render's own air (`thunderQuiet`), 20 dB less per decade of `power` down to 0.3. Its direct sound plays at most 2 dB over gain 1 (`MOST_DB.thunder`) |

### What a crash's params say

A crash's params say what met: `body` is the Impact's `car` (query order, not necessarily the one
that struck; model and zone), `against` either the wall's or the ground's `material` or the other
vehicle's body (the contact sounds the same from either car). Each body carries its `worn`: the
director's record of the hardest crush (the barrier-equivalent speed, `crushSpeeds` in
`synth/crash/hit.ts`) that zone of that vehicle took before, so a mirror, a window, a lamp, a
windscreen or an airbag that went then does not go again. `surface` is what debris lands on: read
like a tyre's under the car for a wall hit (its contact point lies on the house front, often on a
verge or a paved strip off the street), at the contact point between two cars or under a car that
struck the ground. The ground a car lands or rolls on is no drive wall, so `wallAt` (which would
find the nearest house, trunk or rail within 3 m) is not asked: the road and paving (`asphalt`,
`stone`) crash against `road` (a heavy thump under the car's weight, the body grating on it) and
scrape like `masonry`, loose ground (`gravel`, `dirt`, `grass`, `leaves`, `sand`) like `earth` (the
soft, slow contact, the thud, dirt sprayed up). The material of a drive wall (`wallAt` in
`places.ts`) is that of the nearest wall source within 3 m of the contact point, if it is the wall
the car met (within 0.6 m of the nearest drive wall of any kind): a tree trunk (`tree`); a
building's walls by type (a greenhouse `glass`, the other industrial types, substations and silos
among them, `sheet`, the historic homes but the villas, churches, towers, castles, metati and ruins
`stone`, the rest `masonry`); a barrier (a guard rail `rail`, a garden wall and a city wall `stone`,
a fence `sheet`, a hedge `hedge`, a cliff and a breakwater's or a groyne's outline `rock`); else the bank itself: `rock` in the
bare-stone covers (a quarry's cut face, a crag, scree), and anything else, a steep bank or the end
of the map, is `earth`, though trees stand a metre or two off it (35 % of the probes 0.15 m off the
map's banks read `tree` before that rule, 3.6 % after). The barriers measured are those of the
contact point's tile (`placeAt`) whose box comes near it (`barrierBoxes`: a tile holds up to about
6,000, garden walls and fences most): a tile holds every barrier
within 32 m of it, so it holds all within 3 m of the point. On a tie the first offered wins: trunks,
buildings in the broad phase's order, then barriers in the whole map's. The buildings' lattice
counts from the lowest building's corner, so a part that adds buildings far off turns a tie either
way: with the Cisa's part (the corner at x −28424.8) the substation 22125 and the garage 54246,
which shares its longest edge, are parted by a cell line, and the test reads each kind's wall at a
point no other building comes within 0.5 m of.
