# Day, night and weather

The valley sounds as the game clock and the weather at the ears say: `Heard` carries the sky (the
Rome day and time, the sun's elevation) and a copy of the `Weather`, and each frame the director
works out the weather at the ears with the sim's `conditionsAt`. The laws are plain functions in
`director/sky.ts`; under the defaults the director's tests use (a 10:10 sun 22° up, dry, the
usual wind) each but the insects' is the identity, so a dry morning in the usual wind sounds as it
did before the weather, less the crickets, which sing by night.

## The floor

**The floor** falls from the day's 35 dB(A) to the night's 28 as dusk ends, the sun 0° to 10°
under the horizon: night stills the valley, so steps carry farther. Water is left out only under
13 dB(A) at the ears, the night floor's cull (`NIGHT_DB` − 15), so a stream does not vanish at
night.

## The wind

**The wind** blows as the weather does: its strength × the weather's low-ground wind / 3 m/s,
never stiller than the floor, up to a gale's 65 dB(A) on a ridge. Its gustiness is the weather's
gust factor − 1 (`gustsOf`): 1.5, open ground's usual, gives the voice's usual 0.5, and 2 and over
squalls. Its leaves rustle in the crowns in leaf: round the ears the woods' evergreen share (a
conifer wood all of it, a mixed one its conifers', `needles` in `ambienceAt`) and their broadleaf
share as far in leaf as the broadleaf at the ears' height is that day (`leafShare`,
[weather.md](../weather/leaves.md)), so a bare wood stops rustling. Snow on the ground
stills 0.7 of them (`SNOW_LEAVES`).

## Rain

