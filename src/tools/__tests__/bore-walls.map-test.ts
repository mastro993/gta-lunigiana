// Map check (pnpm test:map) on every road tunnel's bore walls and floor of each built region:
// Lunigiana, Cesena and the test region `pnpm maps` builds into test-maps/, the L. Without its build
// it is left out, but in CI, which builds it, a missing build fails: a skip there would pass with
// nothing checked.
import assert from "node:assert/strict"
import { test } from "node:test"

import { latticeGround, levelOn } from "../build-ground.ts"
import { type JoinedMap, readWholeMap, wholeMap } from "../map-file.ts"
import { boreFaults, CAR, floorFaults, WALKER } from "./bore-walls.ts"
import { builtTestMaps } from "./test-maps.ts"

test("bore walls: a car and someone on foot on a road tunnel's floor meet a wall wherever the edge of its bore's room runs under the hill and stand on the floor anywhere inside its walls, and either on any road it uses meets no bore wall in its carriageway, on Lunigiana, Cesena and the L", (t) => {
  const maps: ReadonlyArray<readonly [string, JoinedMap]> = [
    ["Lunigiana", wholeMap()],
    ["Cesena", wholeMap("cesena")],
    ...builtTestMaps(t).map(([name, url]) => [name, readWholeMap(url)] as const),
  ]
  const faults = maps.flatMap(([name, map]) => {
    const ground = latticeGround(map.heightmap, (n) => map.heightmap.data[n]!, map.roads),
      level = levelOn(ground),
      { walk, drive, levels } = map.walls
    return [
      ...boreFaults(map.roads, CAR, { walls: drive, levels: levels.drive }, level, ground.terrainZ),
      ...boreFaults(
        map.roads,
        WALKER,
        { walls: walk, levels: levels.walk },
        level,
        ground.terrainZ,
      ),
      ...floorFaults(map.roads, level, ground),
    ].map((f) => `${name}: ${f}`)
  })
  assert.deepEqual(faults, [], `${faults.length} tunnels' bores fail:\n${faults.join("\n")}`)
})
