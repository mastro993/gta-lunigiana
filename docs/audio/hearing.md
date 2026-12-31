# What the listener hears

## At the ears

### Inside a vehicle

From the driver's seat, outside sounds pass the body's insertion loss: 15 dB and a 1.4 kHz lowpass
in the closed cabins (every car and the truck), 6 dB and 3.5 kHz in the Ape's cab, open at the back,
24 dB and 1.2 kHz in a train's cab (`CABIN.atr220`, TUNED: a sealed cab, quieter than a car's, so
its own 130 dB horn 2.6 m away on the roof reaches the driver at 97.6 dB(A), near TSI Noise's
95 dB(A) limit in the cab while the horn sounds).
Sounds of the player's own car are heard from inside it:

- the engine has its own fixed level (68 dB(A), centred, no Doppler), and its voice switches to
  the cabin tone behind the firewall (a 2.5 kHz lowpass and +4 dB at 120 Hz);
- the horn (in the grille), the siren (on the roof) and the fire of a car destroyed around them
  pass the whole cabin, like any outside sound;
- its crashes, scrapes, doors, starter and the thud of a person it hits pass none, but their
  street reverb and their echoes come back from outside and pass the whole cabin (its blast is
  always heard on foot: the sim throws the driver out of the door in the step it blows up);
