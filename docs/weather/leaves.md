# The woods' leaves

The deciduous trees wear the game's day (`src/sim/sky/leaves.ts`): fresh green after leaf-out,
summer green, the robinia in flower in May and the chestnut in June, the autumn colours coming down
the slopes, then bare, or (half the oaks) holding last year's dead leaves. Each frame the sky host writes the day's fronts
into the tree shader's uniforms (`applySeason`, `src/render/sky/season.ts`), and each tree's shader
works out its look from its own phase, so no chunk is built again as the days pass, and a clock
moved in the dev menu turns the woods at once. `pnpm playtest shots --date` starts the game on
another day ([Tools for parts and maps](../map/tools.md)).

## Leaf-out

**Leaf-out** (half the leaves unfolded) comes the first day from the spring equinox (day 80 of the
year, a floor that never binds at Lunigiana's latitude) when the daily-mean normal at the tree's
height reaches 13.5 °C on the coast, 2.8 °C less for each km up (`LEAF_OUT`), and then each kind's
lag (`LAG`): the beech and the hop-hornbeam none, the chestnut and the rest of the broadleaf (ash,
cherry, maple, hazel) 6 days, the robinia 9, the oaks 16 (between the downy oak's 9, after the
hop-hornbeam, and the Turkey oak's 23, two weeks after the other oaks; half each); the alder and
the riparian kinds green first, the alder 6 days before the beech, the poplar 5 and the willow 15. At the
shipped map's latitude the beech is in leaf from
day 102 of the year (12 April) at sea level, 113 at 500 m, 123 at 1000 m and 135 at 1500 m: about
2.2 days later per 100 m. For 21 days after (`FRESH`) its new leaves are lighter and yellower
(`FRESH_LEAF`), darkening to the summer's.

## Flowering

Two kinds flower (`FLOWERING`). The robinia's full flowering (half its flowers open) comes 21 days
after its leaf-out: day 132 (12 May) on the coast, 141 at 400 m, 153 at 1000 m. The chestnut's
comes 49 days after its own: day 157 (6 June) on the coast, 166 at 400 m, 178 at 1000 m. Each
crown flowers face by face, each face 12 days (`BLOSSOM`): the robinia's white racemes
(`robiniaBlossom`), the first 6 days before full flowering and the last 6 after, and the
chestnut's cream catkins (`blossom`), 9 days either side. The rest of the broadleaf, the
hop-hornbeam and the alder show no flowers.

A face in flower keeps its leaves and has its flowers stippled over them, so a crown never looks cut from
cream stone: one tassel to each 0.25 m across the face and 0.31 m down it, half as wide and 0.85 as
long as that cell, anywhere in it (`TASSEL`, design values), 42.5% of the face (42–43% of the flowering
faces' texels at Mezzana and in the wood at (−1300, 8700) on 10 June). They are drawn with Surface
detail off too, and sway with their leaves
([how](../architecture/render-surface.md#flowers-on-the-crowns)).

## Colouring

**Colouring** (half the leaves coloured) comes 23 days before the leaf fall (`COLOURING`), every
kind at every height: day 299 (26 October) at sea level, 293 at 500 m, 287 at 1000 m and 281 at
1500 m; the hop-hornbeam colours and falls 13 days after the rest (`AUTUMN_LAG`). A crown turns
face by face over the 20 days round it, from 10 days before to 10 after (`TURNING`), each face to
its kind's autumn colour (`AUTUMN` in `src/render/sky/season.ts`): the chestnut's, the rest of the
broadleaf's and the hop-hornbeam's yellow-brown, the beech's copper, the oaks' brown, the poplar's
and the robinia's yellow, the willow's yellow-green (`autumnBroadleaf` … `autumnWillow`, design
values). The alder drops its leaves green: its crown never turns, and its falling leaves wear its
summer colour.

## Leaf fall

**Leaf fall** (half the leaves down) comes on day 285 + 2.3 × the September–November mean normal
at the tree's height (`FALL`), then its kind's lag (`AUTUMN_LAG`): every kind but the
hop-hornbeam is bare from day 322 (18 November) at sea level, 316 at 500 m, 310 at 1000 m and 304
at 1500 m, about 1.2 days earlier per 100 m, and the hop-hornbeam 13 days later, from day 335
(1 December) at sea level.

## Fronts

Leaf-out and flowering climb the slopes and the colouring and leaf fall come down them, so on any
day each is a front at one height, moving so many metres a day (`seasonOn`, worked out once a day
from the normals; a front not yet started stands far below the sea). A tree met a front `(front's
height − its height) ÷ the front's pace − its draw` days ago (`since`): the shader's comparison and
the sight lines' (`leavesOf`) are the same sum.

## Each tree its own day

A tree meets every front up to 6 days early or late, by its seed's draw (`DRAW`), so a wood greens
and goes bare tree by tree rather than at a line; each tree's leaf-out and leaf fall are crisp, on
its day. It meets them at its phase height: its height, 150 m more on a face turned full north and
as much less on one turned south (`ASPECT`), so a north face greens later and colours earlier
(`TreeSite.phase`, `src/render/tree-species.ts`).

## The look

Each deciduous variant's model holds its bare tree, its trunk and forked branches in the wood's
brown and its twigs in their grey-brown (`bareCrown`), inside its leafy crown
(`src/render/tree-models.ts`): out of leaf the shader shrinks the leaves away, its shadow's too, and
in leaf the twigs, which would show between the [leaf
clumps](../architecture/render-trees.md#crowns-in-leaf-clumps). Out of leaf half the oaks
(`MARCESCENT`, by each tree's seed: the downy oak holds its dead leaves through the winter, the
Turkey oak mostly sheds them) keep a crown in their tan (`oakDead`) and the rest go bare. A
broadleaf wood's floor shows its leaf litter (`litter`), a mixed wood's half of it and the rest
their evergreen undergrowth, while the chestnut at the cell's phase height is out of leaf, with no
draw; the cell's phase height takes its own 4 m cell's height and facing, a tree's the 20 m square
round it (the terrain's `litter` attribute, one float a vertex: `litterOf` in
`src/render/sky/season.ts`). Conifers and pines keep their needles, and olives and holm oaks their
leaves: a holm oak stands on the chestnut's crowns with no bare tree in them, in its own dark green
(`holmOak`). The rest of the broadleaf, the oaks, the hop-hornbeam, the robinia and the alder stand
on the chestnut's models too, bare tree and all, each in its own summer colour (`SUMMER_COLOUR` in
`src/render/sky/season.ts`) with its own days and its own outline, the chestnut's crown narrowed in
the shader at its top or its base (`FORM`): the oak spreads over a narrow base, the hop-hornbeam is
an egg, the alder a cone, the robinia a fan. They add no model and no draw call. A tree out of leaf
hides nothing from the see-through cut's sight line; an oak's dead leaves still do.

## Snow on the crowns

Snow clings to every crown's sides at half the share it settles on flat ground (`CANOPY_SNOW`), on
the leaves and a bare tree's twigs (the `canopy` weight), not on the trunk and branches, so a snowy
wood is flecked white, conifers included. Each crown takes the snow line as the ground under it does
([Aspect and slope](ground.md#the-ground-wetness-snow-and-meltwater)): at its own height, lower by the
season's snow aspect for each unit of its ground's normal that points north (`snowAspect`, the
`uSnowAspect` uniform; the north part of its 20 m square's normal, `TreeSite.north`, which rides in
its instance colour), so on a south face under the
line a crown stays green while one at the same height on a north face is white, as the floors under
them are. An olive takes the level line.

## Heavy snow

**Heavy snow** bows an evergreen's crown (a conifer's, a pine's, an olive's, a holm oak's): its
tips drop up to a tenth of the crown's height at its reach, less toward its axis by the square of
the distance, as far as its base stands over the snow line at its face, all of it 300 m over
(`HEAVY`, design values), its shadow too. A deciduous crown, in leaf or bare, stands as it is.

## A summer drought

**A summer drought** browns the crowns in leaf. The woods are dry by the lowest the catchments'
soil store has run this season ([water.md](../water/flow.md#the-rivers-flow-1)): not at all while that low
holds 5.88% of its 78 mm capacity or more, all the way at 3.93% and under (`DROUGHT` and
`drynessOf` in `src/sim/water/flow.ts`). Under 30 years of the game's own weather the store's
June–September low dips under 5.88% in two summers, the driest to 3.93%; its June–September median
is 40%, so a usual summer browns nothing. Scorched leaves do not green again, so the browning
holds through a shower (a 2 mm one on the driest store leaves it where it was): the low is
kept in `Rivers.low`, following the soil down and never up, and starts again from the soil from
1 December to 1 May. The browning eases in over the three weeks from 1 May, holds to 10 November
and eases out over the three weeks after (`DRY_WINDOW`, design values), so no midnight steps it
(under 0.002 an hour). The autumn's colours take each crown over as they reach it, the lowlands
from 24 October (a face turns within ten days of its crown's day, a few more by its draw, so by
10 November), the heights a week or ten days earlier: a browned wood passes to them browned, not
green. Each crown fades toward a dry olive-brown (`drought`, a
design value) by the dryness times its tree's exposure (`exposureOf` in
`src/render/tree-species.ts`, held in its season code): all of it at 200 m and under, none at
1000 m and over (`LOW`); in a wood all of it on a face whose normal points half south or more (a
30° slope turned due south, `SOUTH`) and a third on level ground and north faces (`SHELTERED`);
out of the woods all of it at its height. An olive or a holm oak, made for dry summers, shows a
third of it wherever it stands (`SHELTERED`); a poplar or a willow drinks from its stream or the
valley floor's ground water: none, and so, as an approximation, for the few on Cesena's hills and in
its towns. The drought tints the fresh and summer green and an evergreen's needles; the blossom and
the autumn colours stand over it, and an alder, which never turns, stays browned to its fall.

## The site shapes

A tree's ground and the trees round it shape its crown (`src/render/tree-shape.ts`, read by `siteAt`
in `src/render/tree-species.ts`, so a tree looks the same from any tile; a mirror reads its tree's
site and leans the mirrored way). On ground steeper than 30% (its 20 m square's rise over run) it
leans downhill, the more the steeper, all of its 4° (`LEAN` in `src/render/trees.ts`) from 100%
(`STEEP`). Near the treeline, from 1450 m, past the top of the beech's belt, to 1650 m (`HIGH`), and
on a crest, its 20 m square's middle standing 2 m to 6 m over the ground round it (`CREST`: the
square's four corners over the twelve round them), its crown stands flatter and wider, at the most
35% lower and 25% wider (`FLATTEN`), its tree's height kept, and leans downwind of the tramontana,
toward the south-west (`DOWNWIND`), by as much. A wood's living tree whose neighbours within 14 m
(`EDGE`) leave open half its round or more stands at the wood's edge and leans 4° out to the middle
of the gap; a snag, a tree out of the woods and one with no neighbour at all do not. The leans add
to the seed's (up to 4° its own way) and the total holds within 4°; the sight lines' crowns
(`inCrown`) take the same shapes. An olive takes none. On tiles 0_0, by Monzone, and −2_4 70–79% of
the trees lean downhill, 19–25% stand flatter (1–5% flattest) and 1.4–2.3% lean out of an edge; no
tree there stands over 1450 m.

## The wind

**The wind** bends the crowns, from 2 m/s at the focus (`windAt` there, one wind for every tree).
Each vertex moves by its height in the crown (the models' `bend` weight: 0 up to the crown's base,
1 at its top; the stem and an old tree's forks are broken there, so no face of the wood under the
crown reaches up into it), so a crown shears and the trunk under it stays: its top 0.03 m for each
m/s over 2, up to 0.6 m from 22 m/s (`SWAY`, design values), twice that at a gust's peak in a full
crosswind. A windy day's 11 m/s on low ground bends a top 0.27 m; the 27.5 m/s on exposed crests
the whole 0.6 m. An evergreen (a conifer, a pine, an olive, a holm oak) bends half as far, a bare
deciduous tree's branches half as far again (`BENDS`, design values); a marcescent oak in its dead
leaves bends as in leaf, and a snag, a dead stem with nothing to catch the wind, stands still. Each
vertex moves in whole texels of its own along the screen's right, the settled pixel look, and the
crowns lean downwind on the screen by half the amplitude in a full crosswind (`LEAN`). The gusts,
two sines (the second turning 296 times for the first's 162, `GUST_TURNS`), roll downwind as a
front the wind carries at its own speed: their phase runs with each tree's place along the wind,
the first gust's wavelength 40 m, and the sky host carries the front's phase on as the wind blows
(`rollGusts`). So a gust crosses the woods as fast as the wind and comes round at a tree every
40 m over the wind's speed: 10 s in a 4 m/s breeze, 3.6 s in a windy day's 11 m/s on low ground,
1.5 s in its 27.5 m/s on exposed crests. Each tree meets it up to 0.6 rad of the first gust early
or late (about 3.8 m of the front, `GUST_FRONT`, design values), so neighbours are not in step. As
the wind turns, the front swings round the player, not round the map's origin: the tree where the
player stands keeps the wind's pace, and those on screen drift from it by at most 2.5 rad/s for
each 100 m from it as a breeze turns about at sunrise or sunset (turned round the origin, a tree
11 km from it would race through 170 rad/s and flicker). The shadows and the sight lines keep each
crown's rest pose.

## The sound

The wind and the rain sound in the crowns in leaf: round the ears, each 32 m block's share of woods
times the share of its woods' trees that wear leaves that day (`leavesAt` in `src/audio/places.ts`),
each tree of the kind, on the days and with the dead leaves it is drawn with (`treeSeason` in
`src/render/tree-species.ts`), a snag left out. So a chestnut wood stops rustling in winter, a
holm-oak or a pine wood does not, half an oak wood rustles on in its dead leaves, and a beech wood
greens to the ear on its own days. A block's trees are counted once a day, where the ears first
need it (about 0.1 ms).

## Falling leaves

**Falling leaves** (the graphics switch Ambient life, on from Medium;
[architecture.md](../architecture.md), `DrawEffects`): within 40 m of the player each tree of a kind
that drops its leaves (`SEASONAL`) gives them off from its colouring day, the 23 days `COLOURING`
puts before its fall as its own draw meets them (`since` on `season.colour`), to its fall day,
rising straight from 0.015 a second to 0.1, and a marcescent oak in its dead leaves a tenth of
that mean from its fall to its leaf-out (`leafRate` in `src/render/ambient-life/leaves.ts`); each
m/s of wind adds a quarter more at the peak of a gust rolling down the wind, of the crowns' first
gust's length and pace (40 m) but not in step with it. Each falls in its crown's autumn colour,
or the oaks' tan (`oakDead`), drifting at 0.6 of the wind, and lies 3 s on the ground where it
comes down; one the wind carries out of view, 90 m from the player, shrinks away in the air. The
floor's litter is the woods' own (`litter`): the leaves gather in no pile. Conifers, pines,
olives, holm oaks and snags give off none.

## The fit

The constants rest on MeteoSwiss's phenology network, 1991–2020 (CC BY 4.0), each number checked
again from its station files: 138 stations' beech leaf-out (101.8 days + 2.22 a 100 m), the chestnut
6 days behind it (the median of 1,081 station-years, 1991–2025), the daily-mean normal at leaf-out
falling 2.4–2.9 °C a km of height, and beech's leaf fall 0.93 ± 0.21 days earlier a 100 m (1.22
south of the Alps). The leaf-fall rule is a design value between them: 1.2 days a 100 m, and at 300
m 14 November against the 9 November of Ticino's beech and the 8 November of its chestnut
(1991–2025), where the game's autumn runs about 1 °C warmer. Slovenia's network (2.6 days a 100 m
for the first leaves, 1.9 for the leaves' colouring, Čufar et al. 2012), the Pyrenees' (Dantec et
al. 2014) and the Western Carpathians' (2.21 in spring, Škvareninová et al. 2024) bound the
gradients; a downy-oak and hop-hornbeam wood on the Slovenian karst (Gričar et al. 2020) and Kulfan
et al. (2018: the Turkey oak about two weeks after the other oaks) the oaks' lag, and the same wood
the hop-hornbeam's colouring 13 days after the downy oak's (six trees of each in one year, a weak
figure). The robinia greens 9 days after the beech (the Swiss median of 1,297 station-years,
1991–2020) and drops its leaves with it (1 day before, 1,157 station-years); the alder greens 6
days before the beech (the median of 33,523 station-years of the German weather service's annual
reporters, 1991–2020, CC BY 4.0), and no network holds its fall. The colouring and the flowering
rest on MeteoSwiss's station files (1991–2020, stations with 10 years or more):
colouring 23.2 days before the leaf fall for Ticino's beech (205 station-years; 21.9 over all 3,161
Swiss ones, the chestnut's 17.2–20.6), with no height trend, and the game's colouring within each
fit's spread of its stations at every height they stand at: the beech's 290.8 − 1.09 days a 100 m
(133 stations, 9.1 days, 200–1440 m) and the chestnut's 290.7 − 0.04 (41 stations, 7.4 days,
200–1000 m); the chestnut's full flowering 49 days after its leaf-out (Ticino's median, 198
station-years), within 10.5 days of its fit, 160.2 + 2.07 days a 100 m (41 stations, 200–1000 m;
`src/sim/sky/__tests__/leaves.test.ts`); the robinia's 21 days after its leaf-out (the Swiss
median, 1,182 station-years), its first flowers 15 days after it (1,172). The fresh green, the blossom's and the autumn's colours,
the turning's and the blossom's days by face and the draw are design values. No open Italian series
pairs these dates with height.
