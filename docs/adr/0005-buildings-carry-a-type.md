---
status: accepted (2026-12-10)
---

# Buildings carry one type, classified in the map build; the renderer draws it by recipe

Every building was drawn from one rule with seven facade styles (`style`), a random tint (`tint`),
the source's class (`kind`) and a ruin flag (`ruins`), and the build dropped what the surveys and
OSM say a building is: the CTR's use, the DBT's and NC5's type and use, OSM's points of interest. We
decided that the map build gives each building one **building type** from a closed list, from that
evidence first and inferred from its place and form where the evidence is silent, and bakes beside
it what needs the neighbours (its shared walls, its front, the unit whose look an annex takes). The
map file stores the type and those facts in place of `kind`, `style`, `ruins` and `tint`; the
renderer draws each type by its **recipe** and varies each building inside it by its id. Classifying
needs the whole map's context (stone cores, places, land cover, roads, the units round a building,
which may lie in other tiles), which the build holds and a chunk does not; a recipe changes far more
often than a classification, and a reload is cheaper than a map rebuild.

## Considered options

- **Random variety per building, no types** (roof form and colours drawn from the id alone): the
  least code. Rejected by the user (2026-12-10): a school stays a house and a borgo reads as a
  suburb.
- **Classify at render time** from the raw evidence stored per building: a retune of the rules needs
  no rebuild. Rejected: the rules read neighbours and places a chunk's tiles may not hold, so a
  chunk's result would differ from the whole map's cut (render standards), and the raw evidence is
  larger than its answer.
- **Store the recipe's choices** (roof form, colours, details) per building in the map: the renderer
  only draws. Rejected: every look change becomes a map rebuild of every region, and the tiles grow
  by every choice.
- **Add `type` beside `style`, `tint` and `kind`**: no reader moves. Rejected: three fields that
  must agree, each read by a different system; the type answers what each of them answered.
- **Hand-check notable buildings on orthophotos**: truer, but it does not scale to 125,427 buildings
  and copies reality where the user asked for plausibility.

## Consequences

- The map format's next version, its upgrader from the one before, and every reader of the four
  fields moved: the residents, the farms bake, the dogs' kennels, the audio's wall material, the
  bells, the stations table, the lamps and `preview-map`.
- The lamps bake hangs wall lanterns between the openings, so a change to where a recipe puts its
  openings is a rebake; a change to roofs, colours and details is not.
- A new source of evidence (Regione Toscana's dated footprints, later others) adds a rule and
  improves the types without touching the renderer.
- The look of every building changes, so tests that count shutters, panes or lamps near the spawn
  are rewritten against the recipes.

Spec: [docs/specs/building-types.md](../specs/building-types.md).
