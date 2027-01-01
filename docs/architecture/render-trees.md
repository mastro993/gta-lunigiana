# Rendering: trees

Which tree stands where comes from the map and its models are shared by every
[chunk](render-world.md#the-chunks-and-their-meshes); what each looks like on a day of the year is the
tree shader's work.

## Tree sites and seasons

A tree's site (`siteAt` in `src/render/tree-species.ts`) gives its kind and whether it is a snag: an
olive grove's tree by its id, a tree where Liguria maps its wood's forest type (`forestTypeAt`) by
that type's shares (`kindIn` in `src/render/forest-kinds.ts`), on Cesena's map every tree by that
map's own shares (`cesenaKind` by its land cover, height, slope and aspect, `cesenaBankKind` on a
bank, both in `src/render/cesena-kinds.ts`: [On Cesena's
map](../map/limits-buildings-water-trees.md#on-cesenas-map)), and any other by its land cover,
height and aspect at the forest inventory's shares (`speciesAt`, of chestnut, broadleaf, oak,
hop-hornbeam, robinia, alder, beech, conifer and pine: [Tree species are drawn at
shares](../map/limits-buildings-water-trees.md#tree-species-are-drawn-at-shares-not-mapped-tree-by-tree));
such a tree of a broadleaf or mixed wood, or out of the woods, within `RIPARIAN.reach` of the bank
of a stream 4 m wide or more, or of a river polygon, is a poplar or a willow at `RIPARIAN`'s share
whatever its species would be (drawn first; a conifer wood's trees stay), and a wood's tree a snag
at the share of the standing dead in the forest inventory (`SNAGS`), and its phase height (its
height, more on a north face) for the season, its ground's face (the north part of its square's
normal), and its site shapes (`src/render/tree-shape.ts`): a lean down a slope steeper than 30%, a
crown flatter and wider near the treeline or on a crest and leaning downwind there, and a wood's
living tree with open ground on half its round leaning out to it
([weather.md](../weather/leaves.md)). Each chunk's tree mesh carries every tree's phase in its
instance colour, which holds no colour (`treeValues`: its phase height in whole metres plus its face
as a share, its draw of days early or late, and its season code, its kind, a marcescent oak and
its exposure to a drought, plus its tint's share; a geometry of its own per chunk to
carry them as an attribute held about 900 bytes of heap per tree mesh more, and had to be freed
apart from the shared models); the tree shader and its shadow's read it against the day's fronts in
their uniforms, which the sky host writes each frame (`applySeason`, `src/render/sky/season.ts`):
out of leaf the leaves shrink away round the bare tree, in leaf its twigs do, an oak may hold its
dead leaves, and the crowns go fresh, in flower and autumn-coloured on their days, brown in a summer
drought by their exposure and, an evergreen's, bow under heavy snow; the snow on a crown takes its
face ([weather.md](../weather/leaves.md)).

## The wind and the woodland floor

The tree shader alone, not its shadow, bends each
crown in the wind: every vertex by its model's `bend` weight (0 up to the crown's base, 1 at its
top, 0 all over a snag; the stem and an old tree's forks are broken at the base, so the trunk under
the crown stands), by its kind and leaves, in whole texels of its own along the camera's
right, its gust's phase running with the tree's place along the wind (`uDownwind`) and with the
front's phase (`uGustShift`), so a gust rolls across the woods at the wind's speed and the front
swings round the player as the wind turns, the sky host carrying it on (`rollGusts`, as it keeps
the clouds' drift with `driftClouds`; `TREE_SWAY` in `src/render/sky/sway.ts`). The terrain
carries one float a vertex for its floor (`litter`, written by `litterOf`): its cell's phase height
where the floor turns to leaf litter out of leaf, that height plus 10 000 where it turns to the
undergrowth's dark, less 10 000 where it stays and less 20 000 where it stays and is paved; the
floor turns while the chestnut there is out of leaf. Moving the clock rebuilds no chunk.

## Tree models

Each tree's
seed picks its variant, an age class (young 20%, grown 60%, old 20%) then one of that age's models,
and its variations: its turn, a lean of up to 4°, and a tint on a smooth range from the shaded
crowns' to the sunlit ones'. Its site's leans add to its seed's, the total held within 4°, and a
flattened crown stands up to 35% lower and 25% wider (`FLATTEN`), its tree's height kept.
A variant is built in a unit crown space (its crown's base at y 0, its
top at 1, reaching 1 from the trunk's axis, its middle up to 10% off it), and its matrix
(`placement` in `src/render/trees.ts`) scales it to the canopy's crown radius across and to its crown
height up: the variant's own proportions at that radius, held between 35% of the tree's height in a
wood (50% out of one) and 80% of it, the user's choice. The trunk runs from inside the crown down
to 1.2 m under the ground, so it takes the rest of the height, and its girth follows its crown's
width and its variant's age; no point of a tree stands over the canopy's height: its lean lowers it
by as much as its crown's shoulder could rise past its top. The shared model's trunk runs
4 crown heights under the crown's base (`DEPTH`: a flattest wood crown, 22.75% of its tree's
height, needs 3.4–3.8 for a tree 12 m or taller; a shorter one's stops short of the 1 m under its
base, never short of its base); each tree's matrix carries its own length, its z axis up
to 0.4% shorter than its x, and the tree's shader and its shadow's cut the model there
(`TRUNK_GLSL` in `src/render/sky/surface.ts`). Left whole, a tall tree's trunk ran up to 90 m into
the ground, and the see-through cut's hole under a hill showed it as a pole. A snag is its height tall and
its crown's radius wide. No tree's whole shape is stretched to its height, as #145's stopgap drew a
tall wood's narrow tree as a spindle. The models live on the GPU: each variant's model is
built when a chunk first draws it and shared by every chunk,
its arrays leave the heap once three has uploaded it, it keeps the
bounding sphere its instances' culling reads, and `restoreTreeModels` builds the arrays afresh for
a restored WebGL context to upload again (`webglcontextrestored`, in `src/main.ts`). A chunk's own
meshes drop their arrays once uploaded too, so a lost context drops every chunk in memory, and the
restore builds those the view shows again at once (`World.contextLost`, [Start-up](start-up.md)).

## Crowns in leaf clumps

A round crown's leaves are clumps swelling out of a core (`leafClumps` in
`src/render/leaf-clumps.ts`), so its outline is broken by foliage and not by a polyhedron's edges.
A conifer keeps its tiers.

- **The hull stays.** A crown's form is its lobes, icosahedra, which are also the hull the [see-through
  cut](render-cut.md) reads. The core is each lobe shrunk about its middle, and a clump the lobe shrunk toward a
  corner or a face's middle: a convex body shrunk toward a point of its own stays inside it. The
  clumps on the crown's top, its base and its widest point are whole, so it keeps its height and
  its reach.
- **No two clumps match.** Each draws its size, its turn, its rim and how deep it sits; their tops
  are cut low and the core's corners lie at uneven depths (`RAGGED`, `SIT`, `BLUNT`, `UNEVEN`):
  whole clumps on an even core read as boxes on a ball. Each kind gathers its leaves its own way,
  and a young tree in smaller clumps (`foliageOf` in `src/render/tree-growth.ts`). The clump on the
  base is the smallest, as a big one hangs under the crown like a cone.
- **The outline.** From 8 headings at the camera's 30° a grown or old crown 3 m in radius shows no
  straight edge over 1.2 m, a young one none over 1.25 m and a poplar's spire none over 1.8 m, where
  the polyhedra showed 2.1 to 4.0 m (`tree-outlines.long-test.ts`). Between those headings an edge
  can run a little longer (1.24 and 1.29 m), a grown poplar's to 2.3 m. Drawn wider, or stretched up
  a tall tree, a crown's edges grow with it, as more clumps would cost more than the frame can spare:
  of the 713 crowns within 90 m each way of (−1300, 8700) the median's longest edge is 1.0 m, 19%
  have one over 1.2 m and the longest is 2.1 m; of the 962 within 120 m of (600, 800), at Mezzana,
  1.0 m, 20% and 2.9 m. The polyhedra's medians were 2.6 and 2.4 m, with 98% or more over 1.2 m.
- **Kinds on the chestnut's models** each narrow the crown's top or base in the tree shader, each
  lobe about its own `axis` (`FORM` in `src/render/sky/season.ts`), with no model or draw call more.
  Two kinds' outlines differ in width by 4% or more over their height, variant for variant, where
  turning a tree changes its own by 1.5%; the holm oak's crown is the chestnut's own, in its green.
  The hull narrows with them: every vertex lies inside it, though where its sides bend in at the top
  a flat face can stand out by up to 2.4% of the reach, 11 cm on the largest hop-hornbeams.
- **Cost.** A grown chestnut's crown is 212 to 304 triangles, where its lobes were 20 each. In the
  wood at (−1300, 8700) a frame takes 0.90 ms more of GPU time on 10 June (2027-01-01, Radeon RX 9070
  XT, Edge, 1920 × 1080, 6 rounds in turn, the shadow pass included). Drawing them with the cheaper
  [flat vertex](render-surface.md#the-vertex-flat-values-come-from) keeps the frame within 0.17 ms of
  the one before both. On Direct3D without that extension they take 2.0 ms more.
