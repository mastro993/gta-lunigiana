// The checks chunk-tiles.test.ts (the tiles and spots round Monzone), chunk-tiles.map-test.ts
// (every tile and chunk), chunk-tiles-cesena.map-test.ts (Cesena's views) and
// chunk-tiles-slice-N.map-test.ts (every spot on the map where a build reads past its square)
// share: the streaming plan's tiles and chunks, the chunks a view finds and how many it measures,
// and with only some of the tiles a world wants in memory, every chunk that builds reading only
// those, its vectors too.
import assert from "node:assert/strict"

import { Group, InstancedMesh, type Mesh, Vector3 } from "three"

import { coarseHeightAt } from "../../sim/map/coarse.ts"
import { MAP } from "../../sim/map/index.ts"
import { setTileSource, tileFromDisk } from "../../sim/map/source.ts"
import { dropTile, isResident, provideTile } from "../../sim/map/tiles.ts"
import { VIEW_REACH } from "../../sim/view.ts"
import { type ChunkTiles, chunkTiles, chunksWithin, providePlan } from "../chunk-tiles.ts"
import { screenDistance } from "../chunks.ts"
import { terrainY, yOf } from "../ground.ts"
import { viewAxes } from "../pipeline.ts"
import { streamAround } from "../testing.ts"
import { World } from "../world.ts"

/**
 * Checks `plan` over `tiles` (indices into `MAP.tiles`) and `chunks` (keys, the chunks whose
 * middle the tiles hold, ascending): the tiles own those chunks and no other; each lies on its
 * owner, and its base holds its terrain's tiles, each of which lists it.
 */
export const checkPlan = (
  plan: ChunkTiles,
  tiles: ReadonlyArray<number>,
  chunks: ReadonlyArray<number>,
): void => {
  const owners = new Set(tiles)
  assert.deepEqual(
    [...plan.owner.keys()].filter((key) => owners.has(plan.owner[key]!)),
    chunks,
  )
  for (const key of chunks) {
    assert.ok(plan.terrain[key]!.includes(plan.owner[key]!), `chunk ${key} lies on its owner`)
    for (const t of plan.terrain[key]!) assert.ok(plan.base[key]!.includes(t))
    for (const t of plan.base[key]!) assert.ok(plan.bases[t]!.includes(key))
  }
}

/** The camera focus over map point (x, y), its height off the coarse grid: no tile is read. */
const focusOver = ([x, y]: readonly [number, number]) =>
  new Vector3(x, yOf(coarseHeightAt(x, y)), -y)

/**
 * Checks that `chunksWithin` finds over each spot, for a view turned an eighth more at each, the
 * chunks that measuring every chunk of the map finds, by owner, then key.
 */
export const checkWithin = (
  plan: ChunkTiles,
  spots: ReadonlyArray<readonly [number, number]>,
): void => {
  for (const [n, spot] of spots.entries()) {
    const axes = viewAxes((n * Math.PI) / 4),
      focus = focusOver(spot),
      r = focus.dot(axes.right),
      u = focus.dot(axes.up)
    const every = [...plan.owner.keys()].filter(
      (key) => screenDistance(plan.boxes, key, axes.right, axes.up, r, u) <= VIEW_REACH,
    )
    assert.ok(every.length > 0, `some chunk over ${spot.join(", ")}`)
    assert.deepEqual(
      chunksWithin(plan, axes, r, u, VIEW_REACH),
      every.sort((a, b) => plan.owner[a]! - plan.owner[b]! || a - b),
    )
  }
}

/** Spots every `step` m over the map's bounds, the notches' unlisted tiles too. */
export const spotsEvery = (step: number): Array<readonly [number, number]> => {
  const { minX, minY, maxX, maxY } = MAP.bounds,
    spots: Array<readonly [number, number]> = []
  for (let x = minX + step / 2; x < maxX; x += step)
    for (let y = minY + step / 2; y < maxY; y += step) spots.push([x, y])
  return spots
}

/**
 * The most chunks one `World.update` may measure over any spot of any map: with room over the 704 it does on
 * Lunigiana and the 512 on Cesena.
 */
export const MOST_MEASURED = 1000

/** The most chunks one `World.update` on `plan` measures over any of `spots`, looking each of the four ways, no tile in. */
export const mostMeasured = (
  plan: ChunkTiles,
  spots: ReadonlyArray<readonly [number, number]>,
): number => {
  const measured = new Set<number>()
  const boxes = new Proxy(plan.boxes, {
    get: (target, at) => {
      measured.add(Math.floor(Number(at) / 6))
      return target[Number(at)]
    },
  })
  providePlan({ ...plan, boxes })
  const world = new World(new Group())
  let most = 0
  for (const spot of spots)
    for (let turns = 0; turns < 4; turns++) {
      measured.clear()
      world.update(focusOver(spot), (turns * Math.PI) / 2, VIEW_REACH, 0)
      most = Math.max(most, measured.size)
    }
  return most
}

/** A built chunk's meshes as their vertices, the terrain's with the paint across its cells' edges and corners (a tree mesh's instances). */
const shapeOf = (meshes: ReadonlyArray<Mesh> | undefined) =>
  meshes?.map((m) =>
    m instanceof InstancedMesh
      ? [m.instanceMatrix.array]
      : ["position", "edges", "corners"].map((name) => m.geometry.attributes[name]?.array),
  )

/**
 * Builds a world round each spot that wants two tiles or more (with no tile in, then once every
 * tile it asks for is in) with each of those tiles alone, then with all but each one (of two tiles,
 * the same again), the tile source off (a read of any other tile throws): every chunk that builds,
 * a step an update, is the one a world with every tile in builds at once, so its pieces too came
 * whole from the tiles in, and lays its ground cover from them. Returns how many chunks built.
 */
export const buildsWithSomeTiles = (spots: ReadonlyArray<readonly [number, number]>): number => {
  // Planning the whole map's chunks takes a tenth of a second, half this check's time when each world
  // planned its own. A world narrows its plan's boxes, so each has a copy of them.
  const plan = chunkTiles(),
    newWorld = () => {
      providePlan({ ...plan, boxes: plan.boxes.slice() })
      return new World(new Group())
    }
  let built = 0
  try {
    for (const [x, y] of spots) {
      const focus = new Vector3(x, terrainY(x, y), -y),
        probe = newWorld()
      probe.update(focus, 0, 60, Infinity)
      const first = [...probe.wanted()]
      streamAround(probe, focus)
      const wanted = [...new Set([...first, ...probe.wanted()])]
      if (wanted.length < 2) continue
      for (const some of [
        ...wanted.map((key) => [key]),
        ...(wanted.length === 2 ? [] : wanted.map((out) => wanted.filter((key) => key !== out))),
      ]) {
        setTileSource(undefined)
        for (const { i, j } of MAP.tiles) dropTile(`${i}_${j}`)
        for (const key of some) provideTile(tileFromDisk(key))
        const world = newWorld()
        world.groundCover = true
        for (const key of some) world.tileProvided(key)
        // A step an update, as a slow computer builds them; the covers then, which a budget of 0 never lays.
        while (world.update(focus, 0, 60, 0) > 0);
        world.update(focus, 0, 60, Infinity)
        built += world.loaded.size
        for (const [key, meshes] of world.loaded)
          assert.deepEqual(shapeOf(meshes), shapeOf(probe.loaded.get(key)), `chunk ${key}`)
        assert.ok(wanted.every((key) => some.includes(key) === isResident(key)))
        setTileSource(tileFromDisk)
      }
    }
  } finally {
    setTileSource(tileFromDisk)
  }
  return built
}
