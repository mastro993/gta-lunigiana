# Water: how it looks

## The level

Each river and stream is drawn as a ribbon over its whole bed (twice `Water.bed`), with a darker
channel 0.45 of the water's width down the middle of the 8 m ones and wider, laid on its bed. Each
vertex carries its `stage` and its `flow` (the way down and the mean speed per unit); the water
shader lifts it by `stage` × q^0.547, the uniform `uRiverStage`, so the surface stands where the
sim's is, and the terrain above it hides it: in a spate the water spreads over the gravel. Each
vertex also carries how far its bed lies under the sea's level (`held`, `heldBySea`), and it rises
at least that far, so a river meets the sea at 0 m as the sim has it, its streaks slower by the same
share.

## Lakes, the sea and river polygons

**Lakes, the sea and river polygons** (`render/water.ts`): a quad over each cell of the area (its
centre inside, as the land cover paints it), its corners on the cell's nodes. A river polygon's
lie on the bed of its nearest waterway with that reach's `stage`, `flow` and `held`, so the shader
lifts them as it lifts the ribbon, to where `waterAt` has the level (0.05 m over the bed, over the
ribbon and a wide river's deep channel, so where the area's water half covers a quad of them it
stays under); a lake's lie at its level and the sea's 0.05 m over it, as a river polygon's lies
over its bed, each carrying how deep the water stands over its node (`still`), which lifts
nothing. So the Magra's polygon, held up to the sea at its mouth, meets the sea flush at the 98
nodes they share: drawn at 0 m, the sea stood 0.05 m under it, and from the sea's side the view
saw the floor through the step, a line of light and dark dashes along the mouth. A river's
ribbon leaves out each quad their water covers whole, and one reaching the sea runs on under its
edge. The terrain above the level hides the water, so the shore is where they meet. Past the
map's edge the edge cells' water goes on over the apron at their nodes' depth, so the sea runs on
192 m beyond the play area over the edge's sea floor (10.0 m deep at x −9072 on the coast test
region's south edge); past the apron the screen shows the clear colour, dark forest green, and
the minimap and the full map their background, the same green, where the sea would go on (the
user's choice, 2026-11-17).

## Finding a node's reach

**Finding a node's reach** (`riverNodes` in `render/water.ts`): a node of a river polygon asks only
the reaches that can be its nearest. A chunk first keeps, of all the polygon's, those no farther
from its middle than the nearest there plus twice its half diagonal, then each square of 8 × 8
nodes keeps, of those, the ones near it by the same rule. A reach left out is farther from every
node there than the one nearest the middle, so the water drawn is that of a search of them all, a
tie too, to the bit. The Magra's and the Vara's polygon has 2,302 reaches, and a search of them
all at every node made a chunk beside the Magra overrun the stream's 4 ms a frame alone. Measured
on 2026-12-26 in Node in a 4-core Linux container, on top of the lookup by bands and squares,
`poolWater` alone over 331 of the 1,333 chunks a river polygon's outline crosses (the median of 5
builds each, the two builds taking turns): the median chunk 1.7 → 0.9 ms, the 95th percentile 4.9
→ 2.2, the slowest 7.7 → 3.8, all of them 0.71 → 0.37 s, and 40 → 0 of them over 4 ms. Whole
frames gain less, as a chunk builds more than its water
([architecture.md](../architecture/render-schedule.md)).

## The colour

The water's own colour (and the darker channel's) shows from 0.05 m of mean depth and fully from 0.7
m; shallower, it is the limestone pebbles seen through it, tinted 0.6 of the way to the water's
green (TUNED by eye), so an ankle-deep torrent reads as wet gravel with the current on it and a
spate as a river. A lake darkens to the deep water's colour from 0.7 m deep to 2.5 m (TUNED by eye).
The sea, in its shallows' colour (`PALETTE.seaShallow`, measured a few metres out), darkens to the
deep sea's (`seaDeep`, measured 7–8 m deep) from 0 to 6 m deep, and foams (`foam`) wherever it is
under 0.3 m deep and nowhere deeper: a crisp band along the waterline, stair-stepped as the game's
pixels are, within the cells it crosses (the user's choice, 2026-11-17, over a soft edge fading from
0.15 m).

