# Controls, start and pause, sound worker, audition page

## Controls

| Key | Where | Does |
|---|---|---|
| H | at the wheel | sounds the horn while held |
| H | at the wheel of the Carabinieri Giulia | each press turns the two-tone siren on or off |
| H | in a train's cab | sounds its horn's high tone (660 Hz) while held |
| N | in a train's cab | sounds its horn's low tone (370 Hz) while held; with H held too, the high one sounds |

On foot H does nothing, and N does nothing outside a train. The keyboard's title card lists both; in
mobile mode the Horn button shows while driving, a train too, and Low horn in a train.

## Start, pause and hidden tabs

### Autoplay

Browsers allow audio only after a user gesture, so the AudioContext is made on the first trusted
`keydown`, `pointerdown` or `touchend` with user activation once the speaker exists (made during the
last loading steps): normally the key or tap that dismisses the title card (Esc does not count).
A gamepad's buttons send no event, so the menus' pad (`src/hud/gamepad.ts`) calls `speaker.unlock` while
one is down, which starts the sound only where the browser counts it as an activation. Until then nothing plays and no sound time passes. The gesture's own task builds only the context,
the noise kit (`makeKit`, `src/audio/buffers.ts`) and the mixer. The kit's samples take ≈ 17 ms in Node; ≈ 7 of them are the gust
signal, which turns each sine by a rotation per sample instead of calling `Math.sin` (three times
slower). Each one-shot then pre-renders its buffers in tasks of its own: the crash and the explosion
their shared noise loops, two of the ten a task (`prepareLoops`), the footsteps their 64 variants
and the ignitions their 11 models one bake at a time (a bake builds its whole graph before it
renders, so baking all at once built some 1,200 noise bursts, or 11 engines, in one task). A crash
or a blast before its loops are done makes the missing ones itself. A model whose ignition is asked
for before its turn bakes at once and plays whole as soon as it is there; every other pre-rendered
one-shot is silent until its own bakes are done. Measured in headless Chrome (`?seed=42`, a
container with 4 cores and no GPU, medians of five first key presses, the CPU at full speed, then
slowed 4×): all 11 ignitions in one task took 103 and 333 ms and all ten loops 82 and 295 ms. Now
none of these tasks reaches 30 ms at full speed; slowed 4×, in one profiled press, an ignition takes
at most 49 ms and two loops 54–79 ms. The last ignition is ready 1.07 and 3.8 s after the press
(0.63 and 2.4 s when they were baked at once). A later gesture resumes a context the browser has
left suspended or interrupted (Safari, Firefox).

### Pause

While the full map (M) or the settings (Esc) are open, `main.ts` calls `speaker.pause(true)` in
every frame that still runs, which suspends the context, and skips the frame's drawing, so the audio
schedule does not run either. Closing them resumes both.

### Hidden tab

The context is suspended while the page is hidden and resumed when it shows again (unless the map or
the settings are open).

### Loops made ahead

The scrape's ten surfaces, the running water's three bubble textures, the rain's drops and bubbles
and its drumming on a car are rendered in plain TypeScript, 3–6 s each (`loopsOf`,
`synth/loops.ts`), 9 MB in all at 44.1 or 48 kHz. Once every one-shot has pre-rendered its buffers,
the speaker calls the voices' own `prepare`, one voice after another: it makes the loops one at a
time, in tasks that start no step later than 2 ms in (`SLICE`), a message apart (`yielded`: a hidden
tab holds timers back), and goes on while the game is paused. One heard before its turn is made, or
finished, in the frame that plays it, never twice: at the spawn that is the river, heard in the
first frame after the key, and the rain if it is raining. The rain and its drumming go first: in
rain the drumming is wanted as soon as the player gets into a car, and no stream or fountain is
heard at the spawn. A `prepare` that fails mutes nothing: the voice makes the loop itself when it is
heard. In Chrome on a 4-core container without a GPU (medians of 5 or 6 sessions, range in brackets)
the fifteen there were then took some 100 tasks of 2 ms, 4.4 at worst, and were ready 1.5 s
(1.4–1.8) after the key. A wall's first scrape then takes 1.2 ms (0.7–2.6) of its frame instead of
27.5 (0.7–62.7); the first rain takes 1.2 ms (1.1–1.3) instead of 14.9 (14–16.6), its first drumming
0.9 (0.8–1.2) instead of 15.8 (15–20.9). With the CPU slowed 4x the rain's are ready some 13 s after
the key, all of them only some 28–44 s after it.

### Failures

A non-finite placement or delay is never sent (it would mute its kind for the session); a synth that
throws mutes only its own kind.

## Gunshots

