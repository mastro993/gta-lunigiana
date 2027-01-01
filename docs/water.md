# Water

The rivers and streams carry what the weather's rain leaves them: they rise in a storm and fall back
over the following days, and their depth and current follow from each reach's catchment, width and
grade. Where OSM draws a river's water as a polygon, the river spreads over it; the lakes and ponds
stand still at their level, and the sea at 0 m, which holds a river up where it meets it. The
player wades through them and swims once they lift him off his feet or the current takes them from
under him; people, animals and vehicles meet the same water. Nobody drowns.

The code is in `src/sim/water/` (`flow.ts`, `channel.ts`, `rivers.ts`, `spans.ts`, `banks.ts`, `swim.ts`),
the `Wade` system in `src/sim/systems/water.ts`, a swimmer's footing in `FindFooting`
(`src/sim/systems/footing.ts`), the catchment areas and the lakes' levels in the map build
(`src/tools/catchment.ts`, `src/tools/water-areas.ts`) and the drawn water in
`src/render/lines.ts`, `src/render/water.ts`, `src/render/sky/water-shader.ts`,
`src/render/sky/swell.ts` and `src/render/wakes.ts`.

## Topics

Each topic is one file. `node src/tools/docs-find.ts <words or a source path>` finds the section and its
lines.

| Read | For |
|---|---|
| [The rivers' flow](water/flow.md) | flow from the weather, its calibration, a new game's rivers, sources |
| [Depth and current](water/depth-current.md) | catchments, channels, river polygons, lakes, the sea, what a lookup reads |
| [People, animals and vehicles in the water](water/in-the-water.md) | wading, swimming, floating, drowned engines, shore walls |
| [Water: how it looks](water/look.md) | the drawn surface, the sea, foam, swell, sparkle, wakes and splashes |
| [Water tests and known limits](water/tests-limits.md) | what each water test guards, what the model leaves out |
