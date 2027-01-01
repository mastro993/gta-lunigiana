# Sounds: rain, thunder, cicadas, speech, animals

## Rain

Rain is two voices in `synth/rain.ts`, both following the drops' kinetic energy: a bed all around
the listener outside (`rain`), and the drumming on the roof of the car the listener sits in
(`roof`).

- **Sheltered**: deep in a road tunnel neither plays, and under a bridge's deck wider than 6 m
  the bed is 6 dB lower and no roof drums ([Tunnels and
  decks](day-night-weather.md#tunnels-and-decks)).
- **The level law** (`rainQuiet`): both voices play under their nominal peak, a 60 mm/h downpour
  (`DOWNPOUR`), by the drops' kinetic energy against a downpour's, KE = R·(11.9 + 8.7·log10 R)
  J/m²/h with R held to 0.1–76 mm/h (Wischmeier and Smith; it saturates past 76): 21.4 dB under at
  1 mm/h, 13.8 at 4, 9.0 at 10 and 2.0 at 40, 12 dB a decade. `rainDb` and `roofDb` put that at
  the ears (the catalogue's levels).
- **Against measured rain**: Sato et al. 2020 measured rain outdoors at four sites in Hyogo over
  two autumn months (LAeq of each minute's first 30 s, 01:00–05:00 when little traffic runs) and
  fit each site's level as a power of the rate. Their rain alone, the dry level taken off, grows
  8–10 dB a decade on two rooftops and among wooden houses and 13 over a gravel lot, and at
  40 mm/h reads 53 (the gravel lot) to 64 dB(A) (the houses), a median of 59. The bed
  (`BEDS.rain`, 64 in a downpour) plays within 3 dB of their median from 1 to 40 mm/h, its law
  being steeper: 2.9 dB under at 1 mm/h, 0.4 under at 4 and 2.9 over at 40. Their nights hold
  113–433 minutes of rain under 6 mm/h at each site and at most 4 over 30 mm/h, so a bed 3 dB
  lower, which would fit a downpour, would put the usual light rain 3–6 dB under them.
- **Outside**: a bright pink hiss; the drops near the ears (a sparse layer, and the kit's dense
  grains shuffled so they never repeat) as ticks coloured by what they land on
  (leaves ring near 4 kHz, roofs and paving tock at 1.8 kHz and 600 Hz, open ground ticks above
  900 Hz), in the shares given and adding in power, so a forest's edge is as loud as either side; a
  low roar of runoff in heavy rain; bubbles where it falls on water (Medwin and Nystuen 1992); and
  a ±1 dB swell of wind-blown sheets. A shower is separate ticks over a faint hiss; as the rate
  grows they fuse into the roar. On water the plinks rise over a steady rain's drops (+1.7 to
  +2.4 dB at 8 kHz at 4–8 mm/h), the loudest never louder than a downpour's, and the roar takes
  them from 20 mm/h.
- **On the roof**: each drop rings the roof panel's and the windscreen's modes (a texture made
  [ahead](host.md#start-pause-and-hidden-tabs) in plain TypeScript), over the kit's dense grains through
  the panel's three strongest modes, shuffled, so the cabin drums low and tonal, then roars: a
  centroid near 0.6 kHz and 97–99 % of the energy under 1 kHz, against 4.3–8.2 kHz and 20–44 % for
  the drops outside.
- Measured offline (Node with `node-web-audio-api`, four renders each): the outside voice keeps
  within 1.5 dB of its law on every ground at every rate, and the roof within 0.7 dB; a downpour
  peaks 0.46–0.60 outside and 0.45 on the roof; a shower's crest is 22.5 dB.

## Cicadas

The cicadas are one voice in `synth/cicadas.ts`, a chorus of eight ash cicadas (*Cicada orni*)
all around the listener. Each singer's song is a loop rendered in plain TypeScript once per
context, [ahead](host.md#start-pause-and-hidden-tabs), 3 s long and silent between its echemes, so
it repeats without a seam.

- **A song**: 4–5.4 echemes a second (the measured 4.69 ± 1.30), each 0.05–0.11 s (0.08 ± 0.03) and
  a little early or late, of tymbal clicks 220 times a second ringing a two-pole resonance (Q 5) at
  4.5–5.1 kHz, the body's (the measured peak 4,825 ± 486 Hz; Pinto-Juma et al. 2005). Rendered alone
  each song peaks at 4.3–5.3 kHz with 3.4–6 echemes a second.
- **The chorus**: each singer starts at its own place in its loop, 2 % faster or slower and panned
  across ±0.8. `density` sets how many of the eight sing and the chorus's gain (0.6 + 0.4 ×
  density), as the crickets' does; a singer joins or falls silent over half a second, so the
  chorus thins out rather than stopping. `cicadasQuiet` is how far that plays under the full
  chorus, which peaks near 0.5 in a channel from wherever the singers start (0.4–0.7 summed in
  Node, 0.47 on the audition page).

## Thunder

Thunder is rendered in plain TypeScript from Few's "string of pearls" (1969, `synth/thunder.ts`)
and held in the director until its sound reaches the listener (`director/thunder.ts`).

- **The render**: the lightning channel is a tortuous chain of straight segments (5–70 m long,
  turning about 16° at each: Hill 1968), and every 2 m of it sends one N-wave, heard after its own
  travel time, 1/r fainter. Segments across the line of sight add up into claps and the rest smears
  into rumble, so a near bolt cracks (its foot, a run of short N-waves) and booms, a far one only
  rumbles, low and slow to swell, and an in-cloud flash has no foot to crack. One lowpass for the
  air, at the ears' temperature ([Air absorption](propagation.md#air-absorption), past 2 km on down
  as ISO 9613-1 at 125–250 Hz), closes as the render goes on, and a Schroeder reverb rolls it round
  the valley: a bolt 1 km off is duller at 30 °C than at 15 °C and brighter at 0 °C. The loudest
  clap peaks at the nominal 0.5 before the air; `thunderQuiet`, 11.5·log10(range / 300 m) past
  300 m (3.5 dB per doubling), is how much quieter the air at 15 °C leaves it, within 2 dB of
  A-weighted renders past 2 km. A render lasts at most 20 s (`LONGEST`).
- **What it is rendered from**: `distance`, horizontal, to the strike point or to the point under
  an in-cloud flash; `ears`, the ears' height over the ground under the flash (1.6 m on level
  ground, hundreds on a ridge over a valley strike, where the trunk passing at the ears' height is
  heard first); `bolt`; `seed`, the flash's, which draws the channel; and `celsius`, the air's
  temperature at the ears when it flashed.
- **Rate and cost**: one render per params object (an echo replays it), at 16 kHz for a bolt within
  1 km, and at 8 kHz past it and for every in-cloud flash, whose channel starts 3 km up (at 15 °C
  the air leaves nothing above 700 Hz at the ground, 900 Hz on a summit 1.8 km over it; in any air,
  nothing past 1 km above 2.6 kHz, under the 8 kHz render's 4 kHz). It is rendered in
  the [sound worker](host.md#the-sound-worker), whose table says what that saves.
- **Its timing** (`thunderTiming`: `lead`, `height` and how long it lasts) comes from the channel
  alone, with no samples: 1.6 ms on the main thread in headless Chrome (median; 20 at most, the first
  of a visit). So the director knows when a thunder is due before its samples come, and decides the
  same wherever they are rendered.
- **The queue**: on each `lightning` happening while the context runs, the director makes the
  sound, drops the flash if it would not be heard even now (masked, or too far), and queues it.
  From the next frame on it times one queued thunder a frame, oldest first, and has it rendered
  (`Speaker.render`), so the flash's own frame, where the bolt is drawn, does nothing (at most 0.1
  ms in Chrome).
- **Where it is rendered**: in the sound worker, or on the main thread at once when it is first
  heard within 0.2 s (`SOON`, TUNED: the slowest of 50 answers in headless Chrome took 0.16 s, and
  0.23 s when slow): on level ground a bolt within about 70 m, from a ridge now and then one farther
  off. A thunder that is due before its samples came waits for them, since a render begun on the
  main thread then would come no sooner: of 54 slow ones the latest started 29 ms late, a bolt 149 m
  away.
- **Arrival**: its first sound is due at the flash's time + range / c − `lead` (the render's first
  sound leaves `lead` s before its strike point's), or at once within 40 m, and it is placed 0.1 s
  ahead of that from where the listener then is: get into the Panda meanwhile and it comes through
  the cabin; drive toward it and it comes sooner.
- **Placement**: a clear path, no obstacle walked; aloft, no ground or snow loss; quiet
  `thunderQuiet(range)`. It pans 0.6 of a point source's (the channel fills the sky), its lowpass
  is only the cabin's (its air is in the render), it sends no reverb, and its direct sound plays at
  most 2 dB over gain 1 (`MOST_DB.thunder`), so its crack peaks at −9 dBFS into the limiter
  centred, −6.0 at the widest pan.
- **At most two roll at once**: one playing over another plays 1/√2 (3 dB) under its own level; a
  third louder than the quieter of the two stops it (`Speaker.stop`) and takes its place, else it
  is dropped. In a real storm (three seeds × 240 s) no more than two ever sounded at once.
- **Echoes**: the rock faces in sight answer it, at least 10 dB under its capped direct sound, and
  stop with it; the render's roll holds the rest of the valley's returns.

Measured: in the game, bolts started within 0.03 s of range / c − `lead` at 332, 474 and 2,610 m,
and within 0.09 s at 2,515 m; with the geometry known exactly, within 0.001 s over 21 thunders from
300 m to 3 km. No thunder started late.

## Speech

People talk the way The Sims do: Italian-sounding gibberish with a real Italian word now and then,
and their cries in real Italian. `src/audio/speech` picks the line (`lineFor`), times it
(`lineSeconds`) and renders it in pure TypeScript into a buffer, like the crash, so it is tested
in Node and reproducible with a seeded random source. It is tuned by the numbers below and the
tests' measurements, not by ear.

Its files: `index.ts` is the module's door (`lineFor`, `lineSeconds` and `speechShot`, the shot
that plays a `talk` or a `yell`); `types.ts` holds the contract with the director (`Speaker`,
`Line`, `Tune`, `Situation`); `lines.ts` the lexicon and `lineFor`; `phonemes.ts` the Italian
inventory the synth says; `plan.ts` the timeline; `render.ts` the formant synth; `combat.ts` the
fixed lines of a fight; `testing.ts` the tests' helpers.

The inventory (`phonemes.ts`) is the 7 vowels and 23 consonants of Standard Italian, plus /h/ for
laughter. Each phoneme carries its manner (vowel, stop, fricative, affricate, nasal, lateral,
trill, glide or breath), its voicing, its inherent duration in connected speech, its formant
targets F1–F4 for an adult male tract (a vowel's steady state, a consonant's locus or murmur) and
the noise band of its frication or release burst. A line spells a word as tokens: a symbol, `ˈ`
before a stressed vowel, `ː` after a long (geminate) consonant.

### What is said

**What is said** (`lines.ts`), by situation: `greet`, `chat`, `reply`, `laugh` and `farewell`
in a conversation; `fright`, `shock`, `anger` and `surprise` for a cry; `pity` (shock at a killed
animal); `helpMan`, `helpWoman` and `helpKid` (a stranger asking after someone struck down);
`grieve`; `mum`, `dad`, `nonna` and `nonno` (a child calling its parent or grandparent); `thief`
(a robbed driver). Every line but chat, reply and laugh is a real phrase in its tune: "Aiuto!",
"Attento!", "No!"; "Oddio!", "Madonna!", "Oh no!", "Chiamate un'ambulanza!"; "Vai piano!", "Ma
sei matto?", "Rallenta!", "Ehi!", "Guarda dove vai!"; "Mamma mia!", "Ma che…"; "Tutto bene?",
"Respira?", "Signore, mi sente?", "Signora, mi sente?", "Mi senti?" to a child; "Povera bestia!";
"No, no, no!", "Ti prego!", "Svegliati!", "Amore!"; "Mamma!", "Papà!", "Nonna!", "Nonno!";
"Ladro!", "Al ladro!", "Fermo!", "Ehi! La mia macchina!"; "Ciao!", "Buongiorno!", "Salve!",
"Ehilà!"; "Ciao ciao!", "A dopo!", "Arrivederci!", "Ci vediamo!".

### Interactions

**Interactions** (`sim/npc-dialogue.ts`) keep a larger, real-Italian insult and reply bank for
the player and the nearby NPC. Shared mild, medium and hard lines are joined by wording for a
child, an adult man, an adult woman or an elder. Calm, annoyed, aggressive and scared replies
carry the same phoneme and tune data as ordinary speech. Saved `Insulted` exchanges, not transient
events, tell audio what is due, so an update frame can run between sound frames without losing a
line. The director snapshots and queues repeated exchanges, starts each reply after the player's
rendered line ends and a 0.12 s breath, and starts the next exchange after that reply ends; it
retries while a path is inaudible and uses each person's own voice, placement and acoustic path.
Combat dialogue remains in
`speech/combat.ts`, so an aggressive insult hands its fight to the existing melee voice system.

### Chat

**Chat** is 1–3 s of gibberish with real fillers ("allora", "boh", "magari", "eh già",
"comunque", "figurati", "che ne so"…) for 15 % of the draws (10–25 % of the words measured); a
pause follows half the fillers and 12 % of the gibberish words. A reply is 0.6–1.8 s, half of
them opening on an answer ("Sì,", "Beh,", "Mah,"…); a laugh is 3–6 breathy calls on one vowel.

### Gibberish follows Italian phonotactics

**Gibberish follows Italian phonotactics** (Krämer 2009), so it sounds Italian without being it:
open (C)CV syllables, onset clusters such as pr, st, kw, or a coda n, r, l or s before a stop;
/n/ is [m] before /p b/; every word ends in a vowel; one stress at most, 80 % on the penultimate
syllable and 15 % the antepenultimate; /ɛ ɔ/ only under stress; 20 % of the consonants between
vowels doubled (estimate) and /ʃ ɲ ʎ ts dz/ always long there. Words are spelt the Italian way
(ch, gh, gn, gli, sc, zz, a final stress accented). A word whose spelling, accents aside, holds
the stem of an Italian profanity or slur (`PROFANE`) is drawn again: the tests find none in
200,000 words.

### Timing

**Timing** (`plan.ts`) is deterministic, so `lineSeconds` is the rendered length: a stressed
vowel ×1.7 in an open syllable and ×1.25 in a closed one (Bertinetto 1981; D'Imperio and
Rosenthall 1999), a doubled closure ×2 (Esposito and Di Benedetto 1999), the last syllable of a
phrase ×1.4 and a call's last vowel ×3 (estimates), a phrase break 0.18 s, 30 ms of silence at
each end. The tempo is TUNED to Italian's 6.99 syllables a second (Pellegrino, Coupé and Marsico
2011): chat lines run at 6.3–7.7 (tested). Kids speak ×1.15 and elders ×1.12 slower (estimates). Mean lengths
for a man: chat 2.19 s, reply 1.34, greet 0.39, farewell 0.58, fright 0.41, shock 0.65, anger
0.57, surprise 0.45, thief 0.69, laugh 0.82.

### Voices

F0 is 115 Hz for men, 210 for women, 125 for elder men, 190 for elder women and 270 for kids (Titze
1994); the vocal tract is scaled ×1.15 for women and ×1.3 for kids (Peterson and Barney 1952). Each
person's `voice` (from their id) moves the pitch ±10 %, the tract ±4 % and the rate ±5 %, from
separate hashes, so one person keeps one voice and pitch and timbre vary apart. Elders are
breathier, with 1.5 % jitter, 6 % shimmer and 2.5 % flutter against 0.5, 3 and 1 % (Klatt and Klatt
1990; Xue and Deliyski 2001). The tunes: `say` falls from a peak on the stress, `ask` rises at the
end, `exclaim` is high and wide, `call` holds its last vowel, `laugh` is breathy calls falling in
pitch. A yell lifts F0 ×1.6 and F1 ×1.1, holds its vowels ×1.25 and tenses and brightens the source
(Schulman 1989).

### The synth

**The synth** (`render.ts`) is a Klatt 1980 cascade/parallel formant synthesiser: a KLGLOTT88
glottal pulse with jitter, shimmer and flutter, tilted by effort, with aspiration on its open
phase, through a nasal pole and zero and five formant resonators updated every 5 ms; frication
and release bursts go through a parallel band-pass tuned to their own band, retuned within the
sample the band changes; a trill dips the amplitude 25 times a second. The vowel formants are Ferrero 1972's male
means as commonly quoted (an estimate: the original table was not checked), the consonants'
transitions follow Delattre, Liberman and Cooper 1955, the bursts Stevens and Blumstein 1978, the
fricatives Jongman, Wayland and Wong 2000, the nasals Fujimura 1962. A line peaks at 0.5, starts
silent and rings out into its trailing pad with no click (the largest step where the speech ends
is under 0.05 on the 0.5 peak).

### Measured

**Measured** (a man's voice at 48 kHz): against a stressed /a/, /s/ sits 12 dB under (centroid
6.1 kHz), /ʃ/ 14 dB (3.75 kHz), /f/ 19 dB and a nasal murmur 4 dB; a /t/ burst's centroid is about
5.2 kHz. His `ask` rises 116 → 138 Hz and his `say` falls 121 → 97 Hz; yelled, his vowels'
centroid goes from 730 to 991 Hz.

### Cost

`speechShot` renders at the context's rate up to 48 kHz, once per speech object (an echo replays
it), a line of talk in the [sound worker](host.md#the-sound-worker) and a yell on the main thread: in Node
a chat line takes 5.7–6.0 ms (2.9 ms per second of speech) and a shock yell 2.4 ms. Not lower than
48 kHz: at 24 kHz a line renders in half the time, but the formants near Nyquist brighten the
2.8–5.6 kHz octave by 2–3 dB.

## Conversations and cries

**Combat dialogue.** The audio projection reads combat phases, health, and grudges.
`director/combat.ts` picks a real Italian line (`COMBAT_LINES` in `speech/combat.ts`) for a new
cue: `attack` (a windup after a fight's first), `threat` (an NPC's first windup, or one
that has newly taken a grudge), `hit` (a blow took health from it, on its guard too; a
[wildfire's](../gameplay/wildfire.md#what-the-flames-hurt) burns draw none), `flee` (its grudge is
gone and it runs), `win` (the winner, when the other falls dead), `start` (the player's first windup
near someone, 5 m or less, after 6 s without one: "Che cosa guardi?") and `challenge` (an NPC who bore
a grudge calls to the player who has just got into a car: "Scendi e affrontami!"). A cue
is offered only to someone within 15 m of the ears who is neither down nor dead, and
a cue not spoken drops after 1.2 s (2.5 s for `win`). When several are due the highest priority
speaks (`win`, then `hit`, then `threat`, `flee` and `challenge`, then `start`, then `attack`),
the nearer first. One speaker is heard at most every 2.2 s, and the same cue does not repeat its
previous line. The line is yelled when its tune is `call` or `exclaim`, said otherwise. Lines
are synthesized in each character's established voice and placed at their mouth through the
normal acoustic path.

**Insult exchanges.** The player's insult, the NPC's reply and combat lines all share one
speaking turn. If the turn is free, a new exchange goes before a combat cue from the same
frame; that cue can expire while the exchange plays. Repeats while the turn is occupied
are not queued. A temporarily inaudible insult or reply is retried for up to 0.5 s (`STALE`)
after it is due, so unheard lines do not come back much later. Optional Italian subtitles follow
each line that plays, from its arrival to its end. Ambient speech and cries keep their own rules.

The director decides who says what, and when: `director/talk.ts` voices conversations,
`director/people.ts` cries and calls, `director/animals.ts` the animals.

- **Conversations.** Two pedestrians in mood `chat`, each facing a point within 1.5 m of the other,
  talk: a greeting each, then turns of chat (60 %), a reply (25 %) or a laugh (15 %), a question
  always answered with a reply (TUNED). A turn starts `lineSeconds` after the last one and a pause
  of 0.2–0.9 s (TUNED: real turn-taking is 0–0.3 s, Stivers et al. 2009, but gibberish never
  overlaps). A chat that ends with both walking on ends with a goodbye each; one broken off by
  something else has none. An evening's group of three or four stands facing in pairs ([What people
  do by the hour](../gameplay/population-people.md#what-people-do-by-the-hour)), so it is heard as
  one conversation (three) or two (four). People out together (a couple, a parent and child: each
  the other's `with`) talk as they walk, in bursts of 1–4 lines 6–20 s apart (TUNED). Only the 3
  nearest conversations talking or due to talk are voiced (`VOICED`); the rest keep their turns
  silently, and a couple in a lull holds no voice. No conversation starts or moves on before the
  sound starts (`Frame.live`), so a chat under way behind the title card opens with both greetings.
- **Cries.** Every person's `Cry` is voiced in their own voice: a fright is a scream from every
  child and from 35 % of grown-ups (by id, `SCREAMERS`, TUNED), a yelled fright line from the rest;
  shock, anger and surprise yell a line for the feeling. Shock at a killed animal is `pity`, so
  nobody calls an ambulance for a cat; shock by one of their own is `grieve`. The dead cry no more,
  and one person cues at most once every 4 s (`CUE_GAP`).
- **By a victim.** A gatherer speaks about once every 7 s (`HELP_RATE`, TUNED), yelled when the
  line is a call or an exclamation: a stranger asks after a man, a woman or a child as they are; one
  of their own grieves; a child calls "Mamma!" or "Papà!", or "Nonna!" or "Nonno!" by a
  grandparent, by the victim's age and sex (the sim sends no child to a stranger). The victim is
  the body lying nearest the gatherer's point, within 4 m (`BODY_NEAR`), and their own are the
  people they were last heard walking with. By no body (the victim got up and left), or by an
  animal's, they say nothing.
- **A robbed driver.** A pedestrian first heard already running away within 15 m of the listener
  (`THIEF_NEAR`) yells after the thief.
- **A frame's budget.** Yells render on the main thread, so at most 3 lines start in a frame
  (`LINES_PER_FRAME`, TUNED), the nearest first; one waiting over 0.5 s, or whose speaker is dead or
  gone, is dropped. A death draws a cry from every witness in one step: of 12 shocked witnesses the
  3 nearest are heard in the first frame and the other 9 within 3 frames, and the worst frame, 3
  yells, takes about 7 ms on a desktop (15 at once took 51 ms). Conversations' lines are not counted
  in it.
- **Hits.** A person or an animal hit thuds; a person who lives groans 0.25 s later.
- **Animals.** Cows moo on their own about every 40 s, pigs grunt every 6 s and cats meow every
  60 s (TUNED), none while it runs; dogs call only when they cry out (and the farm dogs of the world
  part bark on their own). An animal's `Cry` is its species' voice: a dog barks in anger and yelps
  in fright, a cat hisses or meows (half each) in fright, a pig squeals in fright and grunts
  otherwise, a cow moos. Struck and alive, it cries in pain: a yelp, a cat's yowl, a squeal, a moo;
  killed, it is silent. An animal calls at most once every 1.5 s (`CALL_GAP`), and at most 2 calls
  start in a frame (`CALLS_PER_FRAME`), the nearest first, one waiting over 0.5 s dropped: 8 moos
  rendered at once take about 49 ms.

## Animal calls

`synth/animals.ts` renders each call in pure TypeScript when it first plays, like the crash, and
keeps it per params object, so an echo replays it. Each voiced call is a source-filter voice: a
Rosenberg glottal pulse train on an F0 contour, with jitter, shimmer, period doubling and breath
noise, through four cascaded formant resonators (Klatt 1980) gliding between targets, and a
closed-mouth murmur low-passed at 450 Hz. A species' tract is a uniform tube closed at the larynx
(its formants at (2n − 1)·c / 4L), and the animal's `size` lowers F0 and the formants together.

| Call | What it is | F0 | Tract |
|---|---|---|---|
| `moo` | 1–2 s, a hum through the nose opening into an "ooo" and back | 125–150 Hz (cattle calls are mostly 80–200 Hz, Padilla de la Torre et al. 2015) | 0.42 m (estimate, a 600 kg cow) |
| `grunt` | 1–3 low, rough, nasal grunts of 0.15–0.3 s | 75–110 Hz | 0.25 m (estimate) |
| `squeal` | 1–1.5 s, harsh (period doubling, jitter, noise), the mouth open | 850–1100 Hz | |
| `yelp` | 2–4 cries of 0.12–0.22 s, each lower than the last | 900–1100 Hz | 0.15 m (dogs' are 10–24 cm, Riede and Fitch 1999) |
| `meow` | 0.5–1 s, "mi-a-ou" | 500–560 Hz, rising × 1.45 and falling back (meows are mostly 500–800 Hz, Schötz 2013) | half a man's: formants twice his vowels' |
| `meow`, `yowl` | 1.2–2 s, long, wavering and rough | 380–460 Hz, rising × 1.7 | half a man's |
| `hiss` | 0.5–1 s of breath noise at 2.8–7.5 kHz, spat out at its start | | |

Every call peaks at 0.5, a plain meow 12 dB under its yowl (`MEOW_QUIET`, which `animalQuiet`
tells the masking). In Node at 48 kHz a moo renders in 3.9 ms, a squeal 4.1, a hiss 2.7, a meow
1.9, a yelp 1.5 and a grunt 1.4.