## The estuary

River water the sea holds up takes the sea's colours by its depth, as far as the sea holds it (each
vertex's `sea`, the sea's own 1: `seaShare` in `render/sky/water-shader.ts`), so the Magra's mouth
reads as one water with the sea (the user's choice, 2026-11-17). The share grows smoothly with how
far the bed lies under the sea, none to 0.5 m and whole from 1.2 m (TUNED by eye and to the retired
coast test region's beds): it follows the bed down a reach, so no seam crosses the river where its
bed sinks under the sea, and the plain's ditches, their beds 0.07–0.50 m under the sea for
kilometres inland (the Fossa Maestra, the Fosso Acque Medie and the Fosso della Casina among them),
keep the river's look whole down to the sea; the Parmignola, its bed 0.2–1.2 m under the sea for its
last 1.4 km, takes up to 0.98 of it, 0.93 at its mouth. A river polygon takes it as its own waterway
does there (the reach of its piece whose bed lies deepest, the one that runs on to the sea), not by
the nearest reach as its level does: a stream joining it would split its water where its reach comes
nearest, as the Fosso Acque Medie's did the Magra's by Fiumaretta, a straight edge across the
estuary. The Magra's polygon takes the whole of it but within 128 m of the retired coast test
region's north edge, where its bed rises to 1.0 m under the sea (0.80 there). Held river water never
foams: the foam is the surf on the sea's own shore.

## The current

Streaks 1.6 m long and 0.3 m wide carried downstream at the water's speed (`uRiverSpeed` = q^0.453),
two phases 2 s apart dissolving into each other cell by cell; 2 % of them show on a still lake, up to
30 % at 3 m/s and over (TUNED by eye). The sea's own water shows none in any wind: it does not run,
and at 2 % its streaks read as rain on a clear day. River water the sea holds up keeps them, the
Magra's mouth too: the shader tells the two apart as the foam does, by the river's lift. The sea's
own vertices lift nothing, while every river vertex rises by its reach's stage whenever the rivers
carry water, which they always do, held up by the sea or not: a node of the Magra's polygon where a
stream joins it takes the sea's look from the polygon's own course but its lift from the stream.

## The swell

The sea rolls along the wind in bands, each wave a lighter crest with a darker trough of the same
width right ahead of it (`render/sky/swell.ts`, TUNED by eye, 2027-01-01). The waves are 4.4 m apart
and roll at 2.6 m/s, as waves that long do in deep water. They rise and die in groups that travel at
half that speed, so each crest is at least 12 times as long as it is wide, tapers at both ends and
lies staggered from its neighbours. The crests run across the wind on a heading that swings slowly
over the sea, over some 42 m, up to 20° either side of square to it (9 in 10 within 9°), as a wind
sea's do: all parallel, they read as slashes wherever the wind blows along the screen.

- **Strength.** It goes by the sea-level wind, √(wind / 12 m/s), whole from 12 m/s and none in still
  air. A whole crest is 0.5 lighter than the sea's colour and its trough 0.3 darker, each up to
  0.66 m wide: in a gale the bands cover some 13 % of the sea, in a breeze of 1.5 m/s some 8 %, a
  third as strong.
- **Turning.** The swell turns after the wind at 0.011 rad/s at most, 30° in 48 s, round the point
  the view is centred on, as the trees' gusts do, so the waves under the player roll on at their
  pace. Once it is over 30° off the wind, it dies down over 8 s and a new one rises on the wind in
  8 more. The breeze takes about a minute to turn about at sunrise and sunset, so the swell fades
  twice on the way, some 37 s in all. It lands whole on the wind when the clock jumps.
- **Flicker.** A texel changes its step at most 3 times a second, out to the widest view's corners
  (72 m at 16:9) and while the swell turns. Under `prefers-reduced-motion` the swell holds still, at
  the wind's strength and on its own heading, until the wind is over 30° off it and a new one fades
  in on the wind.
- **Where.** It shades the sea's colour before the foam covers it, so the foam keeps its band, and it
  reaches river water by its share of the sea's look ([The estuary](#the-estuary)): whole at the
  Magra's mouth, under the current's streaks. Lakes and the rivers upstream have none.

It costs 0.03 ms of GPU time on a frame of open sea (1920×1080 and 3840×2160, Radeon RX 9070 XT,
rounds with and without it in turn, 2027-01-01).

## The sparkle

**The sparkle** (the graphics settings' Shine, Medium and up;
[architecture.md](../architecture/render-surface.md#surface-weather)): rivers, lakes and the sea glint where the
sun, the moon, a street lamp or a headlight mirrors in them toward the camera, in two hard
steps. Each 0.25 m square tilts its face by a hash fixed in the world, so the glint is scattered
texels rather than one disc. The tilt re-rolls at most 3 times a second, each square at its own
moment, so the water twinkles without flashing, and it holds still in the pause and under
reduced motion. A low sun sparkles only from beyond the water or beside it, never from behind
the camera, so a turn of the view can take it away; a high summer sun sparkles from every side.

## The mirror

**The mirror** (the graphics settings' Reflections, High and Ultra;
[architecture.md](../architecture/render-post.md#post-pass)): banks, bridges, houses, trees and
boats mirror in rivers, lakes and the sea by 0.4 of the water's colour (`MIRROR` in
`render/sky/water-shader.ts`, TUNED by eye), where the frame shows what the water's reflected ray
meets: the post pass climbs the screen from each water texel until the ray passes behind what is
drawn there. The foam, the current's streaks and the rain's rings mirror nothing, as they break the
surface, and a [wake](#wakes-and-splashes) less than a third as much. What the frame does not show
mirrors nothing, so the water keeps its own colour under the sky and under what stands past the
screen's top edge, the mirror fading over the 16 texels below that edge. The water at the screen's
sides mirrors in full.

## Wakes and splashes

Whatever moves through the water leaves a wake on it, at every graphics preset (`render/wakes.ts`):
a vehicle with at least 0.15 m of water over its wheels' ground, and a person or an animal swimming,
while it moves faster than 0.5 m/s both over the ground and through the water. So nothing trails one
standing still, held against a current or carried along by it. The wake is two arms of pale foam
that run outward at 0.34 of its speed through the water, 1.4 m/s at most, which opens a V of 19°
either side as a ship's does, with churned water between them; the current carries it, and it thins
to nothing in 2.2–3.2 s. A vehicle going into water 0.3 m deep or more faster than 4 m/s, its fall
included, throws up one splash where it enters, the more the faster, up to 12 m/s: drops that fly up
and fall back and a ring of foam running outward. One rocking on the surface throws no second: it
must have been out of the water for 1 s. The foam hides 0.7 of the water under it, and so 0.7 of its
mirror: read off the game's own frame behind a swimmer off Marinella, the water mirrors 0.40 beside
the wake and 0.12 under it (2027-01-01).

## Swimmers

A person swimming crawls (two frames, a stroke every 1.25 s), floating with its feet 0.66 of its
height under the surface, so the water reaches its shoulders; an animal paddles with its trunk half
under; the down and the dead float (a person 0.15 m under the surface, an animal by half its flank).
Nothing floats under the bed, the ground at grade the water lies on (`atGradeY`): a swimmer's
footing hangs in the water, and where the water under a deck is deep the deck is the level nearest
it, so floating over the ground on its footing's level drew a cat swimming under the pier off Bocca
di Magra on the deck. Wading, a body stands on the bed and the surface hides its legs. The player's
x-ray shows no silhouette while he is in the water.
