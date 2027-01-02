# Features: roads, rail, barriers, POIs

Modules: `features.ts`.

## Roads

OSM highway classes `motorway`, `trunk`, `primary`, `secondary`, `tertiary`, `unclassified`,
`residential`, `service`, `track`, `path` and `steps` (`ROAD_CLASSES` in `kinds.ts`, widest first),
plus the values folded into them. Each link folds into the class below and keeps its `oneway`:
`motorway_link` and `trunk_link` are `primary`, `primary_link` `secondary`, `secondary_link` and
`tertiary_link` `tertiary`. `living_street` is `residential`, `footway` and `pedestrian` are `path`
(and in Cesena `cycleway`). The Lucido valley holds one main road, the SR445 della Garfagnana
through Gragnola and Codiponte (OSM `primary`); its SP10 and SP59 are OSM `tertiary`. Fivizzano adds
the SS63 del Valico del Cerreto from Soliera through Fivizzano to Passo del Romito and the y 13000
edge (`primary`), the SR445 on through Casola and Pieve San Lorenzo (some of it `secondary`) and the
secondary SP52 di Magliano and SP67. Fosdinovo adds the SP72 from Caniparola up through Fosdinovo
and over Foce del Cucco toward Aulla (`primary`), the SP73 from Fosdinovo down to Castelpoggio and
out toward Gragnana (`primary`, then `secondary`), the SP57 by Ponzanello and the SP9 west from Foce
del Cucco (`secondary`). Aulla adds the first motorway, the A15 della Cisa, two oneway carriageways
down the Magra (`motorway`, its tunnels the Galleria Calcinara's and the Galleria Barbarasco's twin
bores) with the Aulla junction's ramps, the SS62 della Cisa up the Magra through Aulla, Terrarossa
and Barbarasco, the SS 665 Massese up the Taverone through Licciana Nardi and the SS63 on from
Soliera to Aulla. A highway way tagged `area=yes` is a square, not a road (a pedestrian square
becomes a `paved` area). A highway way tagged `railway=platform` is a platform OSM drew as a line
(Pieve San Lorenzo's two footways along its edge, ways 1442184593 and 1442184594), not a path beside
the track: it is skipped, and the platforms come from the CTR's outlines or OSM's platform areas
([The railway in the map](railway.md)). Other highway values are skipped.
The ways keep `oneway`, `bridge`, `tunnel`, `layer`, `maxheight` and private access, and a tunnel
through a house (`tunnel=building_passage`) is a `passage` too, which the game draws on under the
house with no bore or portal. A motorway, a `motorway_link` and a roundabout are oneway unless
tagged otherwise, as OSM implies (they are drawn in their direction of travel): a one-lane
roundabout untagged was a two-way road 3.5 m wide. A `motorway_link` or `trunk_link` is a `ramp`:
primary by class, but a motor road (`isMotorRoad` in `kinds.ts`) with its motorway or trunk road,
where nobody walks or parks and no Ape drives.
- A carriageway's width defaults by class (`ROADS` in `kinds.ts`). For the classes the valley
  lacks, the defaults are per carriageway, for the first part that maps each to measure on the
  orthophoto: motorway 11 m, trunk 8.5 m, primary 7 m, secondary 6.5 m. On these four a `lanes`
  tag gives the width instead: 3.5 m a lane, plus a 3 m hard shoulder on a motorway (the SR445's
  `lanes=2`: 7 m).
- Width, surface and name come from the surveys' road surfaces (`fitRoads` in `ctr.ts`, given
  every source's road surfaces and mapped areas as `readSurveys` merged them: the 2019 CTR's
  `AVI`, the old schema's `AV_a`, the DBT's carriageways, the road areas of its roads with no
  carriageway and its dirt tracks). Every 4 m along a drivable road (skipping 6 m at each end), a
  station on a surface measures the surface across the centreline. Stations with more than 10 m on
  either side (squares, car parks) are skipped. A road with at least half its stations, and three
  or more, on a surface takes the median width (clamped to 3–12 m) and asphalt or dirt by most
  stations. A surface in a tunnel (the 2019 CTR's `Sede` 054) is measured only by a road in a
  tunnel (not a building passage), at the stations where it lies under the road's line; that
  road's other stations measure the surfaces at grade, as the surveys map an underpass at grade
  under its bridge. Measured by any road, the A15's surface in the Galleria Barbarasco gave the
  SP di Tresana over it (OSM 85957072) 11 m, where its own surfaces give 6.8 m (issue #128). It
  takes the street name most stations share (the survey's upper-case toponym when it begins VIA,
  VIALE, PIAZZA, PIAZZALE, PIAZZETTA, VICOLO, LARGO or SALITA, cased like
  "Via Castel dell'Aquila", "Via XX Settembre", "Via Sant'Antonio", "Via del Prà" and
  "Via G.B. Natali": an article lower-case, elided or not, both sides of any other apostrophe
  title-cased, a final vowel and apostrophe the vowel with a grave accent, as the surveys' ASCII
  writes it, and dotted initials upper-case) when the same holds for its stations inside the area
  the surveys map, so a road that runs on into the unmapped mountains keeps the name of its
  village stretch (Via di Ugliancaldo). OSM names stay, and so do specific OSM surfaces
  (cobblestone, gravel). Roads no survey covers keep their class width (tertiary to steps: 6.5, 5,
  4.5, 3.5, 3, 1.5 and 2 m) or their `lanes` width (the SR445 on lucido, 7 m). The 2009 sheets'
  road surfaces give roads their width, and some their surface, but none a name (the "Strada
  comunale per Campo Cecina" 6.5 → 5.6 m),
  and where a road widens its profile's bench moves the terrain ([Writing profiles into the grid](profiles-grades.md#writing-profiles-into-the-grid)).
- Roads still unnamed take a street name from addresses (`nameFromAddresses` in `addresses.ts`). An
  address stands by its own road: each `addr:street` votes for the OSM road way whose vertex is
  nearest it within 100 m (`REACH`), over every part's extract with the ways whole, and the vote
  counts only where that way has a piece in play and none of its pieces is named, so an address by a
  road beyond the play area names nothing in it. The farthest right vote on Lunigiana is 32 m off;
  given to the nearest play-area road however far, a farm shop with `addr:street=SS63` (node
  7013677166) in the north-west notch, 48 m from the SS63, named the tertiary 693993316 "Via SS63"
  604 m off, and a Via Canepari address 14 m from a road beyond Fosdinovo's west edge named the
  service road 698929404, while OSM names the real Via Canepari 90 m north. A street is named as
  most of its addresses spell it, a capital first, and one whose name says no kind of street is a
  via ("Roma" reads Via Roma), but not one that does, a Piazza, a Strada, a Località or a Vicolo
  (`KINDS`); its spellings, whatever their capitals, vote as one street, so Cesena's one "Via del
  lavoro" names no way beside Via del Lavoro's 113. "Via " went before every name until then:
  Cesena's 70727028 read "Via Strada Provinciale Cervese", and Lunigiana's 124358089 took "Via via
  Nazionale" from the one address that spells it so. Each street goes to the way most of its
  addresses vote for, whose unnamed pieces take it, and the streets with more votes for their way
  name first, so a way two streets contest goes to the one with more: Cesena's 23562742 to Via
  Fiorenzuola's 19 votes, not to the 4 of Via Emilia Levante's addresses past the east edge, and its
  22950290 to Viale Guglielmo Marconi's 25, not Via Galileo Galilei's 4. Each way still unnamed then
  takes the street more than half of its votes name, where those are 2 or more, so a street drawn as
  several ways names each of them: Cesena's Via Fenili, two tertiary ways that meet at a node, names
  212164639 by the first rule and 1125634708 by this one, 8 of whose 9 votes are its. A way with one
  vote, or where no street holds more than half, stays unnamed. The houses' votes reach their
  driveways and a car park's aisles too, which take their street. A path or a flight of steps keeps
  OSM's name alone, since the HUD names a path by it: no street names a way people only walk.
  Sidewalks, crossings, dirt paths and steps by the houses took their streets before, the dirt path
  45317108 "Via SS63 Passo del Cerreto", the steps 375205230 "Via Aurelia", and Cesena's cycleways
  the streets they run beside.

### Bends are curves

The bends of the roads a car drives (`isDrivable`: every class but `path` and `steps`) are curves, not
OSM's corners (`curveRoads` in `src/tools/road-curves.ts`, once the roads' widths are measured across
OSM's own line and before anything stands on them: measured across the curve, 1,328 of Lunigiana's
25,346 came out other widths). OSM draws a bend as straights from node to node, and each showed as
a corner in the asphalt and the painted lines. The rounding is the rail's (`roundCorners` in
`src/tools/round-corners.ts`, [Unmatched runs](rail-on-ctr.md#unmatched-runs)) with the roads' own
numbers (`ROAD_ROUNDING`):

- A bend, which OSM draws in several nodes, is a spline through each of them, where that keeps within
  1.5 m of OSM's straights. So a hairpin is round, and runs where OSM has it.
- A sharp turn stays sharp, as it is in the real street (the user's choice, 2027-01-02). A corner
  between long straights takes an arc inside it, whose reach shrinks with the turn: it passes the
  corner within 1.5 m up to 30°, and within 0.3 m from 60° on (`sharp`). A corner whose neighbours
  within 15 m turn the same way by half as much between them is a bend's.
- A long straight stays straight, as OSM's mappers saw no bend to draw a node for: a segment over 40 m
  curves only within 20 m of a bend at either end (`lead`), unless it is a chord of one long bend (both
  its ends turn the same way, neither over twice the other).
- The houses give way to OSM's straights as well as to the curve (`clipBuildings`, [Collision
  walls](walls.md)): a corner 1.26 m off the curve, no longer cut back from the straight beside it,
  left the one road into Monzone too narrow for a truck.
- The curve runs on over the joints where OSM splits a road into ways, and through a junction into
  the way most nearly straight on (45° or less), so a road does not kink where its name or its
  bridge tag changes. A roundabout is round at its joint too.
- A bore takes no curve from the road outside it, which bends into the bore's heading at the mouth:
  turned toward the road, three mouths had no room left for the portal they had.
- A node another line runs through (a junction, a level crossing, a culvert) and each end of a way
  stays where OSM has it, so a sharp corner at a junction stays sharp.
- The curve's own vertices (`V.curve`) carry no id and lie 0.1 m from it at most, the map's grid. They
  shape the road and nothing else: the road graph takes them in longer edges ([Road
  graph](graph-trees-spawns.md#road-graph)), and the road's profile reads the ground every 4 m or so
  along the curve (`resample`), not at each of them, and gives each the grade between its samples. Read
  at each, every bump of the ground was written into the bends, and trucks, which a climb over 15.5%
  stops, lost 130 of their 549 km of lanes. A road's `z` is written to the centimetre (`r2`) for the
  same reason: at 0.1 m, two vertices 2 m apart stepped up to 5% off the road's own grade. At a level
  crossing it is the rail's, to 0.1 m.

The curve is smoother, not truer: against the middle of the road surfaces the surveys map, OSM's line
and the curve lie about as far off at the bends, 1 m on average. A curve led inside OSM's nodes, by a
quarter to the whole of each corner's sagitta, came no closer.

### Rail, barriers and points

- **Rail**: `railway=rail` (the Lucca–Aulla line), with bridges and tunnels, moved onto the
  CTR's tracks next ([The rail on the CTR](rail-on-ctr.md)).
- **A line's vertices** (roads, water, rail, barriers; `lineVertices`): of two nodes in a row that
  round to one 0.1 m point (the grid the map is written on), the one another way shares stays,
  else the first, so no shipped line repeats a vertex and a junction keeps the id the road graph,
  the catchments and the culverts join by. An edit glued four streams' junctions 0.008–0.073 m
  from their next node in fivizzano (the Torrente Mommio's twice).

- **Barriers**: `barrier=guard_rail` and `natural=cliff` lines, and the
  breakwaters' and groynes' outlines (`breakwater`, [The sea and the shore](features-areas-coast.md#the-sea-and-the-shore)), which open as a guard rail does.
  Cliffs, like garden walls, fences and hedges ([Garden walls, fences and hedges](enclosures.md)),
  are opened wherever a road at grade, on a bridge or in a building's passage comes within w/2 of
  them (`openBarriers` in `walls.ts`): OSM draws cliffs across the paths that climb through them and garden walls up to
  the centreline. A road tunnel's bore opens them in the same way only where it passes at the level
  of the ground they stand on, and over it deep they take that ground's level over its carriageway
  (`barrierWalls`, [Collision walls](walls.md)).
  A guard rail runs along its road, often inside its w/2 as OSM draws it, so it opens only where a
  drivable road's middle min(w/2, 1.2) m reaches it: by Tendola OSM's rail along the SP72 (way
  697624968) stops 0.7 m from the centreline of the track leaving the road there (833551261),
  through the 8.7 m OSM leaves between it and the next rail (697624966), and stood in its
  carriageway; it now ends 1.2 m from it, and no other rail changed.
- **City walls**: `barrier=city_wall` lines, [City walls](#city-walls).
- **POIs**: tagged nodes (minus guideposts, level crossings, benches and most highway nodes), plus
  named polygons as centroid POIs with kind `area:<kind>` (`wayKind`): a castle, manor, museum,
  attraction or viewpoint by its `historic` or `tourism` value, and any shop but a vacant one as
  `shop`, before the area's kind, its amenity or its building, since OSM maps most castles as
  buildings and the maps' blips read the kind (21 of Lunigiana's 28 castles are areas, most of them
  `area:yes` or `area:named` until then, Fortezza della Verrucola among them, and got none). A node
  tagged `natural=peak` is a peak whatever else it carries, even `tourism=information`,
  `railway=level_crossing` or `amenity=bench` (issue #25): `extractPois` took the first of its keys,
  so Monte Marmagna's node, which also carries `man_made=cross`, was a cross and the full map did
  not name it. Only Marmagna and Il Poggio (2458245990, `tourism=viewpoint`) change in any extract,
  and no peak node in one carries a guidepost, a level crossing or a bench today.
- **Bus stops** (`extractBusStops`, issue #174): each node tagged `highway=bus_stop`, or
  `public_transport=platform` with `bus=yes`, and each way so tagged (a platform drawn as a line or
  an area) at the mean of its nodes, kept where it lies in the play area, on 0.1 m. Only the point
  is stored: a stop drawn as a node and again as its platform is two points, and the game snaps
  each to the lane it serves and merges the twins where it reads them (`src/sim/bus-stops.ts`,
  [ADR 0009](../adr/0009-per-place-tables-worked-out-or-in-the-tiles.md), [gameplay.md](../gameplay.md)).

## City walls

OSM's `barrier=city_wall` lines (`cityWalls` in `src/tools/city-walls.ts`, issue #134) are
`city_wall` barriers, drawn as walls of stone ([City
walls](../architecture/render-roads.md#city-walls)): the walls of Sarzana, Caprigliola, Fosdinovo,
Santo Stefano di Magra, Pontremoli and Cesena, and the rings of fortresses such as Sarzanello.

- **Height**: OSM's `height` in metres, else 4 m (`CITY_WALL_HEIGHT`), the median of the heights
  tagged in play.
- **Gates**: a node on the wall tagged `barrier=gate`, `sally_port` or `entrance`, `entrance=*` or
  `historic=city_gate` opens it 1.2 m either side (`ARCH`), whether or not a road runs through.
- **Ways through**: a road, path or steps, at grade, on a bridge or in a building passage, opens it
  where its middle min(w/2, 1.2) m reaches the wall, as it opens a house (`openBarriers`). Opened
  over the whole w/2, as a garden wall is, a town's walls went wherever a street runs along them: 96
  of the 107 m of 527211371 at Santo Stefano di Magra, 2 m off a 4.5 m street's centreline.
- **Beside a street**: a wall OSM draws inside the carriageway of a drivable road at grade stands at
  its edge, w/2 from the centreline, on its own side (`besideStreets`). Caprigliola's run 1.3 to 2 m
  off the centrelines of the streets inside them: left there, two cars could not pass, and Via
  Portello and Via Sotto 'l Po held no traffic. It is moved before the ways through it open it, so a
  street that runs by within 1.2 m leaves it whole; one that crosses it opens it over its whole
  width.
- **Corners**: walls of one height that meet end to end are one barrier (`joined`), so the renderer
  mitres the corner between them.
- **Left out**: a line that is also `historic=archaeological_site`. That is Roman Luni's (77287923,
  2.1 km), whose walls' remains "non sono più visibili" ([Musei nazionali
  Liguria](https://museiliguria.cultura.gov.it/musei?mid=404&nome=museo-archeologico-nazionale-e-zona-archeologica-di-luni)).
