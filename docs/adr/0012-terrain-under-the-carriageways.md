---
status: accepted (2026-12-17)
---

# The finished grid is brought under each carriageway by the least share of its corners' excess

Amended (2026-12-20, PR #266): the known limit below, the upper road's edge dipping toward the
lower where at-grade carriageways overlap on different levels, put a step in a main road wherever a
side road climbed or fell from their junction, as the side road was pinned to the main road only at
the shared node on its centreline. A road now keeps the level of the road it meets across that
road's carriageway from their junction (its junction overlap, [docs/map.md](../map.md)), so the two
profiles agree there. They still differ where a road forks off another at less than 30°, where an
overlap let go as the fit could not leave it within the relaxed grade, by a side road's level
ribbon on a graded main road (about the grade times its half width at its edges), and on the paths
and steps, which follow the terrain.

Amended (2026-12-31, PR #394): the tractor's overturns in the last consequence below were counted
on 120 farm edges with the drivers of the time. The drivers now aim short of the walls (PR #384),
and counted again on 480 farm edges the tractor still overturns more often than the Panda, each
with a wheel off its lane before it tipped ([How it flows](../gameplay/traffic.md#how-it-flows)). It
keeps upright through the SR445's bend at (−429, 3924) at its 8 m/s cruise
(`traffic.long-test.ts`). The 11 overturns without its inset lane were not counted again, so the
inset stays.

The terrain mesh spans each 4 m cell from its four nodes (`terrainZ`), and an at-grade road never dips under the terrain (`roadZ`), so one cell corner standing over a road lifts the road's edge with it. A road's claim cores the grid to max(w/2 + 2.3, 3) m and blends back past that, which left the corner of a cell the carriageway's edge crossed out in the blend wherever the road cut across a slope, and at junctions, bends and road ends: 13355 of Lunigiana's 17712 at-grade roads had terrain more than 0.1 m over their carriageway, Via Canossa 1.07 m and the SR445's bend at (−414, 3862) 1.86 m, and a tractor with its outer wheels there overturned at 4 m/s as at 8 (issue #211). We decided that once every tile of the grid is written, one pass (`lidCarriageways` in `src/tools/carriageway-lid.ts`) lays each at-grade road but the paths and steps on the mesh as it ships and as the game reads a road (`groundZ`: w/2 round each segment at its level, a disc round each vertex at the vertex's level, less the 0.3 m pad the game's road surface reaches past that, `ROAD_PAD`), clips it against each mesh triangle, and lowers the triangle's corners over the road by the least common share of their excess that brings the piece under it, each node rounded to its decimetre. The mesh and the road's level are both linear over a piece, so its corners bound it, and only the corners the mesh needs move, only down, by no more than it needs. The rail bed's track cells keep their floor (a run-out's too), a lake's edge its level, the ground within 6 m of a level crossing and 12 m of a joint (where an at-grade road goes on as a bridge or a tunnel: the deck's end run, a mouth's held cells and the approaches shape it there) its height, and the notch its nodes: the map check allows the same.

## Considered

Measured on Lunigiana against the cores alone unless said; flips are the tractor and the Panda staged alone for 30 s on the same 120 farm edges (cores alone: tractor 11, 8 on its inset lane, Panda 2).

- **A lid in the claims** (`flatten` in `terrain.ts`: every node of a cell a segment's carriageway runs in held under that segment's level carried on along its line, the lowest of them, as a ceiling no later core or blend wrote over, with the river bars, the stream rock and the rail bed reconciled after it): it lowered each such node whole, where one triangle needed only part of it, so it sank the ground just past the carriageway's edge under the road on the downhill side of bends and at grade breaks. Shoulder nodes more than 0.25 m under the road beside them: 51340 against 8092, rock triangles near roads +75393, building floors lowered 12414 (179 by more than 1 m); the tractor overturned 18 times (12 on its inset lane) and the Panda 5, the wheels that drop off the carriageway reading the sunk shoulder. Its earlier shapes did worse: the level of the node's nearest segment, or where each pass of the road comes nearest, missed a tight hairpin's lower arm (1.6 m over the track 467053520 at (707, −5845)); the lowest 2 m sample in the node's cells sank the shoulder of a steep road to the level a cell further down (1.4 m beside a 23 % street at (−17184, −5692); tractor 34, Panda 13).
- **That lid with the bank eased back from past it** (the blend restarted outside the lidded cells): tractor 15, Panda 5, but 27453 house floors lowered (3724 by more than 1 m, worst 15.2 m) and 191591 more rock triangles near roads.
- **The core a whole cell wider on both sides** (on the L test region): 168 of its 204 roads still over 0.1 m at junctions and bends, 6373 more rock triangles, 268 m of narrow streams buried and 672 house floors raised on the downhill side.
- **The core widened uphill by one cell's projection across the road** (on the L): 164 roads left, 3375 more rock triangles, 620 floors lowered (94 by more than 1 m).
- **A clamp at run time** (the terrain read as no higher than the road inside the carriageway, in `roadZ` or `terrainZ`): no build cost, but the game would drive on ground the renderer does not draw, the mesh still covering the road's edge, against [ADR 0003](0003-ground-model.md)'s one ground model shared by the build and the game.

## Consequences

- On Lunigiana, against the cores alone: shoulder nodes (within 1.5 m past a carriageway's edge) more than 0.25 m under the road beside them 28579 against 8092, where a wheel off the edge drops; rock triangles within 16 m of a road +31800 (+4.9 %); narrow streams under the terrain 30015 m against 30470; 7505 of 131564 building floors lowered (67 by more than 1 m, worst 5.3 m at (−4177, −1606)), none raised. Where two at-grade roads cross at different levels (a hairpin's arms, a road under a bridge's end), the terrain comes down to the lower one, up to 14.2 m beside the primary 23487818 at (−5212, 4744), clearing the spike that stood over it.
- Where two at-grade carriageways overlap on different levels, the terrain held the lower road up to the upper one's level before; now the game's blend of the two surfaces (`groundZ`, by depth) dips the upper road's edge toward the lower one. Samples every metre along such overlaps on Lunigiana: points more than 1 m under the upper road 3582 against 1824, more than 1 m over the lower road 6534 against 9280. A known limit until the roads' profiles agree where their carriageways overlap.
- The decks' pass reads the lowered ground, so beside a few decks it lowers less: 10 nodes within 20 m of a deck stand higher than on the cores alone, by up to 0.3 m.
- `carriageway-terrain.map-test.ts` holds every at-grade road on every built region to it, the decimetre rounding alone allowed for.
- The tractor still overturns more often than the Panda on the 120 farm edges (7 against 3), at full lock on a residential corner and where a wheel off the carriageway drops onto a lowered corner, and 11 times without its inset lane, so the inset (`inset` in `traffic-models.ts`) stays.

Revisit when the terrain mesh gets finer than 4 m under roads (a road ribbon of its own, or a mesh that follows the carriageway's edge), which would leave the lowered corners unneeded.
