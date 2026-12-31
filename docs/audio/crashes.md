# Sounds: crashes, melee, explosions

## Crashes

A crash is rendered in pure TypeScript (`synth/crash/render.ts`) into a buffer the `crash` shot
plays (`synth/crash/index.ts`), once per params object: the director's echoes pass the same object,
so they replay the same render. Its structure comes from the crash research (physics of crash
pulses, crumpling, panel damping and glass; synthesis methods; a critique that measured 16 real
crash recordings and set the acceptance targets), and every number below is tuned against those
measurements, not by ear.

What a crash is made of, in time:

### The contact

**The contact** builds over 11–20 ms (earth ×2.8, a greenhouse or rail ×1.1, a tree ×1.2, a
side hit ×0.9) and is the loudest moment of its first 50 ms. Its brightness follows how long the
two surfaces stay in contact, springs in series (−6 dB at 0.83/τ): a PP bumper cover over foam
(3–8 ms) is dull, bare steel (0.3–1 ms), a door skin (0.6–1.5 ms) and steel on stone bright.

### The crunch

**The crunch** of each body (`render.ts`): dense Gaussian band noise, overlapping buckle grains
(1500–3000 a second, 2–5 ms each), whose power follows the crush rate cos(πt/T) inside the crush
pulse T = 0.1 s·√(μ/k) (±10 %; k the two stiffnesses in series), is held by the rebound and the
continued deformation for the **main block** (60–75 ms for a bump, 150–400 ms for a crash, longer
with speed and on a side hit), then falls into the tail; its drive tops out the same whether it
crumples or only rubs, so the level law alone sets how loud it is. Its spectrum is flat within
~5 dB over 125 Hz–2 kHz with a random tilt per render (±1.3 dB per octave) and falls away above
and below it (the medians over the exterior matrix at 30–150 ms, re the loudest octave: 63 Hz
−9…−17 dB, 4 kHz −6.5…−13, 8 kHz −15…−22, 16 kHz −25…−35, the brightest a side hit and a wreck,
the dullest earth and the truck): no boom outside. It rings on in the body's dense modal field,
each octave decaying with T60 = 2.2 / (f·η), η 0.015–0.045 (at most 0.8 s). A bump (no crumple
under ~3 m/s) is the cover rubbing instead: darker, peaking near 250 Hz; so is a landing on the
wheels at any speed, as the floor does not crumple.

### 1–3 sub-hits

**1–3 sub-hits** at +80…600 ms (more on a side hit and with speed): a second contact, rising in
4–10 ms, 40–120 ms long, driven at 15–40 % of the block's top. They come back 13 dB and more under
the hit in most renders (a Panda into a house at 10 and 14 m/s: medians 15 and 19 dB under, in
10 ms RMS, within 6 dB in 2 and 1 of twenty): a real second contact the physics reports as its
own Impact, which plays its own crash, and twice as strong they sounded like an echo of the hit.
Past the level cap (a barrier-equivalent of about 30 m/s) a wreck goes on
growing in time: from 25 to 60 m/s equivalent the block lengthens by up to 80 ms, the third
sub-hit grows likelier, the sub-hits spread to 1.2 s and the tail by up to a second.

### 3–30 major buckles

**3–30 major buckles** (power-law energies, α 1.3–1.6, over 20 dB), mostly inside the pulse, the
rest through the block and the sub-hits: each a bright burst and 4–8 freshly drawn panel modes
(fewer each past a dozen buckles, where they merge into the dense field anyway).

### 1–3 long partials

**1–3 long partials**, stiff parts ringing through the crunch: 0.6–4.3 kHz, T60 0.3–0.9 s
(η 0.001–0.01), about 9–18 dB clear of it in a narrow band.

### What breaks

**What breaks** (`parts.ts`), by threshold, read at each body's barrier-equivalent speed (the
speed into a wall that crushes it as much) and chosen by the zone hit. Front and rear: the PP
cover's thock (modes at 150–700 Hz ringing 20–100 ms), cracks and clip pops from 3 m/s, the lamps
from 4–6 m/s. Front only: the airbag from 5–7.2 m/s (a muffled whump) and the laminated windscreen from 10–15 m/s (a crack chain, no shower). A side: the
door skin (a brighter crunch), the mirror snapping, the tempered side glass from 5–10 m/s; front
and rear take it from 15–20 m/s. **Tempered glass**: a pop, a near-silent gap, then cubes landing
in 10–60 clumps over a granular bed from 150–250 ms to ~1.4 s, centred on the 8 kHz octave, a
second cascade 1.5–2 s later in 40 % of panes; about 9 dB under the crunch it rides on (the
pop 5 dB), so a hard frontal or a side hit stays under 3.5 kHz of centroid through 600 ms like
the recordings. Under (a hard landing from 5 m/s; softer ones are clunks): nothing breaks, as no
bumper, lamp, pane or airbag faces the ground, and the floor meets it through the tyres and bump
stops, as dull a contact as a PP cover's (3–8 ms), without crumpling.