- the rain drums on its roof and windscreen (`roof`), heard from the seat through no cabin, while
  the rain bed outside passes the whole cabin; neither deep in a road tunnel, and the roof is
  still under a wide deck ([Tunnels and decks](#tunnels-and-decks));
- the tyres, the truck's beeper, the beds and thunder pass the whole cabin.

In a train's cab, the player's own train is heard as a car's own engine is from its seat, at its own
levels at the ears (`OWN_TRAIN_DB` in `levels.ts`, TUNED): its power pack under the cab's car 66
dB(A) at its rated revs under full power, its wheels 72 at 130 km/h, its brakes 64, each through the
mix's compression with no loss within half the cab's car of the ears, falling off with distance down
the train past that (the far pack 43 m back 13 dB under), panned from where it is, Doppler-free, with
nothing in the way and no ground effect, and dulled by the cab's 1.2 kHz lowpass (the engine voices
play outside's tone, `inside` false). Heard instead through the cab's 24 dB as the 97 dB sources
they are outside, compressed by the mix as such, the cab played 24–25 dB under a car's seat: in the
game, idling −53.9 dBFS and under power −37.4 to −37.8, its idling engines 13.8 dB under the wind
bed. Now, seed 1, the output's level over 3 s: the cab idling at Monzone −31.3 dBFS and under full
power at 9.8 and 15.5 m/s −14.9 and −14.6, against the Carabinieri car's −28.6 idling and −13.5
with W held and −42.4 on foot at the start; the idling pack plays 9 dB over the wind bed. The horn
plays from the roof 2.6 m ahead through the cab (8.5 dB over gain 1; −12.1 dBFS held). A car the
player's train strikes crashes as the player's own car's crash (open, at its cap) and grinds along
it as their own scrape. Getting in and out of a train plays no door and no starter (its engines
idle already).

### Masking and proximity

Every sound is heard against a floor: the energy sum of the wind bed, the rain and the loudest water
heard in the last frame, each as it plays at the ears (occlusion included, so a river behind houses
masks only as loud as it sounds; inside a car, the wind and the rain bed through the cabin, and the
roof's drumming). The wind bed is never stiller than the rural background: 35 dB(A) by day
(`AMBIENT_DB`), falling to 28 at night (`NIGHT_DB`) as the sun sinks from 0° to 10° under the
horizon (`floorDb` in `director/sky.ts`). What masks is what plays: the background is the wind bed,
not a silent number, so from a closed car in a calm street the floor is 20 dB(A), and a downpour
drowns a car at full load 230 m across a meadow that the dry day lets through. A sound at most 5 dB
under the floor plays at full gain. Below that it fades linearly in dB, and 15 dB under the floor it
is culled: a one-shot is dropped, a voice is no longer held and fades out. The margin is there
because a narrow-band sound stays detectable 5–10 dB under a broadband dB(A) floor.

#### The wind in the floor

The wind's strength comes from the place and the weather. In the usual wind (3 m/s at 10 m on low
ground, up to 98 m a.s.l., `USUAL_WIND`: a cloudy day's, a little over the weather's own mean, 2.5
m/s in October and 2.3–2.7 by month over 30 simulated years) it rises with the ears' height above
the sea, from 0.15 at 18 m to 0.85 at 868 m (`ALTITUDE`, a smoothstep), up to 0.15 more on open
ground, and 0.3 less in a street; the weather's low-ground wind scales that by wind / 3 m/s
(`windFactor`). It was tuned by ear on lucido alone over the 150–1,000 m it spanned there, from 80 m
under its floor of 230.3 m (about its lowest ground, 147 m) to 770 m over it, and counted from the
map's floor (`place().floor`, its 5th-percentile height) until Sarzana's part, so each part that
lowered the floor blew lucido harder. With Fivizzano's lower valleys (down to 105 m) the floor was
213.6 m, so the law spanned 134–984 m and lucido blew as 16.7 m higher did, up to 0.02 stronger: the
meadow on Monte dei Bianchi (316 m) 0.355 → 0.369 (0.6 dB), the woods above Isolano (364 m) 0.261 →
0.277 (1.0 dB), the ridge above Aiola (899 m) 0.926 → 0.934, Monzone's streets at the stillest as
before; a car at full load across that meadow was heard all the way to 284 m rather than 288. With
Fosdinovo's Magra plain (down to 18.1 m) it was 162.3 m, so the law spanned 82–932 m and lucido blew
as 68.0 m higher did, up to 0.05 stronger than with Fivizzano: the meadow 0.369 → 0.415 (2.1 dB),
the woods above Isolano 0.277 → 0.330 (3.1 dB), the ridge above Aiola 0.934 → 0.951, the spawn's
street at the stillest as before, though the lane at Pian del Molino (−917, 1707) blew at 0.267 over
the stillest 0.237; the car across the meadow was heard all the way to 265 m rather than the 285 of
the map before it (2026-11-07, the director's rig in its calm). With Aulla's Magra and lower Aulella
valleys, which hold two thirds of the nodes under it, it was 98.4 m, so the law spanned 18–868 m and
lucido blew as 131.9 m higher did: the meadow 0.415 → 0.483 (2.6 dB), the woods above Isolano 0.330
→ 0.403, the ridge above Aiola 0.951 → 0.954, the lane at Pian del Molino 0.267 → 0.322; the car
across the meadow was heard all the way to 240 m rather than 265 (2026-11-17). Sarzana's lower Val
di Magra, whose part holds 96.2 % of the nodes now under it (821,462 of them on its plain at 2–10
m), took it to 18.5 m, which spanned the law −61.5–788.5 m and blew lucido as 211.8 m higher did:
the meadow 0.483 → 0.577 (3.1 dB), the woods above Isolano 0.403 → 0.501, the lane at Pian del
Molino 0.322 → 0.406, and the spawn's street in Monzone, at night in the usual wind, over the
night's stillest (33.9 dB(A) against 28); across the meadow a car at full load was heard only to 208
m and a woman's talk 10 m off was masked (build b5513ccf5f74b243). The user chose then (issue #20)
to count the law from the sea, where the 98.4 m floor had put it, so the earlier parts blow as
before Sarzana's part and no later part moves the wind: the meadow 0.483 (0.4834 against 0.4830,
0.02 dB; 5.4 dB over the tuning on lucido's own floor; the game in headless Chrome, `?seed=3`, holds
its wind voice there at 0.4834 in the cloudy regime's 3 m/s), the woods above Isolano 0.404, the
lane at Pian del Molino 0.322, the ridge above Aiola 0.954 (past the law's top), and the spawn's
street at the day's stillest and, at night in the usual wind, the night's (28 dB(A)). Across the
meadow a car at full load is heard all the way to 239 m (240 on the 98.4 m floor), a 2 m/s bump
plays at a 20 m/s crash's gain all the way to 141 m, a car in fresh snow is masked from 107 m, and
at 8 m/s the wind culls a car across it from 35 m off, on foot as in a car (2026-11-21). A flat
coastal map's low ground is as calm as lucido's valley floor, and an Alpine map blows hard
everywhere, as high ground does. Averaged over the 64 m nodes of their play area, the height's share
of the strength goes on Cesena (floor 26.5 m) from 0.177 to 0.153, at most 0.053 less, its spawn's
street from 0.243 to the day's stillest 0.237 (35.4 → 35.0 dB(A)); on the L (floor 173.1 m) from
0.257 to 0.328, its spawn's street at the day's stillest as before (35.0 dB(A)); on the coast (floor
−15 m, its sea floor) from 0.201 to 0.164, at most 0.138 less, its spawn's street from 0.255 to the
day's stillest 0.237 (36.2 → 35.0 dB(A)). It is never under the floor's stillest, 0.24 by day and
0.16 at night (the 35 and 28 dB(A) backgrounds themselves: leaves and the far valley, heard even in
a sheltered street), and at most 1.33, a gale's bed at `GALE_DB` (65 dB(A)). Its level is 60 +
40·log10(strength) dB(A): in the usual wind 35 in Monzone's streets, about 40–43 on open ground on
the valley floor, 57–60 on the ridges. The voice plays at most its full strength 1, and past it the
bed's gain carries the gale, so the usual wind keeps the voice it was tuned with.

#### How far each sound carries

Over flat, open ground with nothing in the way, at the day's 35 dB(A) floor (at night's 28 every
radius is about 2.2 times longer: 7 dB more of spreading):

| Source (dB(A) at 1 m) | Full level up to | Silent beyond |
|---|---|---|
| talk, a woman or a child (55) | 18 m | 39 m |
| walking step (58) | 22 m | 52 m |
| talk, a man (58) | 22 m | 52 m |
| running step (62) | 30 m | 80 m |
| meow (63) | 33 m | 87 m |
| hiss (65) | 39 m | 108 m |
| grunt (70) | 64 m | 187 m |
| groan (72) | 80 m | 240 m |
| a cat's yowl (75) | 108 m | 329 m |
| yell, a woman or a child (82) | 234 m | 730 m |
| yell, a man (89) | 518 m | 1.6 km |
| Panda engine at the redline under full load (90) | 580 m | 1.8 km |
| yelp (90) | 581 m | 1.8 km |
| moo, a level crossing's bell (92) | 730 m | 2.3 km |
| an ATR 220's power pack at full power (97) | 1.3 km | 4.1 km |
| scream (100) | 1.8 km | 5.8 km |
| squeal (105) | 3.2 km | 10 km |
| crash, horn, bell, explosion (115–124), a train's horn (130) | over 10 km | |

At a ridge's 57 dB(A) floor every radius is about ten times shorter. In the valley the obstacles
shorten them more (a house or a spur in the way takes up to 15 dB, the woods up to 12), and so do
the sim's ranges: traffic despawns beyond 320 m, pedestrians and animals beyond 140 m (cows
180 m). Far sounds are faint in the mix long before they are culled.

### Voice caps

At most this many continuous voices of each kind play, the loudest at the ears first:

| `engine` | `tyres` | `scrape` | `horn` | `siren` | `beeper` | `fire` | `water` | `wind` | `crickets` | `rain` | `roof` | `rails` | `brakes` | `plBell` | `trainHorn` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 8 | 4 | 2 | 3 | 2 | 2 | 2 | 4 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | 1 |

An engine ranks, and is masked, at its gain law's level for its revs, load and damage
(`engineQuiet`): an idling one 11 dB under one at the redline under full load (2 dB more at full
damage), so a car revving 100 m away keeps its voice over idling ones 40–54 m away. A train's two
power packs share the engines' 8; its wheels rank at 30 dB under per decade of speed under 130
km/h (`railsQuiet`), its brakes by their squeal (`brakesQuiet`). A voice held in
the last frame ranks 3 dB louder (`KEEP_DB`), so two near-equal engines do not swap every frame
(each swap would build a new voice). At the hour, only the 4 loudest bell towers in earshot ring
(`TOWERS`).

With nothing in the way nearly all of the map's 380 towers would be in earshot on a calm day, so
`loudestTowers` (`director/world.ts`) finds the four without walking the way to each. What stands
in the way only takes away, so a tower's level in the clear is the most it can be heard at: the
towers are tried from the highest such level down until the next is under the fourth found, and one
that a single edge puts under that (`deltaTaking`) is left at that edge. The four, and every stroke,
are those of measuring all of them. The director's part of the frame that rings the hour, one frame
every 60 s of play, in ms, measuring all of them and as it is (the median of five hours at each
place; headless Chrome on a 4-core Linux container with no GPU, dev build, drawing stubbed out):

| | Monzone | Sarzana | Aulla | a usual frame |
|---|---|---|---|---|
| full speed | 28 → 2.1 | 148 → 8.2 | 102 → 10.3 | 0.5–0.7 |
| CPU slowed 4 times | 124 → 30 | 650 → 38 | 489 → 51 | 2.6–4.3 |

What is left is the walk to the few towers no edge rules out, and over the walls of a town's houses.

### Echoes

Loud impulsive one-shots answer off rock faces (`echoesAt` in `places.ts`): crashes from 6 m/s,
explosions, honks and trains' honks, bells, yells, screams, barks, moos, squeals and thunder (its
echoes worked out from its capped direct sound, and stopped with it). The search runs along 16
directions from 40 to 400 m in 8 m steps and takes the first face the listener can see (rising above
every sight line before it) that climbs at least 50°, the slope the terrain paints as bare rock, and
stands at least 10 m above the ears. A gentler slope, grassed or wooded, mirrors sound up into the
sky and scatters back too little to hear (even a forest edge returns 16–31 dB under the direct
sound), so it does not echo. Rock is in sight from about half of the map. Up to two echoes play, the
strongest first and at least 45° apart:

- delay 2d/c after the direct sound;
- loss 20·log10(2d) + air absorption (0.0041 dB/m at 1 kHz) + 10 dB off the rock; always at least
  10 dB under the direct sound (natural cliffs return 10–20 dB under it), which is what a distant
  source's echo gets;
- times the open share around the ears, 1 − street: facades hide the faces, so a narrow street
  hears none;
- panned toward the face, low-passed at the direct sound's cutoff or the echo path's air cutoff,
  whichever is lower, with the direct sound's reverb send (none in the open);
- skipped when the masking rule would cull it.

Buildings are not echo faces: village streets get reverb, not echoes.

### Street reverb

Reverb is sound scattered back by the surfaces around the listener. Over open ground the energy
that arrives after the direct sound stays 15 dB and more under it (the ground's own reflection,
under 2 ms late, is the ground effect), so the fields and the open valley play dry. A forest's
trunks scatter more: its tail sits about 30 dB under the direct sound 10 m away, but the direct
sound falls faster than the diffuse tail, which is only 10–16 dB under it 100 m away. The woods
play dry all the same (see Known limits): only streets and tunnels send to the reverb
([Tunnel reverb](#tunnel-reverb)).

`streetAt` measures how enclosed the ears are: 8 directions out to 15 m, each counting the facade it
meets by its height above the listener's ground (4 m and more count fully). The mean, 0 (open) to 1
(a narrow stone street), eases with a 0.5 s time constant. The mixer has one reverb, a generated
stone street's impulse response (1.2 s long, RT60 1 s, 12 ms pre-delay: the first facade's return
across a 4 m lane), and a fully wet send returns 12 dB under the dry sound. Each source's send
(`REVERB`) is

wet = street² · 10^(8/20) · √(r / 10), with r clamped to 2.5–40 m

- **Distance.** In a narrow street the reverb returns 10 dB under the dry sound 2.5 m away, 4 dB
  under at 10 m and 2 dB over from 40 m. Along a street the reverberant field falls like a line
  source's and the direct sound like a point's, so the reverb gains 3 dB on it per doubling.
- **Gaps.** The tail leaks out of every gap in the facades, hence street²: a straight lane open at
  both ends (0.75) is 5 dB drier, a lane with gaps (0.5) 12 dB, a single wall (0.3) 21 dB, which is
  as good as dry.
- **Cabin and beds.** Inside a vehicle the send is a quarter (the cabin's own noise masks the
  tail). The tail comes back from outside, so a sound of the player's own car that skips the
  cabin sends that much less again (15 dB in the closed cabins, 6 dB in the Ape). The wind, rain
  and cricket beds are diffuse already and send nothing, nor do the roof's drumming and thunder,
  whose render holds the valley's roll.
- **Snow.** Under a full snow cover the send is halved (`REVERB.snow`, 0.5 × the cover): the
  street's floor no longer reflects (fresh snow's noise reduction coefficient is near 0.9).

Held voices glide their send as the street eases, so walking into a village fades the reverb in.

### Tunnel reverb

In a road tunnel's bore, or in the player's train in one, a tunnel's reverb rings instead of the
street's. The mixer's second convolver holds a generated bore's impulse response (3 s long,
RT60 2.5 s, 20 ms pre-delay: the return off a vault about 5 m over the floor, 3.4 m over the ears).
Measured road tunnels ring longer, 5.5–5.7 s at 500 Hz–1 kHz in the 2.3 km Sydney Harbour Tunnel
(Ridley and Spearritt 2011) and 6.4 s in the 2.4 km Waterview (Hayne 2018); the valley's bores are
30–600 m long, open at both ends and partly bare rock, so 2.5 s is a starting value (`REVERBS` in
`mixer.ts`, TUNED). A fully wet send returns 12 dB under the dry sound, as the street's does.