**Rain** of 0.1 mm/h or more at the ears (`RAINING`: a drizzle finer than that is not heard)
plays a bed at its rate, on the ground's shares of leaves (the crowns in leaf, as the wind's),
roofs and paving, and water (a river
or a fountain within 5–40 m, or the puddles of a wet village: the wetness × the built share); in
a car it also drums on the roof ([Rain](weather-voices.md#rain)), neither deep in a tunnel and
the bed fainter under a wide deck ([Tunnels and decks](#tunnels-and-decks)). Snow falls silent:
only the liquid rate plays, so sleet plays its rain.

## Tunnels and decks

What stands over the ears keeps the weather off (`SHELTER` in `levels.ts`, TUNED, starting values;
`overhead.ts` finds it every 0.25 s or 2 m, with the water nearby).

- **In a road tunnel** the wind, rain, cricket and cicada beds and the roof's drumming fade from the
  mouth in, by 1 − smoothstep(0, 50 m) of the depth along the bore ([Tunnel
  reverb](hearing.md#tunnel-reverb)), to silence 50 m in (`SHELTER.deep`); walking in, the rain loses at most
  3 % of its open gain a metre. The masking floor follows what plays, never under the stillest air's
  (`floorDb`). In the player's train in a bore none of them play.
- **Under a bridge's deck** wider than 6 m (`SHELTER.wide`; its slab, the carriageway and 0.4 m
  either side, `DECK_SLAB`, as drawn) more than 2 m over the feet, the rain bed is 6 dB lower
  (`SHELTER.rain`) and a car's roof does not drum, both reached 2 m in from the deck's nearer edge
  (`SHELTER.edge`): the ground round the ears is dry, the rain beside it still heard. Under the
  SR445's viaduct by Gragnola, 7.8 m across, the rain is 6 dB under the rain 10 m beside it.

## Snow

**Snow** on the ground hushes the valley: up to 12 dB more loss on the way, the street's reverb
halved, the leaves stiller; a step crunches where the snow covers half the ground or more, and a
tyre rolls dull and crunches in it, and never squeals ([the tyres](catalogue.md#continuous-voices)).
In a road tunnel's bore, a building passage and under a bridge's deck the ground lies bare, so
neither crunches there ([Shelter](../weather/ground.md#shelter)).

## Wet roads

**Wet roads** hiss under the tyres, more the wetter the ground under the wheels is, and a damp
one hardly ([the tyres](catalogue.md#continuous-voices)); a tunnel's, a building passage's and the
road under a deck lie dry and do not ([Shelter](../weather/ground.md#shelter)).

## Songbirds

**Songbirds** sing by the sun (`birdActivity`): robins from 7° under the horizon, the rest by 3°
under; a dawn chorus 2.5 times the day's song from −1° to +5°, back to the day's by +15° (Thomas
et al. 2002); a last round at dusk, 1.3 times, all roosting under −6°; none at night; heavy rain
silences them (0.5–8 mm/h).

## Owls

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

## Crickets

**Crickets** sing where open ground outweighs buildings, in air of 10 °C or more at the ears
(chirping faster as it warms) and dry, as full a chorus as the sun and the season let them
(`cricketActivity`, `CRICKET_SEASON`):

- **The night**: none by day; they start as the sun nears the horizon, 2° up, all sing once it is 5°
  under and all night, and at dawn they fall silent the same way back. *Oecanthus pellucens* sings
  by the light alone, not by a clock of its own (Pfeifer 2001); its first songs were noted from 7° up
  to 2° under.
- **The season**: from 25 June to a full chorus on 1 August, thinning from 1 October to none on 10
  November (its adults live from late June to the end of October, a few later, most of them in
  August and September). On 22 October just under half of it sings, 5 dB under the full chorus,
  until the night's cooling slows and then silences it.

**At dusk they take over from the cicadas.** Through a hot 25 July evening (30 °C at 15:00) in the
olive grove the cicadas thin from 20:05, the first crickets are heard over the usual wind at 20:55,
the last cicada stops by 21:10 and all the crickets sing at 21:20. In a 35 °C heat the two cross at
half their density or so with the sun 3° under. On a normal 1 September the cooling evening stills
the cicadas by 19:40 and the usual wind hides the first crickets until 20:00: 20 game minutes, 20 s
of play, of wind and the birds' last round.

Measured in the game (headless Edge, a clear settled sky, `gta.audio.level()` and the crickets'
2.35–2.85 kHz band of the output, medians of 20–30 readings): the grove on 25 July reads −64 dBFS in
the band at 15:00, where it read −42 while they sang by day, and −43 at 23:00, as before.

## Cicadas

**Cicadas** sing where trees stand round the ears, the woods' and the olive groves' share of the
ground (`trees` in `ambienceAt`; an olive grove is open ground to the wind and the crickets), as
full a chorus as the day lets them (`cicadaActivity`, `CICADA_SEASON` and `CICADA_AIR`), every
condition thinning it smoothly:

- **The season**: from 5 June to a full chorus on 1 July, thinning from 20 August to none on 15
  September (the Maremma's first song on 5–10 June and last on 8–15 September over ten years).
- **The air**: none under 23 °C, the chorus full 4 °C warmer (Madrid's first songs came in air of
  24.8 °C on average, 20.2–27.2); with the sun under 10° the onset rises to 25 °C at sunset, and
  they fall silent as the sun sinks 6° under: a hot July evening thins them out over the hour round
  sunset.
- **The sky**: a cloud cover over 0.3 thins them, a full one to a quarter of the clear sky's
  chorus; rain silences them past a drizzle (`RAINING`), a wind of 5–8 m/s at the ears' height
  (`windAt`) too (none sang in a wind over 30 km/h).
- **The ground**: a lowland species, they thin out from 500 m above the sea to none at 700.

On 15 July at 15:00, clear and 30 °C, an olive grove 2 km west of Monzone sings at 0.89 of the full
chorus and a wood above Isolano at all of it, a meadow at the edge of a wood at 0.09; open ground
with no tree near is silent, as a wood at 900 m and the bore of a road tunnel are. A full chorus
raises the masking floor: in the grove an idling Panda 22 m off, heard at 22 °C, is lost in it at
30.

## Bells

**Bells** strike the game clock's hours in Rome time, hours only, from 07:00 to 21:00: the night
is silent from 22:00 to 07:00, as Tuscany's parishes keep it. Each ring sounds once per game day
and hour (keyed `day:hour`, so a clock set back rings again), and a new ring takes over what is
left of the last. A ring waits for the audio context: a new game's 08:00, held behind the title
card, strikes eight times once the card is dismissed. Frames that skip minute 0 (the dev menu's
fast rates) miss the ring.

Measured in the game (headless Chromium, the spawn, a clear settled sky): the wind bed sat at
35.0 dB(A) at 10:00 and 28.0 at 02:00; songbirds called 8 times in 126 s at 10:00 and never in 93 s
at 02:00; 21:00 rang 9 strokes from each tower in earshot, 22:00 none; a new game's first 40 s
after the card rang 32 strokes from 3 pitches.