A part breaks once a car. Each threshold above is a range every car has its own value in, the same
in all its crashes (`PARTS` and `own` in `parts.ts`, hashed from the vehicle's id, which is never
used again), and the part goes only if no earlier hit on that zone (the car's `worn`) passed it: the
mirror, a zone's tempered glass, its lamps, the windscreen, the airbag and a zone's hubcap, which is
loose on 40 % of them and comes off from 9 m/s. The Giulia has one light bar, which breaks from
6 m/s on any zone but under it, and a hit on one side counts for the others. The director remembers
the 256 vehicles that crashed last, until the page is loaded again.

### The aftermath

The car settling (a low-mid bed 8–13 dB under the block, the recordings' tails are loudest at
125–500 Hz), debris landing from 0.25 s (none at 2 m/s, dozens at 10–15, ~220 in a wreck, up to ~440
at 60 m/s; a third of it metal clinks ringing 20–100 ms), loose parts rattling, creaks at an Omori
rate (t + 0.2 s)^−0.9 (more past the cap), coolant hiss after a hard frontal hit. The tail lasts
0.5–2.5 s, growing with speed, to 3.5 s past the cap; a render is at most 4 s (a 35 m/s Giulia wreck
reaches it), trimmed 60 dB under its peak and faded.

### Each vehicle's body

Each vehicle (`bodies.ts`; masses are the sim's, which the laws count in Panda masses: the Ape
0.38, the 500 0.93, the Grande Punto 1.07, the Duster 1.26, the Tipo SW 1.44, the Ducato 1.97, the
tractor 2.86, the laden truck 25.6, the Giulia 1.56; the rest the research's estimates):

| Model | Stiffness | Crunch | Field η | Partials | Front and rear | Its own |
|---|---|---|---|---|---|---|
| Panda | 1 | the reference | 0.025–0.045 | 1–2, 0.7–3.5 kHz | PP cover | a hubcap wobbling down after 9 m/s (40 %) |
| 500 | 0.95 | the Panda's platform, shorter: a little brighter | 0.025–0.045 | 1–2, 0.75–3.8 kHz | PP cover | the Panda's hubcap |
| Grande Punto | 1.05 | a little lower than the Panda | 0.025–0.045 | 1–2, 0.65–3.3 kHz | PP cover | the Panda's hubcap |
| Duster | 1.2 | deeper, its cladding rattling (1.3× a car's) | 0.025–0.045 | 1–2, 0.6–3 kHz | PP cover | none (alloys) |
| Tipo SW | 1.15 | a long estate: a little lower | 0.025–0.045 | 1–2, 0.65–3.3 kHz | PP cover | none (alloys) |
| Ducato | 1.4 | big flat thin panels on a heavy chassis: deep and drumming (panels 0.28–2.4 kHz, η 0.01), the empty cargo box rattling (1.8× a car's) | 0.025–0.045 | 1–2, 0.6–2.8 kHz | PP cover | the Panda's hubcap (steel wheels) |
| Tractor | 2.5 | cast-iron engine and axles for a frame under a thin bonnet and wings, a glass cab: stiff and deep, the iron ringing (panels 0.3–2.6 kHz, η 0.008), loose gear rattling (1.6× a car's) | 0.02–0.04 | 2–3, 0.6–2.4 kHz | the steel front weight's clang (0.45 of the crunch, the truck's 0.6), no airbag | none (bare rims) |
| Ape | 0.5 | thin and tinny, little boom | 0.015–0.03 | 2–3, longer | bare steel, no airbag | big rattles (2.5× a car's) |
| Truck | 3 | deeper (the frame sweetener from 10 m/s) | 0.02–0.04 | 1–2, 0.6–2.5 kHz | a heavy steel bumper's clang (4 modes at 150–900 Hz, η 0.004, driven by the closing speed; 12 dB clear of the crunch in about half of Panda–truck hits at 12 m/s, its 250–500 Hz lifting the spectrum to within 8 dB) | the marble shifting by its velocity change (2–6 thunks from 0.5–3 m/s: its own hits shift it, while a Panda hitting it at 12 m/s barely moves it, 0.5 m/s), a chain rattling from 2.5 m/s |
| Giulia | 1.3 | aluminium skins: brighter | 0.025–0.045 | 1–2, 0.9–4.3 kHz | PP cover | the light bar cracking, its electronics rattling (not on a landing) |

### Car against car

Car into car: both bodies crunch from one pulse, sharing it by compliance (each takes
k_other / (k + k_other): a Panda takes 75 % against the truck, an Ape 67 % against a Panda), each
with its own spectrum, partials and parts; the contact sounds the same from either car. Both
steel shells clank where they met (`shells` in `render.ts`): 6 modes each from 0.7 kHz to the top
of the model's panel range, η 0.008–0.015, driven up over the crush pulse, so a Panda–Panda hit at
10 m/s measures a band flatness of 0.45 in its first 30 ms against a house wall's 0.55 (medians):
metal on metal rings where a wall's dead mass rings nothing.

### What was hit

What was hit (`targets.ts`) takes part of the crush (the car's share is k / (k + k_car)) and adds
its own sound:

| Material | Stiffness | What it adds |
|---|---|---|
| `masonry` | rigid | plaster grit, chips landing above ~8 m/s, the building's dull mass (40–80 Hz, η 0.1); no ring |
| `stone` | 6 | more grit; above ~8 m/s stones knocked out, thudding and clacking as they land; a short rumble |
| `rock` | rigid, the hardest contact | harsh grit, pebbles trickling down for seconds |
| `sheet` | 3 | a big, wobbly thin-sheet ring (14 modes at 100–2500 Hz, η 0.002–0.004, each beating against a near-twin, driven up while the sheet deflects: band flatness 0.38 through 150–600 ms against masonry's 0.55), the sheet clattering |
| `glass` | 1 | annealed greenhouse panes: a crack as the pane breaks (fading in from 1.5 to 4 m/s), ringing shards falling over 0.1–2 s from about 2 m/s, a granular bed |
| `rail` | 2 | the only long tonal ring: W-beam modes near 180, 430, 770 Hz and 2–2.7 kHz with split partners, T60 1.4–2.4 s, driven while it deflects; a post's thud, bolts rattling |
| `earth` | 0.43 (the car crushes 30 %) | the softest, slowest contact, a dull crunch, a 60–110 Hz thud, dirt sprayed up, clods |
| `tree` | 1.5 (the car crushes 60 %) | a wood knock (Farnell's wood bank), a creak above ~8 m/s, leaves rustling faintly for 2–4 s (at 2–2.5 s about 23 dB under the crash's first 300 ms in 2.5–8 kHz, 9–13 dB over a house wall's tail there), twigs and burrs ticking dully on the bonnet (300–2000 Hz, η 0.01) |
| `hedge` | 0.2 | gives the most of all: a slow, dull contact, a rush of leaves over the first half second and twigs snapping in it, no knock of wood |
| `road` | rigid | the asphalt or paving a car lands or rolls on: the body's slap and a 50–90 Hz thump under its weight, grating along the coarse surface for 0.2–0.5 s, grit flicked; landing on its wheels, the bump stops' 70–110 Hz thump and the suspension's steel clanking (about 330 and 760 Hz, as a clunk's). Medians: a 6 m/s landing has 56 % of its energy under 200 Hz and falls 10 dB in 80 ms (a house wall as hard: 30 % and 220 ms); an 8 m/s roll lifts 63 Hz to 0.4 dB under the loudest octave (a side into a house wall: 12 dB under) |

### Where the pieces land

Pieces land on the `surface` under the car: asphalt as is, stone setts brighter and bouncier,
gravel, dirt, leaves and grass muffled and quieter (grass about 16 dB under asphalt), sand the
softest (a tempered pane's shower 28.4 dB under asphalt's and a single piece 22.2 dB, against
grass's 27.4 and 21.6 in `crash.test.ts`'s renders). A crash is
always rendered as heard from outside, the listener's own too: through a cabin's balance (most of
the energy under 200 Hz, 2–16 kHz 18–20 dB down) a wall, a car and the road sounded alike, and
the cabin's air mode boomed again at every sub-hit.

### One level law

**One level law, applied once.** The render's gain is the dissipated energy ½·μ·v²·(1 − e²)
(e from Cipriani's fit, 0.46 at 1 m/s to 0.1 from 7 m/s; μ the Impact's tonnes in Panda masses),
each body's share of it (all of it against a wall but the wall's own share; two cars split it by
compliance) counted at 1/√ of the body's mass in Panda masses, relative to the reference crash: a
Panda nose-first into masonry at 15 m/s, which peaks near the nominal 0.5. That is −18 dB at
2 m/s, −10 at 5, −3.5 at 10, +2.5 at 20; +6.5 dB per doubling of speed; a Panda–Panda 3 dB under
a Panda into a wall at the same closing speed (μ = 0.5); an earth bank 5.2 dB and a tree 2.2 dB
under masonry. The √ is there because a heavier vehicle's extra mass is mostly frame, running
gear and load, which do not crumple and ring like a light car's thin skins: the laden truck plays
7 dB over a Panda at the same speed, not 14, so its 2 m/s nudge into a house plays at −11.2 dB
(a Panda's 4 m/s bump is −11.8) with nothing broken, and it reaches the cap from about 13.4 m/s.
It also gives back the masses the crashes were tuned with (Ape 0.62, Giulia 1.25, truck 5.1, where
the hand-set table had 0.6, 1.3 and 4). Above +6 dB (a Panda at ~30 m/s) the level stops:
the front is used up, and the main block's length, the sub-hits, the debris and the tail carry
the severity. `crashQuiet` is that level, negated, for masking, less what a ringing wall or two
clanking shells add to it (`adds`, measured: the guard rail and a sheet wall play 2 dB over the law
once their ring is driven fully, from 8 m/s, and the road's thump 3.5 (a roll) to 6 dB (a landing),
counted as 4.5; `SHELL_ADDS`, 1 dB of the 0.5–2.6 dB a car–car clank adds). Event counts, durations and thresholds never touch the level. The
peaks follow it within about 1 dB from a 2 m/s bump to a 20 m/s hit on every material (a
Panda–truck hit, its bumper clang, 1.8 dB over). A render never peaks over 0.95.

### Cost of a render

**Cost.** A render is mostly multiply-adds: every noise layer only adds power to ten octave
bands' envelopes (at 6 kHz control rate), played at the end over ten precomputed loops of band
noise (2.7 s each, read forth and back so they repeat only after 5.5 s, longer than any render;
made once per sample rate in `prepare`: 24–33 ms in Node, 5.2 MB); each mode is one recurrence
step a sample until it falls 60 dB (or to −80 dBFS). A crash renders at the device's rate up to
48 kHz (above it Web Audio resamples: at 96 kHz every mode would cost twice as much). In Node on
this machine (busy, a load of 6), over 20 seeds: a Panda into a house at 14 m/s renders in 4.7 ms
(median; 6.7 worst), the heaviest reachable crashes (the Giulia into a rail or a house at 40 m/s,
a Panda into a tree at 40, a Giulia–truck head-on at 62, two trucks at 40) in 8–15 ms (18 worst);
in headless Chrome 3.5 ms and 7–13.5 ms (14.5 worst). In the game (headless Chrome, `?seed=3`,
90 s at Monzone station and the player's Panda driven into houses, a stone wall and a tree, 115
crash plays) a play took 2 ms (median; 4.6 for nine in ten, 8.8 at most) and no long task fell
within a second of one. Every crash renders on the main thread, not in the
[sound worker](host.md#the-sound-worker): from there it started too long after the hit on a slow device.

## The hour's bells

The bells are the tallest church or tower of each district (the district disc its box's centre
lies in; the first of the tallest), 261 in all (27 on lucido alone, 84 before Fosdinovo's part, 109
before Aulla's, 241 before Comano's), found by the build over the whole map's buildings (`bellsOf`
in `src/tools/bells.ts`) and kept in the map (`MAP.derived.bells`). Each disc rings its own, though
hamlets share names: kept one per name, Argigliano, Magliano and Canneto had fallen silent before
Comano's part, whose Castello and Montale then silenced Bagnone's hamlet Castello, which had rung,
and its own Montale (issue #23); per disc all five ring. Comano's hamlet Castello rings none: its
two towers stand in the castle's wall ring, which names the Castello di Comano, as does Croce's
tallest, the ring's 11.7 m tower, so Croce rings its own 2.7 m one. A tower of 10 m or less rings an 800 Hz prime; taller towers
ring lower, down to 400 Hz at 30 m. Each starts the hour up to 6 s late (`TOWER_LAG` in
`src/audio/director/world.ts`) by a seed hashed from its building's id (`Bell.seed` in
`src/audio/places.ts`), not from its place in the list. The build lists the towers in the whole
map's building order, so a part reorders them: Fivizzano's 57 moved each of lucido's 27 to another
place, and a lag keyed on the place would have changed all 27, by up to 4.9 s. Keyed on the
building, they changed once against main, by 0.04–4.69 s, and no later part moves them: Fosdinovo's
25 moved 83 of the 84 to another place in the list, and each kept its seed. The seed hashes both of
the id's 32-bit words: a survey's ids differ from section to section above 2^32 alone
(`src/tools/survey-ids.ts`), and hashed on the low word Bagnone's tower and Torsana's, on two CTR
sheets, shared a seed and struck the hour together (Comano's part, issue #23). Hashing the whole id
moved every tower's lag once, by 0.01–5.61 s.

## Melee

`MeleeSound` marks the contact frame of each committed punch. The audio schedule passes on
its position and whether it was a swing, a hit or a block. The people director plays short
synthesised cloth sweeps, dull body impacts and sharper guarded contacts, with heavier
punches pitched lower (`synth/melee.ts`: three 0.14 s buffers, rendered once per context). They
are positional one-shots at 74 dB(A) at 1 m for a heavy hit, a block 4 dB and a swing 11 dB under
it, a light punch 3 dB under a heavy one, and their direct sound plays at most 4 dB over gain 1
(`LEVELS.melee`, `MOST_DB.melee`: [Sound catalogue: one-shots](catalogue-one-shots.md)); `people.ts` places
each at the punch's point through the acoustic chain, with no echoes. They are separate from
vehicle impacts. The director's voice tests check that swing, block and impact play in increasing
loudness. The words of a fight are in [Conversations and
cries](weather-voices.md#conversations-and-cries).

## Explosions

A burning wreck's blast is rendered in pure TypeScript (`synth/explosion.ts`) with the crash's
band-noise engine and struck modes (`synth/crash/dsp.ts`), once per params object, so its echoes
replay the same render. What it is made of, in time:

- **The crack**, the blast wave: a Friedlander pulse (1 − t/T)·e^(−t/T), its positive phase T
  3–6 ms long (a jump, then a shallower suction, no net push), and a few ms of noise brightest at
  2–8 kHz.
- **The boom and the thump**, the fuel going up: broadband noise loudest at 125 Hz (14 dB down by
  2 kHz), up in 3–6 ms, its power falling with a time constant of 80–140 ms; a sine falling from
  60–75 to 28–34 Hz (the glide's time constant 60–120 ms), up in 3–6 ms and decaying with a time
  constant of 120–200 ms, through tanh(1.8·x), so its 3rd and 5th harmonics (90–375 Hz) carry the
  boom on a speaker with no 30–70 Hz; and a burst of brown noise lowpassed over 125 Hz.
- **The roar**, the fireball: band noise swelling as x^0.6·e^(0.6·(1 − x)) to its peak at
  0.18–0.28 s, billowing (Gaussian noise lowpassed at 8 Hz swings its level by 0.2 nepers, one
  sigma), its centre whooshing from 110–150 Hz up to 450–700 Hz at 0.12–0.2 s and back down, 1.1
  octaves wide. Over 0.3–1 s it plays a median 6.4 dB under the first 0.15 s, and 19.3 dB under
  by 1.2–1.6 s.
- **The debris**: 24–40 pieces landing from 0.3 to 2.5 s, most early, the later ones smaller, over
  20 dB (a power law): 60 % metal clinking at 1–5 kHz (two modes ringing 30–120 ms), the rest dull
  thuds at 125–250 Hz on an 80–200 Hz mode. They land on `surface` as a crash's debris does
  (`land` in `synth/crash/textures.ts`), bouncing on the road and the setts, muffled on grass:
  over 2 kHz, from 1.3 to 2.5 s, the loudest clinks stand a median 17.4 dB over the roar's tail
  on asphalt, 18.4 dB louder than on grass.

The whole blast is then driven into a soft clip, tanh(2·x / its peak), which presses its loudest
few dB together inside the buffer (with no release, nothing pumps), scaled to peak at the nominal
0.5, trimmed 60 dB under its peak and faded: 2.6–3.6 s long. Against the reference crash at the
same peak (the medians of twenty seeds): 7.1 dB louder over its first 300 ms (RMS −12.6 against
−19.7 dBFS), a crest of 6.6 dB against 13.2, 54 % of its energy under 200 Hz against 35 %, a
centroid of 1.5 kHz over 30–600 ms against 2.4. Its octaves over 30–150 ms, re the loudest
(63 Hz): 31.5 Hz −2.2, 125 Hz −3.9, 250 Hz −2.9, 500 Hz −4.2, 1 kHz −5.3, 2 kHz −9.9, 4 kHz
−16.7, 8 kHz −26.2 dB, where a crash is loudest at 250 Hz, 63 Hz −8.8 and 4 kHz −8.5. Its loudest
50 ms starts within 0.17 s in each of 120 renders. A render takes 10 ms in Node (the median of
twenty, 15.7 the worst, at a load of 9) and 7.9 ms in headless Chrome at 48 kHz (9.8 the worst);
in the game the blast's play took 12 ms.