How far into a bore the ears are is how far its nearer mouth lies along the bore's line where they
stand (`boreDepth` in `overhead.ts`, the march the see-through cut follows a bore with, `boreAhead`,
which projects each end it reaches onto that line), from the level of the feet (`boreAt`: a bore
within 2 m of it, `ONE_LEVEL`), so the hill over a tunnel is no bore. Round a sharp bend that
projection jumps ([Limits](limits.md)). Over the first 10 m in (`SHELTER.mouth`) the bore's
reverb takes over from the street's (the speaker's `bore`, a crossfade of the two convolvers'
inputs, so the one not ringing idles), and the ears count as fully enclosed: every source's send is
the street formula's at street 1, so a horn 10 m off in the bore returns 4 dB under its dry sound,
as in the narrowest street, and the rock faces outside echo no more. In the player's
train the cab's car being in a bore (`seatOf`) puts the bore's reverb round them at once.
The cabin rule holds: a sound through the cab sends a quarter, and the own engine and wheels,
heard from the seat, none.

### Stereo

The pan is the source's direction along the screen's right axis, scaled to ±0.85 so nothing sits
in one ear only, and fading to the centre within 2 m. The axis is `axesAt(yaw).right` for the
listener's yaw, so a car on the right of the screen is heard on the right whichever way the
camera looks; an echo pans toward its face the same way. A turn moves the pan at once: held voices
glide to it with a 50 ms time constant, about as fast as the camera eases through the turn (83 ms).
Driving, the pan turns with the car's heading at once, while the view follows it on its spring,
half a second behind a steady turn.
There is no front and back.