A gunshot is the one sound that is not synthesised: dry takes of each gun, three or four, and one of
the Basco 12 and of the Kalinka 47 (`TAKES`), in `src/audio/samples/`
([Audio sources](sources.md#gunshots)), which `synth/gunshot.ts` plays. The
speaker fetches and decodes them when it starts, as every shot's `prepare`; a shot before they are
there is silent, as a late one would be worse than none, and a gun whose files fail to load is
silent while the others sound. Only a game with guns has them: `main.ts` imports their URLs
(`samples/takes.ts`) in dev builds alone, and of the guns in `GUNS` alone, so the production build
holds none of the files and downloads none. Distance, travel, echoes and reverb are the director's
and the mixer's, as for every one-shot: there are no near and far takes.

A gun with several takes never plays the same one twice running, each round at ±3 % of its pitch and
±1.5 dB of its level. An automatic gun with one take plays it every round, so a burst sounds like one
gun: ±1 % of its pitch, ±0.7 dB, and its highs up to 1.5 dB over or under its lows, by a high shelf at
1.5 kHz, drawn from the director's random stream (`makeGunshots`). In headless Chrome
(2027-01-02, the Basco 92, Schietti 12 and Motosega 42) `decodeAudioData` gave each file its WAV's length, 0.22, 0.75 and 1.3 s at 48 kHz, with
no silence before the shot (first sample over −26 dBFS within 1 ms).

## The sound worker

One-shots that are new every time are dear to render, and rendered on the main thread they stop the
game for that long. `src/audio/sound-worker.ts` renders some of them in a browser worker with the
synths' own functions, which are plain arithmetic on arrays (no Web Audio, which a worker lacks),
and hands the samples over without a copy: the same sound, sample for sample, for the same random
numbers. `src/audio/sound-renderer.ts` is the page's side.

- **What it renders:** `explosion`, `talk` and the animals' calls, the kinds whose longest
  main-thread task got clearly shorter both at full speed and on a slow device ("slow" below); and
  `thunder`, seconds before it is due ([Thunder](weather-voices.md#thunder)).
- **What it does not:** a worker's samples come back only once the page is done with its frame, so
  its sounds start later. A `crash` on a slow device started 28 ms later alone and 82 ms later in a
  pile-up, too long after the hit; crashes past 40 m, whose travel time hides that ([Propagation
  delay](propagation.md#propagation-delay)), did not clearly shorten a pile-up's task at full speed. A `yell`
  started 17 ms later there (median) and the task it is in did not get clearly shorter. The
  footsteps and every live voice stay on the page too.
- **When it starts:** with the first one-shot of any kind after the first key, a footstep or a bird,
  never while the game loads. It then renders a blast, a line and a meow twice with nobody waiting
  (`WARM_UP`), since a render's first run takes two to five times as long. Until it is ready
  (0.2–0.9 s; 1–2 s when slow) the page renders.
- **At most two at once** (`HOLDS`): the page renders any more itself, so none waits behind a long
  queue. A thunder has the worker alone (`TAKES`): it goes there only while the worker holds
  nothing, and the page renders whatever comes while it is there, so no blast, call or line starts
  later for a thunder.
- **While the samples come** the one-shot already has its place among the 32 and its emitter, so
  `stop` and a louder sound still take it away, and it then never plays. An echo waits for the same
  samples. A sound with travel time starts when it is due, any other when its samples come. A
  thunder is rendered ahead of its play (`Speaker.render`) and takes its place only when it plays.
- **When it fails,** in any way (a browser without workers, a script that does not load or throws,
  no answer for 1.1 s), the page renders the sounds the worker held, once each, and every later one,
  and the console warns once. It is not started again before the page reloads. A single render that
  throws comes back to the page, which mutes the kind if it throws there too.
- **What it saves and costs in time,** in headless Chrome (4 cores, no graphics card, drawing
  stubbed out), rendered on the main thread → in the worker: the longest main-thread task of the
  event, median; and the sound's start after its frame's, median and worst. "Slow" is the main
  thread at a quarter of its speed with a worker that renders everything four times.

  | Event | Longest task | Longest task, slow | Start | Start, slow |
  |---|---|---|---|---|
  | explosion | 32 → 16 ms | 138 → 65 ms | 28, 37 → 32, 60 ms | 120, 154 → 140, 189 ms |
  | an animal struck | 17 → 8 ms | 72 → 38 ms | 10, 21 → 12, 43 ms | 43, 90 → 54, 227 ms |
  | a line of talk | 12 → 7 ms | 50 → 37 ms | 6, 7 → 6, 12 ms | 18, 43 → 33, 105 ms |
  | a lightning flash | 25 → 12 ms | 131 → 80 ms | when due | when due |

  The flashes are those of a storm at its height round the spawn (seeds 42–46, 40 s each, 40 to 44
  flashes in each figure), the task the one that asks for the thunder's render, 76 → 33 ms and
  375 → 137 ms at worst.

- **Its other costs:** a 25 kB script (10 kB compressed), kept by the service worker with the
  game's other files, so a later visit does not download it again; about 20 MB in the worker 20 s
  after it started, 5.2 of them its own copy of the crash's noise loops.

## The audition page

`pnpm dev` also serves the audition page at http://localhost:5173/lab.html (`lab.html`,
`src/audio/lab.ts`; the "Render all" rows in `lab-rows.ts`, rendered offline and measured by
`lab-render.ts`); the production build leaves it out. It plays every synth through the game's own
emitter and mixer:

### Listener

The distance (a logarithmic slider, 0.5 m to 2 km), the side of the screen, a cabin (none or a
model, the ATR 220's cab too), the place, and the master level meter. A place (`PLACES`,
`lab-forms.ts`) is what the map gives the director there: `open`; `street`, Gragnola's walled centre
(enclosed 1, so a reverb and no echoes); `valley`, Monzone station (enclosed 0.25, a little reverb,
and the two rock faces in sight, 160 and 240 m off); `tunnel`, a bore, with its own reverb, which
takes 0.05 dB of every metre on top of the spreading, as the game's does (`BORE_DB`,
`director/levels.ts`). The loud one-shots echo in them through the director's own `playOneShot`
(`director/one-shot.ts`).

### One panel per kind

The gunshot's panel picks its gun, Play fires one shot and Hold burst fires it at its rate (the
Basco 92 300 rounds a minute, the Schietti 12 120, the Motosega 42 800, each gun at its own) until released, each round
drawn as the game draws one (the readout draws none). The burst's first round fires once the speaker
has its shots, and none fires after the release (`lab-burst.ts`). Every sound, held or played, goes
through the game's speaker: one mix and one limiter, and its cap of 32 one-shots.

Each continuous kind has Hold / Release and each one-shot Play, with a control for every param
(sliders, menus, checkboxes): the engine's `model` (the vehicles' and the ATR 220's), `rpm`
(0–7000), `load`, `variant`, `damage` and `misfire`, the tyres' `speed`, `skid`, `slip` and the
ground's `wet` and `snow` (0–1). The rolling voice's only control is its speed `v` (−40 to 40 m/s):
an ATR 220 rolls on over a switch every 36 m as the page plays it (`railsAt`), so its axles clack;
the brakes' `speed` (0–4 m/s) and `brake`, the curve squeal's `radius` (150–400 m), `speed`
(0–30 m/s) and `wet`, a train's honk's `urgent`. The crash's are flat: speed
and mass (0.1–30 t) sliders, the `model` and `zone` of the body that hits, `against` (a material for
a wall or the ground, or a model for a car, struck on its `struck` zone) and the `surface`. Speech's
are flat too: a `situation` and the speaker's `voice`, `age` and sex, each Play drawing a fresh
line; an animal call's are its `size` (0.85–1.15) and a meow's `yowl`; a punch's, its `contact`
(`swing`, `hit` or `block`) and `heavy`. Each panel shows how its sound is heard at that spot: the
level at 1 m (at the ears for the beds) and at the listener (an engine `engineQuiet`, a clunk
`clunkQuiet`, a crash `crashQuiet`, a meow `animalQuiet` under it; a woman's or a child's speech at
its `speechLevel`), the gain, pan, lowpass, reverb send and delay. The weather's controls: the
rain's and the roof's `rate` (0–60 mm/h) and the rain's ground shares, the wind's `gusts`, the
crickets' `celsius` (−5 to 30 °C), the owl among the birds, the step's `snow`, and the thunder's
`distance` (30 m to 15 km), `ears` (−400 to 1,000 m), `bolt` and `seed` (1–1,000). Thunder is heard
from its own distance (the slant range to its channel for an in-cloud flash), at once, aloft, with
only the cabin's lowpass (its air is in its render). A thunder is capped before its echoes, as the
director caps it. Every one-shot's direct gain and every held
voice's is shown and played under its `MOST_DB` cap, as the game plays it. The first press starts the audio.

### Render all

**Render all** (also `window.lab.renderAll()`, which returns the rows) renders every voice and shot
offline at 48 kHz at a few representative params (214 renders: 114 voices and 100 shots, each shot
given 22 s, room for a 20 s thunder) and tabulates peak, RMS (dBFS), spectral centroid
(`measure.ts`), NaNs and length. It flags silence (peak under 1e-4), clipping (over 0.95), an engine
as new at the redline under full load peaking outside 0.42–0.6 ("off nominal": its trim needs
measuring again), any engine peaking over 0.6 ("over nominal": damage must never lift it), NaNs, and
any sound left after a voice's stop or a shot's end. Each engine plays at {rpm: redline, load: 1} as
new and worn to damage 0.9, and idling, the Giulia's from its seat at 3500 rpm and half load, a
Panda idling at damage 0.5 and the truck at 0.8, the truck at the redline off the throttle at 0.99
(its loudest knock), a Panda at 3000 rpm and half load at damage 0.9 misfiring in every other 0.25 s
window (its params changed frame by frame, as the director holds them), and the fire; the tyres a
full slide at the Giulia's top speed, rolling, a standing burnout, a locked wheel and an ABS stop at
the limit, in sand a full slide at the Giulia's top speed and a standing spin, a Panda at 50 km/h on
a damp and on a fully wet road, wet setts, the truck on a wet road, the full slide at the Giulia's
top speed on a wet road, and a Panda rolling and sliding in snow. The crashes cover a matrix, each
at the sim's mass (the car's, the reduced mass of two): a Panda into a house wall at 2 (a bump), 5,
14 and 20 m/s, a Panda–Panda at 10, a Panda–truck at 12, an Ape into stone at 8, the Giulia into the
guard rail at 12, a Panda into a tree at 10 and into earth at 8, a side hit at 12, the Giulia
wrecked at 40, the laden truck into a house at 2 and 12 and a Panda landing hard on the road and
rolling onto it at 8, each drawn anew on every run (a fresh params object, so the crash's per-object
memo never replays an earlier run); the explosion with its debris on asphalt, setts and grass, drawn
anew the same way; a punch swings, hits heavily and is blocked; the scrape plays along every
material at 12 m/s, along masonry at 4 and along the guard rail at 2.5, where it squeals. Speech is
said by a man chatting, a woman replying, an elder greeting and a girl laughing, and yelled in
fright, anger, shock and surprise by a man, a woman, an elder woman and a boy, a fresh line each
run; every take of every gun, as recorded; the animals give a moo at 0.85 and at 1.15 of a cow's
size, a grunt, a squeal, a yelp, a meow and a yowl, and a hiss. The weather's rows: the wind's
squalls (strength 1, gusts 1); the crickets at 5 °C, their slowest chirp; the cicadas, a few
(density 0.2) and the full chorus, which peaks near 0.5; the rain at 1 mm/h on open ground, 10 in
the woods, 6 on a river (its plinks at their loudest), 60 on a village by the river and 60 on open
ground; the roof at 1, 10 and 60 mm/h; the owl; a step in snow; and thunder from bolts 300 m, 2 km
and 8 km away and an in-cloud flash overhead. The trains' rows: the ATR 220's power pack at its
rated 1800 rpm under full power and idling; an ATR 220 rolling on over switches at 130, 80 and 20
km/h (its params changed frame by frame, `railsAt`); its brakes at 1 m/s braking at 0.6 and at 2 m/s
at 0.3; its wheels squealing round a 220 m curve at 15 m/s three times, each from its own place in
the loop and its gate (one may fall silent as the gate shuts), and round a 280 m one; the crossing's
bell; the player's horn at each tone; an AI train's long blast and its alarm. An engine with
`inside` ticked plays through no cabin, as the game plays the listener's own car's (the synth makes
its cabin). Adding a kind fails to compile until the page has a panel and render rows for it. Three
low peaks are by design: the wind swells with gusts over seconds, so at strength 1 a 2 s render
peaks near 0.2–0.3 while its 64 s gust loop reaches 0.45–0.65; the blackbird's thin "seee" (30 % of
its calls) peaks at 0.25 yet is 6 dB louder over 125 ms than its "chink" series at 0.5; and a plain
meow peaks at 0.126, `MEOW_QUIET` (12 dB) under its yowl.

The page places every sound with the director's own facts (`lab-heard.ts`): the levels from
`levels.ts` through `hear` in `hearing.ts`, the source at ear height over flat ground with nothing
in the way, in air at 15 °C (a thunder's render takes its own `celsius`), no Doppler, masked against
the day's 35 dB(A), and the wind and rain beds and the roof compressed at their levels at the ears
as `world.ts` does. A train's wheels are heard as its whole 55.6 m length broadside at that
distance, the line source's level there. Its controls' tables (the menus, the sliders' ranges, each
panel's first params) are in `lab-forms.ts`; the page loads no map. Only water is a stand-in: a
point source, the river (the Lucido) and the stream (a 4 m one) at their 2 m bank level + 6 dB and
the fountain at its 1 m level, where the game takes each body's line-source level at the listener.
