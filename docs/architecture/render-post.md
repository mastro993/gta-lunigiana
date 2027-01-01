# Rendering: post pass and bloom

## Post pass

The post pass (`pipeline.ts`) runs once per low-resolution texel, into a target of the scene
target's size, not once per device pixel: at a scale of 4 (a 1080p screen, a phone) that is 16
times fewer runs. Its output is stored in 32-bit floats, which hold every value it computes
exactly, so the frame is the one a single pass per device pixel drew; a browser that cannot
render to 32-bit floats gets HalfFloat. The present pass then reads the texel under each device
pixel, adds the bloom ([Bloom](#bloom)), applies the limit and converts to sRGB, and writes an
alpha of 1: the scene target's alpha holds the mirror share, and the canvas has none.

The water's mirror comes first (water reflections, a graphics switch at High and Ultra;
`reflections.ts`), so the outlines and the depth effects then mark a water texel as any other:

### The mirror share

**The mirror share** is the scene target's alpha. three's opaque materials write 1, and the
water variant writes 1 less how much it mirrors after three's `opaque_fragment`: 0.4, none where
the sea foams or on the current's streaks and the rain's rings ([water.md](../water/look.md)).
An opaque material of the actor variant (a person, an animal, a vehicle, a train, and the blood
pools, crossing arms and blast debris that share their material) writes 2, for the rain
splashes (below), which the mirror reads as no share, and the ground cover 16 (`COVER_ALPHA`),
which the outlines and the splashes leave; smoke or rain blended over it lowers it, and a blend
under 0.9 still reads over 2.5.
Smoke, rain or the x-ray blended over the water raise the alpha, so less mirrors under them;
the lamp beams add their light and leave it (their blending adds to the colour only), as the
water under a beam in the air still mirrors. The clear colour's alpha is 1.

### Wet paving

**Wet paving** (the roads, and the terrain where it draws a square, a car park, a platform or an
industrial yard: `paved` in `COVER_LOOK`, up to a [ragged border](render-world.md#ragged-borders)) mirrors
too: people, cars, house fronts, lit windows and lanterns. Off the snow and
where it lies flat, a puddle mirrors 0.45 and the film of water round it up to 0.16, by the
wetness (`ROAD_MIRROR`). It writes 1 plus a sixteenth of its share (`PAVED_MARK`, under 1.03125),
where the water writes under 1, so the splashes still fall on it; dry paving keeps the 1 and
mirrors nothing. What blends over a texel draws its alpha toward 1, so rain, snow, smoke, a tyre
mark or a blob shadow fades the road's share and never turns it into the water's.

### The ray

**The ray** is the view's direction reflected about the texel's normal from depth (below). The
camera is orthographic, so on level water the reflected ray climbs straight up the texel's
screen column at 30°, and its depth grows by 1/√3 of a texel's metres a texel: a wall 10 m
behind the water mirrors in the texel 10 m of screen below the point the ray meets, 5.8 m up the
wall. A ray that would run down the screen mirrors nothing.

### The march

**The march** starts from the water's surface, not its drawn depth: the water is a decal
(`render/geometry`), pulled one depth slope toward the camera by its polygon offset, so from its
drawn depth every mirror would land 1.5 texels high on a wall. From its surface the water's own
neighbour up the screen, drawn as near, stands in front of the ray, so the march begins a texel
on. It takes a texel a step along the screen, at most 256 of the 270-texel picture it was tuned on
and `PixelView.tuned` times as many in a taller one (`mirrorReach`: 512 at 540 texels tall, 32 m
on foot in both), and stops at the target's edge (stepping over whole depth blocks where it can:
below). The mirror fades over the ray's last 16 such texels (32 at 540) before it would leave the
target.
The first texel whose drawn surface stands in front of the ray by under 3 m is what the water
mirrors, as the scene drew it (before the outlines and the atmosphere), mixed in by the mirror
share. A wall closes on a level ray by about 0.08–0.12 m a texel, so it is never stepped over.
A ray passing under a bridge's deck goes behind the deck's drawn front first, so the deck
mirrors from its lower edge on the screen: in the deck test (`DECK_SLAB`, 0.9 m, at every zoom)
a few texels below where the ray meets the underside. 1.5 m mirrors the decks as well as
3 m does. A surface further in front is something nearer the camera that the ray passes behind.

### The depth blocks

**The depth blocks** (`BLOCKS_FRAGMENT`; `drawBlocks` in `pipeline.ts`) spare the march most of its
depth reads, as over open water almost no ray meets anything. With the switch on, a pass between
the scene and the post pass writes the nearest and the farthest depth of each block into one 32-bit
float target: the low blocks, 2 × 4 texels, and over their rows the tall ones, 2 × 32. A ray at a
block's first row steps over all its rows where the whole block lies behind it, or over 3 m in
front of it: no texel there can be a hit, so the frame is the one a texel a step draws. It tries the
tall block first, then the low one, then its texel: low blocks bring a ray to a tall one's first row
in few reads, and tall ones take it over the open sea. A browser that cannot render to 32-bit floats
writes none, and a driver that finds the target incomplete cannot: it stays the 0 it is made with,
and every ray marches a texel a step.

**The pass reads nothing in its vertex stage.** Until 2026-12-30 it sampled the target's alpha
there, to write no block where little water was in view. A vertex stage that reads what the scene
pass drew waits for all of it, which cost every frame about 0.2 ms on an M5 Pro, water or none, more
than the blocks saved ([Measured](render-gpu-light-water.md#depth-blocks)). Writing every block costs
about 0.02 ms there.

### The ray's column, exact where it reads a texel

A ray drifts a little to a side, level water's too, as its depths round. Over blocks its column is
only told near enough: the stride times the steps since its last texel, with 0.25 texel to spare
on either side (`BLOCK.drift`), more than the march's roundings can part from it on a target under
4,096 texels wide: 0.09 at most over 256 steps, and 0.22 over the tallest picture's march (675
texels, 640 steps). A ray that may cross into the block beside reads that one too, and one that
may cross past it marches a texel a step. Before the ray reads a texel it adds the steps it owes one
by one, as the march does: added once, multiplied, they round otherwise, and the ray can meet the
texel a column away ([Measured](render-gpu-light-water.md#depth-blocks)).

### The skip leaves room for a GPU's own rounding

A driver may reorder sums, so each addition of a step owed passes through an XOR with a 0 the shader
compiler cannot know (`plus`), which keeps it an addition. A block is stepped over only with 1 cm to
spare past the hit test (`BLOCK.slack`): with every sum and product of the march and of the skip 3
floats off the worst way, at every depth to the camera's far plane (3,000 m), no block that holds a
hit is stepped over (`reflections.test.ts`; 2 mm falls short there).

### What it cannot mirror

Only what the frame shows. A ray that meets nothing on screen leaves the water as drawn (the sky is
never on screen, and the water's own colour already holds its light); a point hidden behind
something nearer, such as a deck's underside, mirrors as the surface drawn over it. The mirror fades
over the ray's last 16 steps before it would leave the target, by the top or by the side it climbs
toward, so what scrolls off the screen leaves the water gradually. Level water's ray climbs its own
column, so only the top fades it: what it meets leaves by a side together with the water, and the
water at the screen's sides mirrors in full.

### The margin

**The margin** does not grow for it: a bigger target changes the projection's rounding and flips
shadow edges (below), and a ray reads up to 512 texels at 540 texels tall, far past any margin the
target could keep, so the mirror fades at the target's edge instead.

### Outlines and depth effects

The outlines darken a texel whose nearest neighbour on any side lies over 1 m deeper
(`uOutlineMetres`, ×0.45), except a ground cover texel (alpha over 2.5, `COVER_ALPHA`), whose
tufts stand on the ground ([Ground cover](render-ground-cover.md)); the depth effects and the splashes still
read the edge there as before. The depth effects (`depth-effects.ts`) come next, each behind a
graphics switch that is a `uniform bool` of the pass, so a switch compiles nothing and an effect
that is off taps no texture:

- **Normals from depth**: under the orthographic camera a texel's neighbour lies one texel along
  the camera's right (or up) and its depth difference behind it, so a face whose depth slopes sx
  and sy per texel has the normal `right · sx + up · sy + back · texel`. Each axis's slope comes
  from the side whose two texels predict the texel's depth best (their second difference): flat
  shading makes each face one plane, so at a crease or an outline the slope stays on the texel's
  own face. The spec's nearer neighbour picked the flatter face at a crease whichever the texel
  was on.
- **Ambient occlusion** (High and Ultra): 16 fixed points over the face, two rings of 8 round its
  normal (0.5 m out at 50°, 1 m at 30°, the outer turned half a step), each projected onto the
  texel grid with the camera's axes. A point is hidden where the depth drawn there lies 0.05 m
  (plus half the texel's slopes) to 1 m in front of it; past 1 m it is something nearer the camera,
  not what shades the texel. A hidden share of 15% darkens the texel to 0.82, of 35% to 0.66. No
  noise: the points lie in the face's own frame, so a texel's shade depends only on the world round
  it, which the snapped camera keeps still as the view scrolls.
- **Edge highlights** (Medium, High and Ultra): a texel brightens ×1.35 where a neighbour across
  no outline has a face turned more than 28° away (cosine 0.88) and lies behind the texel's plane (a
  convex crease), and the texel's own face turns more toward the camera, up and right than the
  neighbour's: one texel on the lit side of a roof's hip or ridge, an eave, a wall's corner, the
  same side all along a slanted crease. A texel the outlines darkened stays dark.
- **Their reads**: they fetch whole texels (`texelFetch`), apart from the outlines' `depthAt`. Read
  through it, the compiler rearranged the outlines' arithmetic and one texel at Monzone flipped its
  outline with both effects off.
- **The margin**: the scene's target reaches past the screen on each side by the texel the
  sub-texel scroll consumes, plus the farthest texel the effects that are on read at the nearest
  zoom (16 texels/m at 540 texels tall): 3 with edge highlights (a neighbour's slopes), 16 with
  ambient occlusion (its 1 m), 25 with the bloom ([Bloom](#bloom)). With all three off it stays 1:
  whole texels on both sides keep each texel's world point, but a bigger target changes the
  projection's rounding, and at a 9-texel margin shadow edges flipped (Monzone at noon: 1,830
  texels, 30 of them past 1/255). A switch's change resizes the targets on the next frame.

### Rain splashes

The rain splashes (`splashes.ts`, Weather detail Low and High) come after the depth effects, behind
their own `uniform bool`, with no geometry:

- **Where**: a texel of alpha 1, or up to 1.03125 (wet paving that mirrors), whose face turns up (its normal from depth has an up part of 0.8
  or more, about 37° of slope) and that the outlines left: ground, roads, roofs and decks, not
  walls, and a roof's edge stays a line. A water texel that mirrors (alpha 0.6 to 1, 1 less its
  mirror share) is skipped, as the water draws its own rain rings ([water.md](../water/look.md)); its
  rings, foam and streaks mirror nothing, so a splash can land on them and comes and goes with a
  ring. An actor (alpha 2) is skipped: a moving roof would carry its texels through the world's
  cells and re-roll them every frame. So are the blood pools, crossing arms and blast debris,
  which share the actors' material, and the ground cover (alpha 16), whose tips sway through the
  world's cells.
- **Which**: the texel's world point (exact from the depth: the camera is orthographic) falls in a
  cell of 0.25 m. An integer hash of the cell and the tick (pcg3d, the same on every GPU) splashes a
  share of the cells: 2% at 10 mm/h of rain at the focus, growing as the rate's square root, at
  most 5%. The cell is the world's, so a splash stays where it fell as the view scrolls.
- **When**: the tick is the water sparkle's phase (`advanceSparkle`, 3 a second of sim time, [Surface
  weather](render-surface.md#surface-weather)) plus the cell's own offset, so a texel turns on or off at most 3
  times a second (WCAG 2.3.1), and the splashes hold still under reduced motion and while paused.
- **How**: a splash lifts its texel 1.8 times, and at least to the sky's light on a white face, so
  it shows on a dark road as on a pale roof, at night too (the exposure lifts it with the rest),
  and more under a lamp.
- **Cost**: off, or with no rain, it taps nothing; the hash comes first, so only the cells that
  splash (at most 5%) read their slopes. Those read 2 texels each side, and the margin does not grow
  for them: at the target's edge the side outside it reads 0 and its slope loses to the side
  inside.

### The atmosphere

The atmosphere (`post.ts`) runs after the outlines, the depth effects and the splashes, so they fade into the fog
with what they mark: the orthographic camera makes each texel's world point exact from the depth
texture, so the fog is world-locked and costs no extra texture taps.

### Fog

The valley fog and the hill cloud of the sim's `fogLayers`. A point is veiled along 60 m of view ray
plus its depth past the focus plane, at most 0.6 at the focus plane, rising to 0.92 400 m deeper,
and thinned to 0.45 of itself within 6–50 m of the player, so the player and the road ahead stay
readable in the thickest fog. It is lit as a level face of albedo `PALETTE.fog`: the key light as it
falls on level ground through the clouds (a low sun only grazes its top), plus 0.8 of the sky and
0.2 of the ground's bounce.

### Haze

**Haze** from the rain and snow falling at the focus, more on ground deeper than the focus plane.

### Sun shafts

**Sun shafts** (a graphics switch, High and Ultra): a texel's fog path, the 16–240 m of view
ray its fog veil is taken along, is marched in a step per 15 m, 8 to 16 steps, each
step's world point tested against the key light's shadow map (`tShadow`, its depth texture, read
as three's basic shadow test does, a point outside the map lit) and weighted by its fog and the
fog between it and the eye. The share the key light cannot reach darkens the fog's colour by
three times the key light's share of it, at most half of each channel; lit fog keeps its colour.
The key light's share alone, as a level face takes it, changed Aulla's fog morning (2026-12-10,
seed 42) by at most 7/255 at 09:45: a low winter sun only grazes the fog. The map is cast from
at least 20° up ([Lights](render-sky.md#lights)), so a beam lines up with the shadow it leaves on the ground.
The sky host decides once a frame (`ShaftShadow`): the switch on, the shadow pass drawn and the
map made, else no march; a texel whose fog veils it under 0.2% skips it too. The matrix is the
key light's own, held by reference, since three works it out in the shadow pass after the sky
host's draw and before the post pass.

### Distance haze

**Distance haze** (a graphics switch, Medium, High and Ultra): ground deeper than the focus plane
fades toward the sky's colour (the hemisphere's sky light / π, as a white face takes it) by an
optical depth of 0.001 per metre past the plane. At the game's zoom a frame spans 30–54 m, so
only ground behind a crest lies far past the plane: the wood 500 m behind one takes 0.39 of the
sky's colour, ground 1 km behind 0.63, and a town's frame changes by under 5%. Texels with
nothing drawn keep the clear colour, and the see-through cut's rock is hazed as deep as the
circle's centre ([See-through cut](render-cut.md)).

### Exposure

**Exposure**, then two grades: an overcast or rainy sky's flat light takes colour out (up to 0.4
overcast and 0.2 in rain), and at night dark texels move toward a scotopic blue (tint 0.66, 0.9,
1.6 at weight 0.8). Both spare bright texels, so lamps, lit windows and what they light keep
their colour: the night's blue is gone by a luminance of 0.24 on screen, as a lamplit wall is seen
in colour (at 0.35, the first value, every wall and street under a lamp turned lilac).

### Golden hour

**Golden hour** (a graphics switch, Medium, High and Ultra): the graded colour times two tints
the sky host works out each frame (`goldenTint`) from the sun's elevation and the share of its
light the clouds let through. Warm (1.15, 1, 0.75) from 15° down to 1° under the horizon, at full
from 6° to 2°, over the whole frame; blue (0.86, 0.96, 1.2) from the horizon to 10° under, at
full from 3° to 6° under, sparing bright texels as the grades do, so lamps, lit windows and what
they light keep their colour at dusk. Each colour is scaled to a luminance of 1, so the tints move
the hue and never the brightness; both are exactly white with the sun over 15° or under 10°
below, and under a full overcast. They come on top of the low sun's own redder light, which every
preset draws.

### The limit

**The limit** (`LIMIT_GLSL`, in the present pass): a texel past full brightness in any channel is
scaled down whole, so it keeps its hue (at a night's exposure of 4 a lamp's pool would clip from
amber to pale lemon). It comes last, so a light an effect adds is limited with the rest.

At exposure 1, with no fog, haze or grade and with the distance haze, the golden hour and the bloom
off, every texel within full brightness is left exactly as it was, so the outlines, the texel
snapping and the integer upscale stay exact (`pipeline.test.ts`).

## Bloom

The bloom (a graphics switch, Medium, High and Ultra; `bloom.ts`) lets the light the limit would
dim away spill into the texels round it: lamps, lit windows, headlights, signal lamps, fire, blasts
and bolts glow. Its three draws run between the post pass and the present pass, and only while the
switch is on; `PixelView.compile` draws them once, so turning it on compiles nothing.

- **Bright pass, at ½**: each cell of 2 × 2 texels takes the mean of their light past full
  brightness, `c − limit(c)`, the part the limit would scale away, in the texel's own hue. At a
  clear noon only the signal lamps (their colour × 3) top full brightness: 6 texels at Monzone
  station at 270 texels tall (the train's tail lamp, red up to 2.3), none at Sarzana, Fosdinovo or
  the Magra's mouth. At sunset a few faces turned to the low sun top it too and glow faintly (Aulla
  at 16:15: 247 texels of 121,940 at 270 texels tall, red up to 1.13). At 23:00, 0.4–1% of the
  texels top it at Monzone station, Sarzana and Fosdinovo, most by under 0.5 (warm windows at 1.2,
  amber light at 1.05); a train's headlight reaches 3.5.
- **Blur, at ¼**: two draws of one program. The first halves the ½ grid along x (the mean of two
  cells) and blurs along x, the second does the same along y, into a grid of 4 × 4-texel cells. The
  blur is a Gaussian of σ 1 cell cut at 2 cells on the 270-texel picture it was tuned on, its
  weights summing to 1, so it moves the light and adds none. The cells stay 2 and 4 texels in a
  taller picture, and the blur grows so the glow keeps its metres (`bloomBlur`, uniforms set on a
  resize): its σ makes the glow's spread, with the cells' own, `PixelView.tuned` times the tuned
  one's, and its cut takes a lamp's light, on average over where it lies in its ¼ cell, as far as
  the tuned one did. At 540 texels tall that is σ 2.19 cells cut at 5.
- **Present**: each texel adds the ¼ grid's light, read bilinearly at the texel's centre, before the
  limit. One value per texel, so the glow steps texel by texel and never blurs inside one.
- **World-locked cells**: the ½ cells start on even world texels and the ¼ cells on multiples of
  4, not on the target's corner. `uBloomPhase` is the world texel of the target's corner mod 4,
  from the snapped camera (`sx − ⌊width / 2⌋`), so a lamp's glow keeps its shape as the view
  scrolls and as the margin changes.
- **Its reach** is 3 + 4 × the cut + 2 texels: a lit texel's light fills its own ¼ cell (up to 3
  texels on), the blur carries it the cut's cells of 4 texels on, and the bilinear read takes a
  cell's light up to 2 texels past its edge. That is 13 texels at 270 texels tall (1.63 m on
  foot), 17 at 360 and 384, 21 at 480 and 25 at 540 (1.56 m on foot); on average over the ¼ cell,
  1.5 texels less, within one 270-texel texel of the tuned glow's 1.44 m in every window. The margin
  grows to it while the bloom is on, so a lamp just off the screen still lights its edge.
