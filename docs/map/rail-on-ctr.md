# The rail on the CTR

Right after the rail is extracted, before anything reads the roads, `conflate.ts` moves OSM's
running line onto the CTR's surveyed track centrelines (`rail-match.ts`, `rail-smooth.ts`,
`rail-crossings.ts`, `rail-spans.ts`), adds the tracks only the CTR has (`rail-extra.ts`) and cuts
the pieces where tracks meet (`rail-graph.ts`).

## Gragnola from the CTR

OSM draws the station's loop on the east track and the line crossing over to the west one, its south
switch 233 m north of the CTR's. The CTR (two tracks 4.3–5.0 m apart through the station, joined at
y 2957 and 3353), the AGEA 2022 orthophoto (two tracks side by side down to y ≈ 2965, a maintenance
vehicle on the stub) and RFI's working (every train that crosses no other uses track 2) agree
instead: the straight east track is the through track 2, the west track by the building is loop
track 1, leaving the line at both ends, and the stub joins the loop. `LAYOUT` in `conflate.ts` takes
the CTR's layout: it drops OSM's loop ways 1156620650 and 1156620651, keeps the west track (`23D19
VLI#0.0`) out of the line's matching, and swaps node ids between the tracks: the stop with
`railway:track_ref=1` (13949046317) and the Via Castel dell'Aquila crossing node of track 1
(1541571998) go to the loop, their track-2 partners on OSM's loop (10756127162, 10756127166) to the
line.

## Matching

