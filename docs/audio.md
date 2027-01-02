# Audio

Every sound in the game is synthesised at run time with Web Audio, but the gunshots, which are
short sample files generated with ElevenLabs ([Audio sources](audio/sources.md#gunshots)).
Vehicles, trains and the level crossings' bells, people (their steps, their punches, and their
chatter, cries and fight talk in Italian-sounding speech), animals, the wind, the rain, thunder,
crickets, cicadas, songbirds and owls, farm dogs, church bells and running water all make sound, and
each one reaches the player's ears through a model of outdoor acoustics. A sound gets quieter and
duller with distance, is muffled by houses, hills, woods and snow, shifts in pitch when it moves,
arrives late from far away, and fades out under the background noise. That last step is what lets
the player hear only what is near. The valley sounds as the game's clock and weather say: still at
night, roaring in a downpour, hushed under snow.

Audio is host code beside render and the HUD (`src/audio`). The simulation never imports it; the
audio reads ten of its events (`Impact`, `Skid`, `Honk`, `AirBrake`, `Cry`, `Lightning`,
`Explosion`, `MeleeSound`, `Whistle`, `Shot`), its components, the level crossings' cycle, the game
clock, the weather and what the rivers carry. No sound has a gameplay effect.

## Topics

Each topic is one file. `node src/tools/docs-find.ts <words or a source path>` finds the section and its
lines.

| Read | For |
|---|---|
| [Data flow and state](audio/data-flow.md) | events to `Hear` to director to speaker, and where audio state lives |
| [How sound travels](audio/propagation.md) | distance laws, air, ground, obstacles, tunnels, Doppler, delay |
| [What the listener hears](audio/hearing.md) | cabin, masking, voice caps, echoes, reverb, stereo |
| [Day, night and weather](audio/day-night-weather.md) | the floor, the wind, rain, tunnels and decks, snow, wet roads, songbirds, owls, crickets, cicadas and bells by the clock and the weather |
| [Sound catalogue](audio/catalogue.md) | every continuous voice: made of, plays when, level |
| [Sound catalogue: one-shots](audio/catalogue-one-shots.md) | every one-shot: made of, plays when, level; what a crash's params say |
| [Sounds: engines, trains and bells](audio/vehicles.md) | engine synth per model, trains, level crossings |
| [Sounds: crashes, melee, explosions](audio/crashes.md) | the crash renderer, materials, punches, blasts |
| [Sounds: rain, thunder, cicadas, speech, animals](audio/weather-voices.md) | rain, thunder, cicadas, the Italian talk, cries, insults and fight lines, animal calls |
| [Calibration and mix](audio/calibration.md) | levels to gains, engine trims, caps, measured levels |
| [Controls, start and pause, sound worker, audition page](audio/host.md) | when audio starts and stops, the worker, `lab.html` |
| [Audio tests](audio/tests.md) | what the tests of `Hear`, the director, the laws and the speaker guard |
| [Audio tests: trains and tunnels](audio/tests-trains.md) | what the tests of the trains, the crossings, the track and the ways out of tunnels guard |
| [Audio tests: synths and speech](audio/tests-synth.md) | what each synth's and the speech's tests guard |
| [Audio tests: in a browser](audio/tests-browser.md) | how to measure the running game's sound, and the levels it measured |
| [Known limits and tuning](audio/limits.md) | what the audio leaves out or estimates, where to tune |
| [Known limits: trains](audio/limits-trains.md) | what the trains' sounds leave out or estimate, and their levels chosen by ear |
| [Audio sources](audio/sources.md) | the papers and measurements behind the numbers |
