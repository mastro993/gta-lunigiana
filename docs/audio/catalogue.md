# Sound catalogue

Levels are dB(A) at 1 m at the synth's nominal peak, with the source's size `rMin` in brackets.

A dense texture of the kit's grains (the wind's leaves, the rain's dense drops and the roof's
patter, the tyres' gravel crunch) is never a plain loop of the kit's 3 s buffer: a loop repeats its
pattern every 3 s, every 1.5 s at the wind's double speed, where the same crackle landed on the same
footstep at a walk and read as a mechanical rustle in every wood. `shuffled` (`synth/graph.ts`)
plays segments of 0.3–0.9 s from random places in the buffer, each cross-faded into the next over 30
ms at equal power and scheduled 0.5 s ahead (the fire's crackle 0.3 s). The fade in and the fade out
are curves on two gains in a row: the browser moves a curve whose start has passed to the present,
and after the page stalls past a segment's end two on one gain would overlap there, which throws and
would mute the sound for the session. Rendered offline in headless Chrome over 120 s, 3–6 kHz, the
wind in a full wood at strength 0.84 matched itself 1.5 s later at r = 0.50–0.57 as a loop and 0.00
shuffled, the rain on leaves 3 s later at 0.36 and 0.00, and the roof's patter at 0.55 and 0.01; the
leaves' share stayed within 0.4 dB (3.6–3.7 dB over the same wind with no woods as a loop, 3.7–4.1
shuffled), and "Render all" flags no row.

## Continuous voices

Held every frame they play:

