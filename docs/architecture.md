# Architecture

The game is a Ritmo ECS simulation plus a browser host. The simulation (`src/sim`) owns every rule
that changes the world. It is headless and deterministic: no DOM, no Three.js, no wall clock, no
`Math.random`. The host (`src/main.ts`, `src/render`, `src/audio`, `src/hud`) captures input,
draws, plays the sound, and shows the HUD. It reads the world and never writes saved state: its
requests go in as events that a system applies. `SetHandling` carries the handling the player picks
in the settings or the dev debug menu, `SetClock` the game clock held behind the title card and
the time and rate set in the dev debug menu, and `SetWeather` a regime forced in the dev debug menu.
The host also decides which of the map's 2 km tiles are in memory, keeping those round the player
([Tile streaming](architecture/tile-streaming.md)); the simulation's answers never depend on it.

```
keys, gamepad, touch ──► PlayerInput service ──► CaptureInput ──► Input resource ──► systems
                                                                                       │
                    HUD ◄── PlayerView, SkyView ◄───────────── world (components, resources, events)
                    three.js nodes, sky host ◄── render schedule ◄─────┤
                    speakers ◄── director ◄── audio schedule (Hear) ◄──┘
```

## Topics

Each topic is one file. `node src/tools/docs-find.ts <words or a source path>` finds the section and its
lines.

### Simulation and state

| Read | For |
|---|---|
| [Simulation and system order](architecture/simulation.md) | `makeRuntime`, the `setup` and `update` schedules, why each system runs where it does |
| [Where state lives](architecture/state.md) | components, resources, events and host requests, and what a save holds |
| [Static map data and host state](architecture/static-data.md) | `MAP`, lookups over it (`wallsNear`, `groundZ`, `edgeIndex`…), population tables, what only the host holds |

### Browser host

| Read | For |
|---|---|
| [Input, host loop and audio schedule](architecture/host-loop.md) | key capture, the fixed loop, pausing, teleport and tile waits, how audio attaches |
| [Start-up](architecture/start-up.md) | loading steps from `index.html` to the first frame, and what keeps the start heap small |
| [Start-up budgets](architecture/start-up-budgets.md) | the ceilings `pnpm perf` holds and each feature's measured cost against them |
| [Repeat visits](architecture/repeat-visits.md) | the service worker's cache |
| [Tile streaming](architecture/tile-streaming.md) | which 2 km tiles are in memory, the decoding worker, slow and dropped connections |
| [HUD](architecture/hud.md) | view models, prompt, location, minimap, settings, debug menu, touch controls |
| [HUD: the full map](architecture/hud-map.md) | the full map (M): overview, tiles, labels, zoom, teleport |

### Rendering

| Read | For |
|---|---|
| [Rendering: schedule, people and animals](architecture/render-schedule.md) | the render systems in order, how actors are placed and posed |
| [Rendering: marks, smoke, wakes, blasts, crash debris, ambient life](architecture/render-effects.md) | `DrawEffects`: tyre marks, trails, wakes, wrecks, blasts, crash debris, leaves, fireflies and chimney smoke |
| [Rendering: the guns' fire and the blood](architecture/render-guns.md) | `Gunfire`: a shot's flash, streak, hole, dust and sparks; `Rockets`: a round in flight; `Bloodshed`: a hit's spray, the marks on a wall behind and a runner's drops |
| [Rendering: blasts](architecture/render-blasts.md) | a car's explosion: its layers, its random temper, its crater, the camera's shake, its cost |
| [Rendering: felled trees and wildfires](architecture/render-wildfire.md) | trees shoved and felled by a blast, fences flying, burnt ground and trees, flames and smoke |
| [Rendering: swifts and gulls](architecture/render-birds.md) | the swifts over the old centres and the gulls on the coast: where and when, how they fly and look, their cost |
| [Rendering: the static world](architecture/render-world.md) | 128 m chunks, their pieces, what a chunk reads and when it builds |
| [Rendering: trees](architecture/render-trees.md) | each tree's site and season, the wind, the tree models, the crowns' leaf clumps |
| [Rendering: camera and sun shadows](architecture/render-camera.md) | the pixel pipeline's camera, zoom, look-ahead and the shadow box |
| [Rendering: buildings](architecture/render-buildings.md) | recipes by type, roofs, openings, details, fronts and their cost |
| [Rendering: roads at grade, bridges' railings, city walls and lifts](architecture/render-roads.md) | ribbons, junctions, draping, where a bridge's railings open, the city walls, the ski lifts |
| [Rendering: road tunnels](architecture/render-tunnels.md) | bores, portals, head walls, open mouths |
| [Rendering: track, stations, trains](architecture/render-rail.md) | track, platforms, portals, level crossings, train models |
| [Rendering: ground cover](architecture/render-ground-cover.md) | grass, flowers and stones |
| [Rendering: see-through cut](architecture/render-cut.md) | how what hides the player turns to a ghost |
| [Rendering: the earth section](architecture/render-underground.md) | the inside of the earth shown round a player in a tunnel |
| [Rendering: sky, lights and night](architecture/render-sky.md) | the sky host, sun and moon light, lamps and glow, rain, snow, lightning |
| [Rendering: post pass and bloom](architecture/render-post.md) | reflections, outlines, depth effects, splashes, fog, grades, bloom |
| [Rendering: wet and snowy surfaces, shader warm-up](architecture/render-surface.md) | the surface weather in the materials, program warm-up and draw order |
| [GPU measurements: presets and post effects](architecture/render-gpu-post.md) | dated GPU timings of the day cycle, presets, depth effects, haze, bloom, the picture 540 texels tall |
| [GPU measurements: light, water and weather](architecture/render-gpu-light-water.md) | dated GPU timings of shafts, beams, shine, reflections, weather detail |

### Checks

| Read | For |
|---|---|
| [Checks and CI](architecture/checks.md) | what `pnpm check` runs, git and agent hooks, the headless test kit, CI's jobs |
| [Checks: simulation and streaming tests](architecture/checks-sim.md) | what each `*.test.ts` under `src/sim` and `src/__tests__` guards |
| [Checks: controls and HUD tests](architecture/checks-hud.md) | what the controls' tests and each `*.test.ts` under `src/hud` guard |
| [Checks: felled trees and wildfires](architecture/checks-blast-scenery.md) | what the tests of felled trees, burnt ground and wildfires guard |
| [Checks: railway tests](architecture/checks-rail.md) | what the train, level-crossing and rail tests guard, whole-game and per module |
| [Checks: render tests](architecture/checks-render.md) | what the render tests guard |
| [Checks: long tests](architecture/checks-long.md) | `pnpm test:long` |
| [Checks: map tests](architecture/checks-map-tests.md) | how `pnpm test:map` runs and what each `*.map-test.ts` guards |
