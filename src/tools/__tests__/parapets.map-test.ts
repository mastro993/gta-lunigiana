// Map check (pnpm test:map) on every drivable bridge's and mouth link's parapets of each built region: Lunigiana,
// Cesena and the test region `pnpm maps` builds into test-maps/, the L. Without its build it is
// left out, but in CI, which builds it, a missing build fails: a skip
// there would pass with nothing checked.
import assert from "node:assert/strict"
import { test } from "node:test"

import { wallsOf } from "../../sim/map/__tests__/wall-kinds.ts"
import { RAIL_DECK } from "../../sim/map/rail-decks.ts"
import { latticeGround, levelOn } from "../build-ground.ts"
import { type JoinedMap, readWholeMap, wholeMap } from "../map-file.ts"
import { trackBeds } from "../rail-decks.ts"
import { parapetFaults } from "./parapets.ts"
import { builtTestMaps } from "./test-maps.ts"

test("parapets: a car on a deck or a mouth link meets its parapet wherever no road on its level reaches it, and a car on any road meets no parapet in its way, on Lunigiana, Cesena and the L", (t) => {
  const maps: ReadonlyArray<readonly [string, JoinedMap]> = [
    ["Lunigiana", wholeMap()],
    ["Cesena", wholeMap("cesena")],
    ...builtTestMaps(t).map(([name, url]) => [name, readWholeMap(url)] as const),
  ]
  // Known limit: Cesena's primary bridge 29714176 is cut by the map's southern bound.
  const known = (f: string): boolean => f.startsWith("Cesena: primary bridge 29714176:")
  const faults = maps
    .flatMap(([name, map]) => {
      // A rail bridge's deck is a way too, its parapets open beside a platform and the next track's bed as well.
      const decks = map.rail
          .filter((r) => r.bridge === true)
          .map(({ id, pts, z }) => ({ ...RAIL_DECK, id, pts, z })),
        ways = [...map.roads, ...decks],
        ground = latticeGround(
          map.heightmap,
          (n) => map.heightmap.data[n]!,
          ways,
          map.railway.platforms.map(({ area, axis, top }) => ({
            rings: map.areas[area]!.rings,
            axis,
            top,
          })),
        ),
        bedAt = trackBeds(map.rail.map((r) => ({ r, pts: r.pts, z: r.z })))
      return parapetFaults(
        ways,
        wallsOf(map.walls, "drive"),
        levelOn(ground),
        (i, x, y) => ground.platformTop(x, y) ?? (i < map.roads.length ? undefined : bedAt(x, y)),
      ).map((f) => `${name}: ${f}`)
    })
    .filter((f) => !known(f))
  assert.deepEqual(
    faults,
    [],
    `${faults.length} bridges' and mouth links' parapets fail:\n${faults.join("\n")}`,
  )
})