## Day, night and weather

The valley sounds as the game clock and the weather at the ears say: `Heard` carries the sky (the
Rome day and time, the sun's elevation) and a copy of the `Weather`, and each frame the director
works out the weather at the ears with the sim's `conditionsAt`. The laws are plain functions in
`director/sky.ts`; under the defaults the director's tests use (a 10:10 sun 22° up, dry, the
usual wind) each is the identity, so a dry morning in the usual wind sounds as it did before the
weather.

### The floor

**The floor** falls from the day's 35 dB(A) to the night's 28 as dusk ends, the sun 0° to 10°
under the horizon: night stills the valley, so steps carry farther. Water is left out only under
13 dB(A) at the ears, the night floor's cull (`NIGHT_DB` − 15), so a stream does not vanish at
night.

### The wind

**The wind** blows as the weather does: its strength × the weather's low-ground wind / 3 m/s,
never stiller than the floor, up to a gale's 65 dB(A) on a ridge. Its gustiness is the weather's
gust factor − 1 (`gustsOf`): 1.5, open ground's usual, gives the voice's usual 0.5, and 2 and over
squalls. Its leaves rustle in the crowns in leaf: round the ears the woods' evergreen share (a
conifer wood all of it, a mixed one its conifers', `needles` in `ambienceAt`) and their broadleaf
share as far in leaf as the broadleaf at the ears' height is that day (`leafShare`,
[weather.md](../weather/leaves.md)), so a bare wood stops rustling. Snow on the ground
stills 0.7 of them (`SNOW_LEAVES`).