| Kind | Made of | Plays when | Level |
|---|---|---|---|
| `engine` | `synth/engine.ts`: an oscillator at the firing frequency (a sawtooth, or a band-limited pulse for the Ape's two-stroke and the truck's diesel), a half-order sub, a waveshaper driven by the load, two exhaust formants, noise gated at the firing rate, and a turbo whine on the truck and the Giulia, all from how the engine is built ([Engines](vehicles.md#engines)). The revs, load, `damage` and `misfire` are the sim's: damage makes it duller, weaker, rough and knocking, and a misfire cuts it out with a backfire ([Engines](vehicles.md#engines)); each vehicle's `variant` (from its id) moves its pitch ±2 % and its formants ±4 % | a vehicle runs (AI traffic, or the player at the wheel) and is no wreck, once its starter, if any, has caught, and for 2.4 s after it is destroyed, coughing out; a train's two power packs always, one under each end car, at its `trainRevs` | at the redline under full load: Panda, 500 and Grande Punto 90 (2 m), Ape 92 (2 m), Duster and Tipo SW 92 (2.5 m: their turbodiesels 2 dB over the petrol fours), Ducato 93 (3 m: its 2.3 turbodiesel a dB over them), tractor 95 (2.5 m: its 3.2 turbodiesel under a thin bonnet and out of a short stack 2 dB over the Ducato, an estimate; Directive 2009/63/EC allows a tractor 89 dB(A) at 7.5 m, a limit, not a measurement), truck 98 (4 m), bus 96 (4 m: its 6.7 l six boxed in at the back of a long body 2 dB under the truck's 12.9 l, an estimate; Regulation (EU) 540/2014 allows a bus of its power 78 dB(A) at 7.5 m, a limit, not a measurement), Giulia 93 (2.5 m), an ATR 220's power pack 99 (3 m: the train measured starting 82 dB(A) at 7.5 m, a pack abreast); the player's own car's 68 from the seat, their train's pack 66 from its cab (`OWN_TRAIN_DB`) |
| `tyres` | `synth/tyres.ts`: rolling noise rising as (v / 70 km/h)^1.5, a sett rumble at v / 0.14 m on stone, a two-tone squeal (980 and 1460 Hz) on asphalt and stone while the tyres skid, a gravel crunch on loose ground that grows with the skid (the kit's grains, shuffled so they never repeat, in a band at 1.8 kHz), and in sand a soft, dark roll and a low hiss instead (the grains three times as dense in a band at 900 Hz, cut over 1.6 kHz); the truck's and the bus's 6 dB louder and darker. A film of water on asphalt and setts hisses: white noise at 2–10 kHz at 0.45 × a light tyre's roll × the ground's `wet`, so a Panda on a fully wet road plays 4.3 dB(A) over dry at 30 km/h, 3.4 at 50 and 2.6 at 100 (95 % of the gain over 2 kHz), as roads measure (Harmonoise D09 §5.5 and §6.10.6, Freitas et al. 2009), a damp road (0.2) 0.2 dB, and the truck, hissing no louder over its louder roll, 2.6, 1.7 and 1.1, as trucks measure less than cars; loose ground soaks the film up. Snow on the ground blends every surface toward its sound by its cover: a dull, dark roll (0.42 × asphalt's level, its lowpass 0.4 × as high), no setts and no squeal, and a soft crunch as the tread packs it and throws it up, growing as the speed cubed (the grains twice as dense in a band at 1.5 kHz, cut over 4 kHz, as a step in snow): a Panda on snow plays 4.1 dB(A) under dry asphalt at 50 km/h and 2.3 at 90, where cars measured 4.5 and 1.7 (Danilevičius et al. 2023). A dry, bare road plays as it did before the weather reached the tyres, sample for sample. The skid is the sim's: its `amount` past grip, faded in as the tyre slides from 0.5 to 2.5 m/s, so a standing burnout and a locked wheel in a straight line squeal, an ABS stop at the limit (0.25) faintly | its wheels are down and it moves faster than 1 m/s or skids (a skid holds 0.05 s). The surface is the skidding wheel's, else the road's OSM surface on a carriageway (or within 0.5 m of its edge), in a road tunnel its road's from wall to wall, else the land cover's; its wetness and snow cover are the ground's under the car's centre at its wheels' level, as the physics reads them for the grip (`underfoot`, [Wet ground, snow and grip](../weather/ground.md)), and the voice glides into a change of them, with no click | 98 (2 m) |
| `scrape` | `synth/scrape.ts`: the wall's surface played at the car's speed, ringing the car's panels and the wall's own modes, by `material` (below) | a car hits a wall at under 1.5 m/s while still moving faster than 2 m/s, or slides faster than that with its body down on the ground (`hullDown`: a corner of its box on the ground, on its roof, side or belly; the physics reports no hit for a slide); held 0.2 s past the last such frame, along the material of the wall or of the ground under the car (below). The wheels bottoming out do not grind; a landing hard enough to put the belly on the ground (the Giulia from about 0.6 m) does | 105 (2 m) |
| `horn` | `synth/horns.ts`: Panda 420 Hz, 500 500 Hz, Grande Punto 350 + 440 Hz, Duster 300 + 380 Hz, Tipo SW 450 + 560 Hz, Ducato 280 + 350 Hz, tractor 330 Hz (square), bus 250 + 315 Hz, Ape 610 Hz, truck air horn 150 + 185 Hz, Giulia 410 + 500 Hz | the player holds H at the wheel of anything but the Giulia, unless it is a wreck; a parked car's alarm and a horn jammed by a crash ([What a crash leaves sounding](vehicles.md#what-a-crash-leaves-sounding)) | 116 (2 m) |
| `siren` | `synth/horns.ts`: the Italian *bitonale*, 466 and 622 Hz for 0.75 s each (D.M. 20/03/1979) | toggled by H in the Giulia the player drives; it stops when they get out or the car is wrecked | 117 (2.5 m) |
| `beeper` | `synth/horns.ts`: a 1 kHz tone, 0.5 s on and 0.5 s off | a running truck reverses (faster than 0.3 m/s backwards) | 100 (2 m) |
| `fire` | `synth/fire.ts`: the roar, brown noise under 500 Hz flickering with the gust signal played 24× faster (0.75–12 Hz), and the crackle, noise bursts drawn at random and scheduled 0.3 s ahead: about 10 sharp pops a second at 2–6 kHz (2–6 ms), one deeper snap a second at 600–800 Hz (12–18 ms), mostly faint (each peak the square of a uniform draw), so it never repeats over the 5–10 s a wreck burns | a vehicle burns: destroyed (its `Damage` at 1) and not yet blown up, however still it lies, until the blast 5–10 s after it caught fire (or it is removed out of view) | 82 (2 m), TUNED: no recording measured; it sits 3–6 dB over an idling Panda at the same distance |
| `water` | `synth/water.ts`: bubbles ringing at their Minnaert frequency (van den Doel's model, `synth/bubbles.ts`), a pink-noise bed, and in rivers a boulder rumble and a slow surge. `body` is `river` (OSM rivers, and water 8 m wide or more), `stream` or `fountain`; `flow` comes from width and grade | the 4 loudest bodies within 400 m | from the water's level at the ears ([Water loudness](propagation.md#water-loudness)) |
| `wind` | `synth/nature.ts`: a brown-noise band breathing with gusts, a whistle on strong gusts, leaves in proportion to the crowns in leaf around ([Day, night and weather](day-night-weather.md); stilled by snow on the ground): the kit's grains at double speed in a 4 kHz band, shuffled (`shuffled` in `synth/graph.ts`) so the rustle never repeats. `gusts` 0…1 deepens the swells from half to 0.95 of its level and quickens them from half to twice the pace; the valley's usual is 0.5 (`VALLEY_GUSTS`) | always, one bed | 60 at the ears at strength 1, never under the floor (35 by day, 28 at night), up to 65 in a gale (`GALE_DB`) |
| `rain` | `synth/rain.ts`: a pink hiss, the drops near the ears coloured by what they land on, a runoff roar in heavy rain, bubbles on water ([Rain](weather-voices.md#rain)); `rate` mm/h, and the ground's `forest`, `built` and `water` shares | rain at the ears of 0.1 mm/h or more (`RAINING`) | `rainDb`: 64 at the ears in a 60 mm/h downpour (`BEDS.rain`), 43 at 1 mm/h, 50 at 4, 55 at 10, 62 at 40 |
| `roof` | `synth/rain.ts`: the drops ringing the roof panel's and the windscreen's modes, a dense patter, the roar of a sheet of water | rain at the ears while the listener sits in a car | `roofDb`: 66 at the ears at 60 mm/h (estimated), 45 at 1 mm/h, 52 at 4, 57 at 10, 64 at 40, heard through no cabin |
| `rails` | `synth/rail.ts`: the wheels' roar, pink noise in a band at v / 2.5 cm (the rails' roughness: 890 Hz at 80 km/h) with a brown rumble under 160 Hz, both (v / 130 km/h)^1.5, and a clack (a 1.9 kHz crack and a 130 Hz thump, rising as v / 130 km/h) as each of the 8 axles runs over a switch, the running track being long welded rail ([Trains and level crossings](vehicles.md#trains-and-level-crossings)) | a train moves: masked under about 0.5 m/s | a line source of 102.3 dB(A) per metre at 130 km/h along the cars in the open (`ROLLING`), 30 dB less per decade of speed (`railsQuiet`) |
| `brakes` | `synth/rail.ts`: white noise in three bands of Q 50 at 2.85, 4.1 and 5.6 kHz (squealing discs), juddering with the gust signal ×40 | a train braking over a tenth of its emergency rate, under 3 m/s, in full from 1 m/s to a stand (`brakesTargets`), at its wheels | 73.5 (3 m), chosen by ear 35 dB under an ICE3's |
| `curveSqueal` | `synth/rail.ts`: the outer wheel's flange grinding the rail: a storm of micro-slips, their heights drawn from a power law, in bursts of 0.08–0.6 s at levels of their own, ringing the wheel's radial modes (2.2–4.5 kHz) and the flanging peaks (7.25 and 9.4 kHz) over a hiss above 3 kHz (Thompson et al. 2018), and now and then the inner wheel catching into a short stick-slip squeal at one of its axial modes (2.3, 3.1 or 4.05 kHz). A 10 s loop rendered once from a fixed seed (`squealSteps`), the one the user chose by ear, played from a random place; it comes and goes, the gust signal at 2× through a gate open about 60 % of the time (`SQUEAL_GATE`) | a train's bogie on a curve tighter than 300 m (`curveAt`: a stretch under 300 m over points 60 m either side, longer than a train's bogies stand apart, read as one radius, its tightest), loudest from 260 m (100 wheelbases) in, rolling over 0.5 m/s on dry rail: none on wet or snowy rail (`curveSquealTargets`), from the bogie on it nearest the ears | 92.5 (1 m): 75 dB at 7.5 m, chosen by ear, 25 dB under the 100–110 measured round tight curves ([Known limits: trains](limits-trains.md)); at most 2 dB over gain 1 (`MOST_DB.curveSqueal`) |
| `plBell` | `synth/crossing.ts`: an Italian crossing's bell, measured: one stroke every 1.287 s of twelve partials (1.2–10.3 kHz, two beating doublets), a loop of its steady ring ([Trains and level crossings](vehicles.md#trains-and-level-crossings)) | a road's level crossing from its warning until its arms are down (`crossingAt`), one voice per box at its centre | 92 (0.3 m, raised to the box's posts' distance): at least 90 dB at 1 m (the Wegh eLCSP's data sheet), heard from at least 100 m by law |
| `trainHorn` | `synth/horns.ts`: EN 15153-2's high tone, 660 Hz, or its low one, 370 Hz, a sawtooth climbing out of a 5 % droop over a 0.12 s attack, voiced at 1.2 kHz | the player holds H (high) or N (low) in a train's cab; one tone at a time, the high one with both held | 130 (2 m): TSI's 115–123 dB 5 m ahead, its lower end at 1 m; through the cab 97.6 dB(A) at the ears |
| `crickets` | `synth/nature.ts`: six Italian tree crickets (*Oecanthus pellucens*) on a 2.6 kHz carrier, chirping at the rate Dolbear's law gives for `celsius`, the air at the ears (once a second at 22 °C; `chirpRate` never slower than the 10 °C rate, so a voice held in the cold still chirps) | open ground outweighs buildings around the ears (`open − built` > 0; a beach's sand and the sea count as no open ground, as a river's gravel and a lake do: `none` in `AMBIENCE`, `places.ts`), from dusk to dawn, July to early November (`cricketActivity`, [Crickets](day-night-weather.md#crickets)), in air of 10 °C or more (`echemeRate` > 0) and dry (under 0.1 mm/h) | 42 at the ears at density 1 |
| `cicadas` | `synth/cicadas.ts`: eight ash cicadas (*Cicada orni*), each singing its own song, a loop rendered once per context ([Cicadas](weather-voices.md#cicadas)); `density` sets how many sing and how loud | trees stand round the ears (the woods' and the olive groves' share, `trees` in `ambienceAt`) on a hot, sunny, still and dry summer day on low ground (`cicadaActivity`, [Cicadas](day-night-weather.md#cicadas)) | 48 at the ears in the full chorus (`BEDS.cicadas`, estimated) |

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

The road under a car sliding on its roof, a side or its belly is steel over asphalt's stones: a
hard, bright hit at each stone, 1 cm apart (a 1 kHz patter at 10 m/s, 150–7000 Hz heard directly),
seams and trim catching every 0.7 m or so, a low bump every 2.5 m, and a level that swings 6 dB as
the body hops.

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

The road is set against recordings of its own, analysed and not shipped. Centroids are
magnitude-weighted over 100 Hz–10 kHz, kurtosis is of the samples (3 for Gaussian noise), and 4 and
8 kHz are octave levels re the loudest octave (measured 2026-12-31, the game's in Edge, two seeds):

| Sound | Centroid | 4 kHz | 8 kHz | Kurtosis |
|---|---|---|---|---|
| a car skidding on its belly on cement (Freesound 675481, CC0, seconds 3–8) | 3.9 kHz | 0 dB | −1 dB | 4.2 |
| an oil drum dragged on concrete (Freesound 452647, CC0, seconds 1–3.5) | 2.5 kHz | −10 dB | −11 dB | 6.2 |
| the road at 12 m/s | 3.2 kHz | −2 dB | −7 dB | 6.2–6.5 |
| the road at 6 m/s | 2.8 kHz | −6 dB | −10 dB | 5.1–5.8 |
| a rendered wall at 12 m/s | 1.9–2.0 kHz | −7 dB | −23 dB | 3.6–3.7 |

No recording of a car's body on asphalt itself was found under a licence that allows its use: the
patter's spacing is asphalt's macrotexture (0.5–50 mm wavelengths, ISO 13473; one aggregate about
10 mm in Huang and Mei 2011), and a tool's tip on a street (Freesound 555373, CC BY, 4.5 kHz)
is as bright.