Each OSM chain is sampled every 2 m. A CTR track is a candidate for a sample within 8 m whose
heading agrees within 20°, beside it (at most 0.5 m past one of its ends: where the survey stops,
OSM's track runs on alone); samples inside tunnels match nothing. A Viterbi pass picks the cheapest
sequence: a match costs its distance, a sample with no match 6, a change of CTR track 30 (across a
gap too), ties going to the earlier track in sheet, record and part order. A CTR track belongs to
the OSM track nearest it (`OWN` in `conflate.ts`): a sample may match it only where no other chain's
track lies more than 1 m nearer its foot (at a switch the two meet, so both match there). Aulla's
track 5, which no 2019 sheet maps, matched the CTR's yard track 419182734 beside it, OSM's own 0.3 m
off it, for 58 m up to 5.9 m away, which dragged the whole track 5.9 m east, 8 m off its island
platform.

## Matched runs

**Matched runs** follow the CTR's track as a curve (`smoothTrack` in `rail-smooth.ts`): a smoothing
spline fitted to the track's vertices, its ends held, simplified to 0.05 m. The CTR draws a bend
with a vertex every 12–21 m turning 2–5.5°, and on those vertices the track, the rails drawn on it
and a train's cars turned at each. The curve lies at most 0.5 m off them, inside the survey's 1:2000
accuracy, and turns about 3° at most at a vertex, what the map's 0.1 m grid leaves, but at a switch
([the corners
left](limits-terrain-roads-rail.md#the-rail-is-the-ctrs-where-the-ctr-maps-it-and-osm-disagrees-at-gragnola)).
Every OSM vertex with an id gets one position, which the roads, the water and the stops sharing that
id take too: its foot on the CTR track, or for a level-crossing node the point where the rail
crosses its road, slid along the road by less than half the road segment (the build throws
otherwise). A road that only ends on the rail (the node every road holding it has first or last)
keeps ending on it, at the moved rail's point nearest its end, within the same half-segment bound
(`slideCrossing` in `rail-crossings.ts`, issue #20): the driveway 1455968336 at Santo Stefano di
Magra ends on the Pontremolese, which the CTR moves short of its last segment, and the build stopped
there, where the rail no longer crossed it; a road through the rail that no longer crosses it still
throws.

The build prints each level crossing's slide along its road.

## Unmatched runs

**Unmatched runs** between two matched ones (five of the six tunnels, the 190 m north of the Terma
tunnel the CTR leaves out, the 912 m from where the sheets stop north of Gragnola, at y 3727, to
23D03's track by Gassano, s 12513–13425, and the 1,780 m from Gassano's 23D02 track to 23D01's by
Rometta, s 14774–16554, which no 2019 sheet maps): OSM's vertices move by the displacement
interpolated between the matched ends, then a smoothing spline replaces them. Resampled every 5 m,
it keeps the run's ends and, through anchor points 5 and 10 m into the CTR tracks, their headings;
where it bends tighter than 320 m it is solved again with those bends weighted up (30 rounds at
most). OSM draws the curved tunnels with few vertices: a 16° bend at the Terma tunnel's north
portal, and the Aiola tunnel straight though the CTR enters it at 26° and leaves it at 51°.
Smoothed, both tunnels lie mostly inside the CTR's tunnel bed (`AFE` `Sede` 054), where OSM's lines
lie mostly outside it. Towards a chain end (the Galleria del Lupacino's 1,325 m from its west portal
by Pieve San Lorenzo to the outline at x 6700, inside the bore) no survey says where the track
bends, so OSM's line keeps its shape, moved as its last matched sample (1.6–1.7 m), its end on the
outline: a spline there bent a 20° kink 6 m off OSM in a test with no CTR at all. But a corner of it
that turns more than 3° (`RAIL_ROUNDING` in `rail-smooth.ts`: about what a smooth curve's vertex
turns on the map's grid; OSM draws the Pontremolese's bends in corners of 3–6° 15–30 m apart, and up
to 11.4° in the Lucca–Aulla line's tunnel 140772193) is rounded through OSM's vertices where the
curve bows at most 1.5 m (its `off`, within OSM's own accuracy) off its segments (`roundCorners` in
`round-corners.ts`). A free vertex within 10 m (`near`) of a sharper corner beside it sets no
heading: it slides onto the curve through the others, by at most 1.5 m, and its roads, water and
stops follow it (the Pontremolese's bridge 842172344, 4.3 m on from an 11.4° corner at 687047721,
took the whole turn in its 4.3 m, a bend of 107.4/108.1 m over 20 m). Where the curve through a
corner's neighbours would bow more than 1.5 m off a segment, the corner takes an arc inside it
instead, the widest up to 500 m (`radius`) whose middle passes the corner within 1.5 m and that uses
at most half of either straight, and the corner node slides onto it (`roundThrough`): the twin
tunnels north of Aulla turned 9° at 946219202 and 3810624666 between straights of 143–257 m, bends
of under 130 m over 20 m left at a point. Plain OSM vertices on an arc may then fall to the
short-segment pruning ([No short segments](#no-short-segments)), as they carried only the drawing.

## Bends of OSM's own vertices under 205 m are eased

**Bends of OSM's own vertices under 205 m are eased** (`easeBends` in `rail-smooth.ts`, `EASE.below`, after the gaps are smoothed and
before the corners are rounded): OSM draws the Pontremolese's tunnel north of Pontremoli (ways 54568012 and 417863136, which
no survey maps) in bends of 172.6 m at (−22093, 24411) and 190.8 m at (−22111, 24626) over 40 m chords, the lines' check
being 200 m (the build eases what lies under 205 m, so none lands on it). Where such a bend lies among vertices no survey guides (the CTR's and those holding an id another line placed
stay), the stretch round it, 250 m either side or up to the nearest vertex the survey holds, is replaced by `smoothGap`'s
spline at 215 m with a fit 100 times as stiff (`fit` 10⁻²: the plain fit spread the bend to 230 m but lay 2.9 m off OSM, this
one 0.6 m), and left as OSM drew it where the spline would stray more than 1.5 m
(`RAIL_ROUNDING.off`): a 20° kink between 500 m straights stays for `roundCorners`' arc.

## Bridges keep what they span

**Bridges keep what they span** (`rail-spans.ts`): moving a bridge sideways by d slides each
crossing along it by d·cot θ. A river or road that was under a bridge stays under it, and the
bridge reaches past it as far as the cells the at-grade track beyond cannot take: a wide stream's
protected bed (w ≥ 4 m: w/2 + 1 m), a main road's core (motorway to tertiary, whose rank beats
the rail's, [Writing profiles into the grid](profiles-grades.md#writing-profiles-into-the-grid): w/2 + 2.3 m), and the
core of any other road at grade a pass cores (unclassified to track; not a path or steps, which no
pass cores, nor a bridge or a tunnel, which write no cell): under the deck the rail's approach core
yields to it, so it holds its level lowered under the deck there, each plus a cell's diagonal (5.7
m, the farthest a corner of a cell the track runs through lies off it); past the end of a deck
that spans a wide stream the stream's bed yields to the approach on a one-cell apron (the
grid-claims bullet on `wetOf` in [Profiles: grade limits and the grid](profiles-grades.md)). A bridge end that falls
short slides along the track: OSM ended the Aulella bridge 261445433's north end 3.1 m inside the
river, and the track beyond hung 8.2 m over the river's carve. Other roads than the main ones
count, as OSM ends the Genova–Pisa's two bridges over the Magra (111752512, 237352920) 3.7 m past
the farm track 205932342 under their west ends, whose core held the first cell of the track beyond
at its level under the deck, and the track stood metres over the ground there
(`rail.map-test.ts`).
A bridge end the play area's outline cuts stays where it is, as a cut has no id and nothing of the
track lies past it in play (`keepSpans`): the coast part's mask cuts the Genova–Pisa's bridge
86258969 5.9 m from its end, where the SP2's road passes under it at (−6689, −11443), and the
bridge spans the road up to the outline (issue #21).

## The CTR's bridges

Where the CTR maps the ballast on a bridge (`AFE` `Sede` 063) and OSM draws the track at grade, the
piece is cut at the polygon's edges (vertices `afe:<way>:<n>`; a stretch under 2 m joins its
neighbour) and the stretch inside is a bridge: over the Fosso di Rubiana the track had hung 12 m
over the stream at grade. A stream under one runs under the bridge: only 797861191 and 797865913
still cross at-grade track, each sharing a culvert vertex with it (797865758 keeps OSM's own, now on
a CTR bridge). A level crossing inside such a polygon stops the build (none is). A bridge reaches
past what it spans as OSM's do (`spanned` in `rail-spans.ts`): where the track crosses a wide stream
or a main road under a CTR bridge, a rectangle about the crossing joins the polygons, reaching the
line's half width and its margin across it either way, and as much along it past where the track
leaves that width, twice it at most (`squaresWhere`): the CTR's 6.7 m bridge over the Canale di
Campiglia by Gassano, its stream crossing 1.3 m from the east end, left the track past that end 1.2
m over the stream's protected bed.

## Over an underpass's mouth

**Over an underpass's mouth** (`underpasses` in `rail-spans.ts`): where the track crosses a
drivable road's tunnel within reach of one of its mouths, a rectangle about the crossing joins the
CTR's bridge polygons, reaching the road's core half width plus a cell's diagonal (w/2 + 2.3 m +
5.7 m) across its centreline either way, so the track is a bridge there: at grade, the track's own
cells (rank 2 beats a residential road's 3) and its bed held the mouth's grid nodes at the rail's
level. Along the tunnel it reaches as much past where the track leaves that width, so a track farther
from the mouth stays at grade: reaching twice the width along it for every track, the rectangle about
a siding over Sarzana's subway (309041252) cut the main track 17 m on into a bridge, the ground
beside it fell into the subway's stairs and the island platform lost 24 m of its length. Over the residential underpass 698940836 at s 6324.6 the CTR's track runs 1.8 m south of
OSM's: OSM's had buried both its mouths 5.1–5.5 m under the bank, the CTR's only the south one,
5.4 m, so a car drove in at the open north mouth, met the bank and was thrown about 80 m up. Both
that tunnel and the track underpass 696231810 now open at both mouths at their floors' level
(`map/__tests__/rail.map-test.ts`). A path's or steps' tunnel too, since the path pass
profiles it (issue #19): its bore holds its mouths' first 5.7 m at its floor ahead of every claim
(`mouths` in `path-pass.ts`), but its approaches yield to the rail's core, so only that hold is in
the way: the track crossing it within a cell's diagonal of one of its mouths (an end no other piece
of the bore goes on from) gets the rectangle. The 9.8 m path tunnel 375205228 dips under the
Genova–Pisa's bank east of the Magra 2.7 and 3.2 m from its two tracks, which stood 1.8 and 1.1 m
over that hold and its drain's water (377807385) on their bed (`channel.map-test.ts`); they now
pass over it on bridges. Cesena's Sottopasso Cervese (22868207) and Equi
Terme's footway underpass (1133296350) pass under the track 7.2 and 8.0 m from their mouths, and
Aulla Lunigiana's subway (1387000572) 6.4 m from an inner joint, where its ramps go on: none. Taken
within the road's core and a cell's diagonal of either end, as a drivable road's are, those three
got bridges too, and the decks' ground, lowered under their slabs, left one of Aulla Lunigiana's
platforms without its name board and lamps.

## A vertex a road shares with a rail bridge is the road's own

**A vertex a road shares with a rail bridge is the road's own** (`underRail` in `rail-crossings.ts`): OSM's bridge 695968769
(three nodes, layer 1) at Villafranca-Bagnone shares its middle vertex with the service road 1164836137, which runs on the
ground under it (the 2023 orthophoto shows the track on its embankment over the road, beside the Torrente Bagnone). The road
took the rail's level there, a bump of 8 m in its profile (120.2, 128.5 and 122.7 m: 0.0 m under the deck), and the build
made a level crossing of it, a box on a bridge (crossing 13, its panel and stop lines over a carriageway at the rail's own
level). The roads at grade holding such a vertex now keep it between them under another id (`under:<id>`), and the rail
shares none: the road passes under the deck, 9.7 m under it (118.8 m at the vertex under the rail's 128.5 m), and keeps the clearance an underpass has. A road bridge or tunnel holding it joins
the deck, and it stays shared.

## A road OSM lays under the track

**A road OSM lays under the track** (`underRail` in `rail-crossings.ts`, before the conflation):
a road on a lower `layer` than at-grade track it crosses with no node in common runs under it in a
tunnel, though OSM tags none, and is then an underpass like any other. One does: the farm track
205932314, 17.7 m at layer −1 under the Genova–Pisa's bank east of the Magra, which the build drew
across both tracks at grade between their vertices, with no level crossing.

## A road OSM draws too near the track

**A road OSM draws too near the track** (`moveOffTrack` in `road-off-track.ts`, in `readSources`
once the roads' widths, the platforms and the conflated rail are final, before the buildings are
cut by the roads and before any profile: the ground then follows the moved line). Each traffic
road's lanes (`laneOffset` either side, sampled every 0.5 m along each segment) that come within
2.8 m (`RAIL_CLEAR`) of at-grade running track (the pieces on a line, not a loop or siding;
`onLine` in `railway.ts` gives `layRailway`'s answer from the vertices) move away from the nearest
track point, square to the track, by the shortfall to 3.0 m (`MARGIN` 0.2 m: the shipped
coordinates are rounded to 0.1 m), both ends of the segment by its greatest shortfall; a vertex
two roads share moves with both, whatever the other's class (a path, track or private road
holding the vertex follows it: the graph and the profile chains join by the vertex, so a road left
at the old spot would split its node; up to 8 rounds; the clearance rule's throw guards what is
left). What the clearance rule and the graph leave alone
stays: paths, tracks and private roads (never moved on their own); a lane on a platform; a lane over 2 m (`LEVELS`) above or
under the track's ground on the DTM (a bridge over a cutting); a level crossing's box (15 m
from its nodes, on its road or within its verges) and a road meeting the rail, at a node or
across it over a tunnel or under a bridge, within 15 m of the meeting (its vertices there stay);
and the tip of a dead end within 2.8 m of the track, which the graph drops. A bridge or tunnel
is checked only within 2 m of its ends (`RAMP`), where the deck has not climbed a level; there its
end vertex alone moves. Plan data cannot tell which of those the profile leaves low: three
bridge ends whose lanes the clearance rule passes (it sees the deck 2 m or more above the track)
move too, 81523377, 85857553 and 169450417 ([The railway in the map](railway.md)). The build prints the roads it moves as
`offTrack`: the OSM id, how far the farthest vertex went and where it stood.

## No short segments

A vertex no other line or piece shares (OSM's other vertices only carried its drawing) is dropped
where it lies under 2 m from a kept neighbour, unless that moves the line more than 0.25 m: then the
vertex the line strays farthest from stays, and the others where it still strays. On the
0.1 m grid a short segment's heading is noise: a 9.4° turn on a 0.54 m segment at (−1055.4, 917.8),
±6–7° zig-zags on 1.1 m segments at the Ugliancaldo tunnel's west portal. A rail segment under 2 m
is left only between two shared vertices.

## A way's end at another's switch

A way that leaves another at a switch node, which the other way's chain placed on its own CTR track
first, ends at that node, not at the foot of its end on its own CTR track, where the node lies under
1 m off that track as surveyed (the residual the build allows), and the track's vertices under 2 m
from the node go: the CTR draws Pieve San Lorenzo's yard siding 621942965 from 0.9 m beside the
loop's switch, and the foot hung a 0.9 m stub past it. Farther apart (2.0 m at
the yard's east end, where the CTR draws the tracks parallel to the switch) the line keeps to its
CTR track and joins the node.

## The build checks

**The build checks** that every shared id survives and that the shipped (rounded) line keeps to
the surveyed track on the matched at-grade and bridge samples: it throws at a median of 0.2 m, a
p90 of 0.5 m or a maximum of 1 m (`RESIDUAL` in `conflate.ts`; the largest is on Pieve San
Lorenzo's yard siding 621942965, whose end the build takes to the loop's switch 0.9 m off its CTR
track, [A way's end at another's switch](#a-ways-end-at-anothers-switch)), and prints both figures per piece. It also checks the CTR's level-crossing polygons
(`AGE` `0122`): each holds a crossing node, and no node within 10 m of one lies outside it (the
six road nodes lie inside it) ([The railway in the map](railway.md)).

## The build's report

`rail-report.ts` prints and summarises what the conflation did (`printRail`, `railSummary`, called
from `build-map.ts`). The build prints one line per running piece (its length, the metres matched
to the CTR, OSM's offset and the shipped residual, each as median / p90 / max), one per track only
the CTR has (its length, the metres of it on bridges, its ends, the survey record and the roads it
crosses, or "left out: OSM maps its rails gone") and one per platform or walkway (area, width, the
share between tracks, the clearance from a track). The summary carries the same figures as
`railOnCtr` (pieces, CTR-only tracks, offset and residual, the level crossings' slide, the bridge
ends slid, the culverts, the at-grade track cut into the CTR's bridges, the streams' dead ends cut
back, the rail bed's lowered and raised terrain) and `railway` (lines, stations, level-crossing
boxes, and the roads whose verge was pulled in off the running track).

## The tracks only the CTR has

**The tracks only the CTR has** are drawn and driven by no train: an end within 1 m of another
track, heading along it within 20°, joins it at a switch vertex both share (`ctr:<line>:<end>`;
where the track already has a vertex there, that one: Gragnola's stub ends on one of the loop's
own, and a second vertex beside it drew the loop at double width). Bridges come from the `AFE`
bridge polygons (`Sede` 063); the tunnel polygons already cut the CTR's lines. A road a track
crosses at grade shares a vertex with it: the road's own (not its end, on no other rail) within
3 m, as Gragnola's track-1 node 0.44 m off, or a new one. Their ids are the surveys' (`surveyId`
in `survey-ids.ts`, negative and unique across the sheets' sections, as the CTR buildings' are),
of the local number sheet × 10⁵ + 9 × 10⁴ + 10 × record + part of their first line: numbered
from the sheet alone, 24C11's tracks by Aulla would share 23D11's. A
track lying along a way OSM maps with its rails gone (`railway=abandoned` or `razed`) is left out:
80% or more of its length within 2 m of one (`GONE`, `alongGone` in `rail-extra.ts`, the ways
from `extractGoneRail`), as OSM's newer survey says the rails were taken up after the 2019 CTR.
Rometta's 23D01 VLI#0.0, a 70 m stub ending 6.5 m from the SP72's level crossing, lies 90% within
2 m of way 1252090894, the only CTR-only track along such a way in every extract; the build log
prints `ctr 23D01 VLI#0.0 left out: OSM maps its rails gone`. Which are loops and which sidings
follows from the topology
([The railway in the map](railway.md)):

| Track | Kind | Length | From the CTR |
|---|---|---|---|
| Gragnola, track 1 by the building, crossing Via Castel dell'Aquila | loop | 404.4 m | 23D19 VLI#0, 23D11 VLI#1 |
| Gragnola, the stub south of it, its north end on the loop | siding | 183.6 m | 23D11 VLI#2, 23D19 VLI#1 |
| Monzone, the old yard siding west of the station, its east end 3.9 m short of the line | siding | 277.7 m (49.3 m on the Lucido bridge) | 23D36 VLI#0, 23D35 VLI#0 |
| Equi Terme, the disused second track, west of the walkway to the island platform | siding | 142.3 m | 23D29 VLI#3 |
| Equi Terme, the second track east of the walkway | siding | 162.6 m | 23D29 VLI#2 |
| Equi Terme, the yard sidings, one joined to the other | siding | 173.7 m, 124.5 m | 23D29 VLI#0, #1 |
| Pieve San Lorenzo, the yard's southernmost track, both ends free | siding | 93.8 m | 23D15 VLI#6 |
| a stub on Rometta's sheet, both ends free | siding | 14.6 m | 23C08 VLI#0 |

## Tracks meet only at piece ends

**Tracks meet only at piece ends** (`splitAtJunctions` in `rail-graph.ts`):
last, every piece is cut at each inner vertex another track shares by id (a switch, two tracks
crossing), keeping its way's id, so `Rail.id` is not unique. The running track, already cut at the
CTR's bridges and over the underpasses, is cut at the switches of Gragnola's and Pieve San
Lorenzo's loops, and at Aulla's switches, Gragnola's loop cut in two at the stub's switch.

## CTR rail

**CTR rail** (`ctr-rail.ts`): the same CTR's railway layers, in the 12 sheets the line crosses
(23D01–03, 23D11, 23D15, 23D19, 23D27–30, 23D35, 23D36). The rail the map draws stands on these
track centrelines, and the tracks only the CTR has come from them ([The rail on the CTR](rail-on-ctr.md)).
- `VLI` code `0117`: one centreline per track, switches not drawn (a diverging track ends
  beside the through track), none inside tunnels. `ctr-rail.ts` chains them into tracks: two ends
  within 1.0 m whose headings run on within 10° join, nearest first, at their midpoint (the
  Monzone siding's ends at the 23D35/23D36 edge lie 0.465 m apart). Three collinear gaps stay
  open: 3.5 m between the two parts of one 23D27 line at (−1355, 1436), 3.3 m between the two
  parts of 23D02's at (−2701, 4671), and 8.3 m under the road bridge at (2350, 982). The lines are
  cut out of the `AFE` tunnel polygons (the 23D30 line runs 52 m into the Ugliancaldo tunnel) and
  clipped to the play area. No 2019 sheet maps the line from y 3725 north of Gragnola
  to 23D03 by Gassano, nor from Gassano to 23D01 by Rometta ([The rail on the CTR](rail-on-ctr.md)).

  | Where | Tracks, m |
  |---|---|
  | Gragnola, y 2930–3380 (1 035 m) | the east through track (447 of a 2 486 m track from (−1355, 1438) to y 3725, where the sheets stop mapping), the west loop (404), the stub to the south beside the loop (184) |
  | Monzone, x −830 to −380 (887 m) | the line (610 of 1 888 m from the Aiola tunnel to the Terma tunnel), the siding west of the station (278) |
  | Equi Terme, x 1700–2100 (1 001 m) | the line (398 of 1 625 m from the Onda tunnel to the road bridge), the second track in two pieces (142 and 163, apart at x 1868–1901 in front of the building), two yard sidings (124, 174) |
  | Pieve San Lorenzo, x 4664–5391 (1 900 m) | the line (791, from the Ugliancaldo tunnel's east portal to the Galleria del Lupacino's west portal), five station and yard tracks (393, 245, 224, 99, 54) and the siding only the CTR has (94) |
  | Gassano, x −3322 to −2083 (1 172 m) | the line by Fivizzano-Gassano's station (278 and 649, the two parts of 23D02's one record), and 245 east of the 169 m tunnel |
  | Rometta, x −5300 to −5008 (300 m) | the line to the west edge |
  | open line (4 980 m) | the rest of the first three stations' tracks (2 038, 1 279 and 1 228 m), 52 m at y 1383–1434 north of the Terma tunnel, 182 m between the Aiola and Onda tunnels, 201 m from the road bridge to the Ugliancaldo tunnel |

- `AFE` code `0140`, the ballast bed (codebook: "sede di trasporto su ferro"), by `Sede`: 060
  at grade (52 polygons in the 12 sheets, 50 of them in the play area), 063 on bridges (`Livello`
  102; 31, 30 of them in the play area; the track on them is a bridge, [The rail on the CTR](rail-on-ctr.md)), 054 in tunnels (9, all in the play area), 061 at the level
  crossings (6, 5 in the play area).
- `AGE` code `0141`, station platforms (codebook: "marciapiede di stazione ferroviaria"): 9, all
  in the play area, 2 each at Gragnola and Monzone, one at Equi Terme, 3 at Pieve San Lorenzo and
  one at Gassano. The map's platforms and walkways are cut from them ([The railway in the map](railway.md)).
- `AGE` code `0122`, the level-crossing areas: 6, 5 of them in the play area, one on each road
  crossing (Via Riolo, Viale 20 Settembre, Via Castel dell'Aquila over both tracks, Via Nuova, and
  the old SS445 by Gassano, road 689527853). No platform reaches into one, and the build checks
  that each holds a level-crossing node and that no node near one lies outside it ([The rail on the CTR](rail-on-ctr.md)).

The build keeps the platforms and level-crossing areas whose centroid lies in the play area,
whole, as it keeps buildings (`heldInPlay` in `play-area.ts`, OSM's platforms too): the rail and
roads are cut at the outline, so a level crossing beyond it would hold no level-crossing node
(the build threw) and a platform would stand by the stub of rail the outline leaves.

The codebook ("Tavola dei contenuti … 1:2000, livello 4.2", November 2011) gives `0140` and
`0141` in its text; its code table for `0117` and `0122` is in fonts that do not extract, so
those two are read from the geometry (the `0117` lines follow OSM's rail within 0.7 m at the
median; the `0122` polygons sit on OSM's level-crossing nodes).