### Rain

**Rain** of 0.1 mm/h or more at the ears (`RAINING`: a drizzle finer than that is not heard)
plays a bed at its rate, on the ground's shares of leaves (the crowns in leaf, as the wind's),
roofs and paving, and water (a river
or a fountain within 5–40 m, or the puddles of a wet village: the wetness × the built share); in
a car it also drums on the roof ([Rain](weather-voices.md#rain)), neither deep in a tunnel and
the bed fainter under a wide deck ([Tunnels and decks](#tunnels-and-decks)). Snow falls silent:
only the liquid rate plays, so sleet plays its rain.

### Tunnels and decks

What stands over the ears keeps the weather off (`SHELTER` in `levels.ts`, TUNED, starting values;
`overhead.ts` finds it every 0.25 s or 2 m, with the water nearby).

- **In a road tunnel** the wind, rain and cricket beds and the roof's drumming fade from the mouth
  in, by 1 − smoothstep(0, 50 m) of the depth along the bore ([Tunnel reverb](#tunnel-reverb)), to
  silence 50 m in (`SHELTER.deep`); walking in, the rain loses at most 3 % of its open gain a metre.
  The masking floor follows what plays, never under the stillest air's (`floorDb`). In the
  player's train in a bore none of them play.
- **Under a bridge's deck** wider than 6 m (`SHELTER.wide`; its slab, the carriageway and 0.4 m
  either side, `DECK_SLAB`, as drawn) more than 2 m over the feet, the rain bed is 6 dB lower
  (`SHELTER.rain`) and a car's roof does not drum, both reached 2 m in from the deck's nearer edge
  (`SHELTER.edge`): the ground round the ears is dry, the rain beside it still heard. Under the
  SR445's viaduct by Gragnola, 7.8 m across, the rain is 6 dB under the rain 10 m beside it.

### Snow

**Snow** on the ground hushes the valley: up to 12 dB more loss on the way, the street's reverb
halved, the leaves stiller; a step crunches where the snow covers half the ground or more, and a
tyre rolls dull and crunches in it, and never squeals ([the tyres](catalogue.md#continuous-voices)).
In a road tunnel's bore, a building passage and under a bridge's deck the ground lies bare, so
neither crunches there ([Shelter](../weather/ground.md#shelter)).

### Wet roads

**Wet roads** hiss under the tyres, more the wetter the ground under the wheels is, and a damp
one hardly ([the tyres](catalogue.md#continuous-voices)); a tunnel's, a building passage's and the
road under a deck lie dry and do not ([Shelter](../weather/ground.md#shelter)).

### Songbirds

**Songbirds** sing by the sun (`birdActivity`): robins from 7° under the horizon, the rest by 3°
under; a dawn chorus 2.5 times the day's song from −1° to +5°, back to the day's by +15° (Thomas
et al. 2002); a last round at dusk, 1.3 times, all roosting under −6°; none at night; heavy rain
silences them (0.5–8 mm/h).

### Owls

The tawny owl calls once the sun is 2–6° under (10–20 minutes after sunset) until as long before
sunrise (`owlActivity`), and rain silences it (0.5–4 mm/h). There are 1,701 territories (1,399
before Sarzana's part), one in 70 % of the map's 500 m squares with woods, each 8 m up a tree in a
wood (any of `WOODS`: broadleaf, conifer or mixed); those within 600 m call, each resting 30 s after
a call, then calling about once in 20 s. The squares count from the region's anchor (`anchorOf`), as
the trees' lattice does, never from the box's corner, so a part that grows the box moves no owl of
the parts before it but those an edge it opens had held: Fivizzano moved 4 of lucido's 216, those
lucido's east edge had held at x 4900, 3 of them now 54–104 m past it and one gone; Fosdinovo moved
12 of the 710, the 4 Fivizzano's west edge had held at x −5300 (now 59–433 m past it) and the 8 by
the edge at x −4000 of the notch its part fills, whose tries in it were skipped (now 163–446 m into
it), and one west of lucido's edge, at (−3624, −3484), sits 0.12 m lower; Sarzana moved 18 of the
1,399, the 8 Aulla's west edge had held at x −22100 (now 8–231 m past it), the 7 by the notch its
part fills, whose tries in it were skipped (moved 186–384 m), and 3 in tile −10_1, south of y 3900,
whose earlier tries fall in a wood of the ground it rebuilt there (moved 74–373 m); 6 more sit 1.93
m lower to 1.29 m higher, none is gone, and of its 302 new ones 195 stand in its rectangle, 26 in
the Bolano strip Aulla's mask gained and 81 south of y −6100 east of it, outside play (2026-11-22).

### Crickets

**Crickets** sing where open ground outweighs buildings, in air of 10 °C or more at the ears
(chirping faster as it warms) and dry. They follow the temperature and the rain, not the hour,
so an October evening's cooling slows them and its night silences them.

### Bells

**Bells** strike the game clock's hours in Rome time, hours only, from 07:00 to 21:00: the night
is silent from 22:00 to 07:00, as Tuscany's parishes keep it. Each ring sounds once per game day
and hour (keyed `day:hour`, so a clock set back rings again), and a new ring takes over what is
left of the last. A ring waits for the audio context: a new game's 08:00, held behind the title
card, strikes eight times once the card is dismissed. Frames that skip minute 0 (the dev menu's
fast rates) miss the ring.

Measured in the game (headless Chrome, the spawn, a clear settled sky): the wind bed sat at
35.0 dB(A) at 10:00 and 28.0 at 02:00; songbirds called 7 times in 63 s at 10:00 and never in 93 s
at 02:00; 21:00 rang 9 strokes from each tower in earshot, 22:00 none; a new game's first 40 s
after the card rang 32 strokes from 3 pitches.
