# Rendering: swifts and gulls

With Ambient life on (from Medium), swifts race over the old centres in early summer and gulls glide
along the coast all year, by day (`src/render/ambient-life/birds.ts` says which fly, where and when,
`flight.ts` how, `bird-shapes.ts` what they look like). They are drawn round the player by the
effects host, as the rest of [Ambient life](render-effects.md) is: no bird perches, flees, calls or
can be hit.

## Where and when they fly

**Swifts** fly from 15 April to 25 July, from sunrise to sunset, wherever at least 20 old homes
(`borgo`, `tower-house` or `palazzo`) stand within 90 m of the player (`CENTRE`). At their
middle 234 of the map's 283 traced stone cores have that many and the other 49, nearly all hamlets, have
no swifts; Sarzana's streets hold 42–83, Pontremoli's 57–121 and Aulla's modern centre 17. One band flies by day and three in the hour before sunset.
A band has 5–10 birds in the smallest centre and 15–20 from 80 old homes. None flies while 0.01 mm/h
or more of rain or snow falls at the player's height, or in a wind over 10 m/s there: the bands in
the air climb away out of view. The first day is issue #340's choice. Two sources
back the rest of the season: screaming flights last from May to
mid-July in the Tuscan towns, mostly at sunset
([Museo di Storia Naturale, Livorno](https://musmed.provincia.livorno.it/portal/documents/20118/57794/rondone1.pdf/cc416178-8d6b-8c34-6f30-8e02e06bd231?t=1700492639506)),
and most swifts had left Fano between 19 and 25 July
([La Valle del Metauro](https://www.lavalledelmetauro.it/contenuti/funghi-flora-fauna/scheda/3019.html)).

**Gulls** fly from sunrise to sunset in every month and any weather, one by one: five within about
500 m of the sea, fewer inland and none from 5 km (`GULLS`, `INLAND`). The distance is measured to the
coarse grid's sea cells, so it is right to within one of them (64 m). **The 5 km is a guess.** No source gives a range, and real gulls go farther:
the yellow-legged gull follows the rivers inland and feeds 18–25 km from its colony
([LIPU, 2007](https://www.lipu.it/oldsite_images/pdf/LIPU-Documento-Gabbiano-reale.pdf)). The game
stops them at 5 km so that they say the sea is near.

## How they fly

Each band follows a leader nobody sees as such: it circles a spot within 15 m of the middle of the old
homes (a gull's, of the player), 32–55 m out at 15–21 m/s for the swifts and 18–45 m out at 8–11 m/s
for the gulls. Real screaming parties average 20.9 m/s, from 11.9 to 31.1
([Henningsson et al., 2010](https://doi.org/10.1111/j.1600-048X.2009.04850.x)). The leader sees the
ground and the roofs within 14 m of where its turn takes it over the next 3 s (`SEES`). It flies 2–20 m
over the highest of the first 1.2 s (a gull 6–24 m), dipping to the lowest every 11 s, and climbs in
time for what comes after, at up to 20 m/s before a steep hillside: seeing only 1.2 s ahead and climbing
at 10 m/s, bands flew into the slopes of the steepest villages.

The leader moves in ticks of 1/30 s of sim time and keeps its last 64 in a trail. Every bird of the
band flies that trail up to 0.6 s later, in its own lane 0.6 m from the next, so a band weaves as one
and no bird ever jumps. They hang still while the game is paused. A band sets out 240–290 m from the
player, its trail already flown, (a gull 210–250 m), on the one of eight sides drawn whose ground
is nearest the player's height, since a bird high over or far under them shows from farther off; so it is first drawn out of view. One no longer wanted climbs away and
is let go once it is out of view at its height (`SHOWS`). A jump across the map leaves every bird behind at once.

Measured over 100 s of flight an hour before sunset on 10 June (Node, 2027-01-01): over Sarzana the
swifts fly 12.4 m over the highest roof within 14 m at the median and 33.1 m at the 99th percentile,
over Pontremoli 13.3 and 30.8 m. Now and then one passes beside a tower taller than it. Five or more
are in view 62% of the time over Sarzana and 40% over Pontremoli; it goes from 40 to 62% with the draws.
Over 30 s at each of the 234 stone cores they fly over, none went under the ground or into a house, and
none of the 8,800 swifts there, nor of 2,000 gulls at 104 places by the coast, was first drawn where the view, however turned, could show it.

## How they look

A kind is one draw call, a pool of one low-poly shape:

- a swift 0.5 m across, sooty all over, a little over its real 0.38 m and its wings twice as broad, so
  that it reads as a bird. On foot 99% of them draw 4–8 texels wide. A bird leans into a turn and noses
  up a climb by a third of what they ask (`LEAN`): at the whole of it one swift in ten showed the view
  its edge, a texel or two;
- a gull at its real 1.3 m (`GULL_SPAN`), up to 21 texels wide on foot, white with grey wings and black
  tips. At a swift's 4–8 texels it read as litter on the sand.

Their material is the smoke's program, so they add none, drawn over the smoke and the leaves
(`DRAW_ORDER.birds`). It covers the colour behind it, writes no depth and marks its texels with the
ground cover's alpha (`COVER_ALPHA`), so the post pass draws no outline and no rain splash on a bird.
Like the smoke, a bird never turns to a ghost ([See-through cut](render-cut.md)).

Swifts beat their wings in bursts, 1.5 beats a second where a real one beats 8–9
([Henningsson et al., 2008](https://doi.org/10.1242/jeb.012146)), and gulls 1.2: a texel that changed
faster than 3 times a second would pass WCAG 2.3.1's flash limit. The lanes keep a band from crossing one
texel again and again: in those 100 s a fourth bird within a second crossed 422 of the 390,000 texels
crossed over Sarzana and 111 of the 304,000 over Pontremoli. Under reduced motion the wings are held still and the birds
fly on, as the leaves still fall and the cars still drive.

## Cost

- **GPU** (2027-01-01, headless Edge on a desktop GPU, High at 1920×1080, the machine under load; the
  same paused frame drawn with the birds shown and hidden in turns, 24 rounds of 20 frames each way,
  each frame timed alone): 22 swifts in view over Sarzana, of 54 in the air, add 0.004 ms to a frame of
  0.724 ms (the middle half of the rounds −0.003 to 0.007), two gulls at Marinella 0.005 ms to one of 0.715 (0.001–0.009). The
  limit set for them was 0.05 ms. The program count stays at 27.
- **CPU** (Node, the same day, 6,000 frames): an evening's three bands take 0.007 ms of a frame at the median
  and 0.036 on average, the gulls 0.002 and 0.007. The
  old homes and the sea's distance are gathered with the rest of Ambient life, at most every 4 m.
  Off, the birds are neither gathered nor flown.
