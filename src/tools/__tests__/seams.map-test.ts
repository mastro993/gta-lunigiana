// Seam checks on the built maps (a map test: it reads every tile of both maps, so it grows with
// the map and stays out of `pnpm test`). Wherever two listed tiles meet, the terrain nodes they
// share are the same in both, and the walls carry on across the seam as the tile format stores
// them: each wall once, in the tile of its midpoint, found from either side within `walls.reach`. A
// road's z has no seam (the roads lie whole in the global file), and the ground under a road at a
// seam is read from the shared nodes alone.
import assert from "node:assert/strict"
import { test } from "node:test"

import { decodeMap } from "../../sim/map/format/global-file.ts"
import { decodeTile, type TileData, TILE_NODES } from "../../sim/map/format/tile-file.ts"
import { TILE, tileKey } from "../../sim/map/kinds.ts"
import { MAP_URL, readMapFile } from "../../sim/map/source.ts"
import { WALL, wallsSaying } from "../../sim/map/wall-list.ts"

const KINDS = ["walk", "shore", "drive"] as const

/** A built map's global file and its tiles by key, each decoded on its own (not joined). */
const load = (name: string) => {
  const global = decodeMap(readMapFile(new URL(`${name}.bin`, MAP_URL)))
  const tiles = new Map<string, TileData>()
  for (const { i, j } of global.tiles)
    tiles.set(
      tileKey(i, j),
      decodeTile(readMapFile(new URL(`${name}/${tileKey(i, j)}.bin`, MAP_URL))),
    )
  return { global, tiles }
}

const MAPS = ["monzone", "cesena"].map((name) => ({ name, ...load(name) }))

/** Every pair of listed tiles sharing a border: the east or north neighbour of each. */
const seams = (tiles: ReadonlyMap<string, TileData>) =>
  [...tiles.values()].flatMap((a) =>
    (
      [
        ["east", tiles.get(tileKey(a.i + 1, a.j))],
        ["north", tiles.get(tileKey(a.i, a.j + 1))],
      ] as const
    ).flatMap(([side, b]) => (b === undefined ? [] : [{ side, a, b }])),
  )

for (const { name, global, tiles } of MAPS) {
  test(`${name}: every node two tiles share has one height`, () => {
    const pairs = seams(tiles)
    assert.ok(pairs.length > 0)
    for (const { side, a, b } of pairs)
      for (let k = 0; k < TILE_NODES; k++) {
        const [ka, kb] =
          side === "east"
            ? [k * TILE_NODES + TILE_NODES - 1, k * TILE_NODES]
            : [(TILE_NODES - 1) * TILE_NODES + k, k]
        assert.equal(
          a.heights[ka],
          b.heights[kb],
          `${tileKey(a.i, a.j)} and its ${side} neighbour, node ${k} along the seam`,
        )
      }
  })

  test(`${name}: the walls carry on across every seam, each once and found from either side`, () => {
    const { reach } = global.walls
    const tileAt = (x: number, y: number) => [Math.floor(x / TILE), Math.floor(y / TILE)] as const
    for (const kind of KINDS) {
      // Every wall once, in one tile: none lost or doubled where it crosses a seam.
      const seen = new Uint8Array([...tiles.values()].reduce((n, t) => n + t.walls.ids.length, 0))
      for (const t of tiles.values())
        for (const k of wallsSaying(t.walls.flags, WALL[kind])) {
          const id = t.walls.ids[k]!
          assert.equal(seen[id], 0, `${kind} wall ${id} twice`)
          seen[id] = 1
        }
      const point = (x: number, y: number) => `${Math.round(x * 10)},${Math.round(y * 10)}`
      /** A tile's walls' ends: x, y and the wall's id. */
      const endsOf = function* (t: TileData) {
        const w = t.walls.flat
        for (const k of wallsSaying(t.walls.flags, WALL[kind])) {
          const id = t.walls.ids[k]!
          yield [w[4 * k]!, w[4 * k + 1]!, id] as const
          yield [w[4 * k + 2]!, w[4 * k + 3]!, id] as const
        }
      }
      // The ends of the walls that cross a seam, each with the tiles within reach of it: only the
      // walls touching those points are gathered (every wall's ends at once, by point, outgrow the
      // heap on Lunigiana's 220 tiles).
      const asked: Array<{ x: number; y: number; t: TileData; id: number; near: Array<TileData> }> =
        []
      for (const t of tiles.values()) {
        const ends = [...endsOf(t)]
        for (let e = 0; e < ends.length; e += 2) {
          if (
            String(tileAt(ends[e]![0], ends[e]![1])) ===
            String(tileAt(ends[e + 1]![0], ends[e + 1]![1]))
          )
            continue
          for (const [x, y, id] of [ends[e]!, ends[e + 1]!]) {
            const [i0, j0] = tileAt(x - reach, y - reach),
              [i1, j1] = tileAt(x + reach, y + reach)
            const near: Array<TileData> = []
            for (let j = j0; j <= j1; j++)
              for (let i = i0; i <= i1; i++) {
                const n = tiles.get(tileKey(i, j))
                if (n !== undefined) near.push(n)
              }
            asked.push({ x, y, t, id, near })
          }
        }
      }
      const wanted = new Set(asked.map(({ x, y }) => point(x, y)))
      /** The walls touching each asked point, by tile (ids). */
      const touching = new Map<TileData, Map<string, Array<number>>>()
      for (const t of tiles.values()) {
        const ends = new Map<string, Array<number>>()
        for (const [x, y, id] of endsOf(t)) {
          const p = point(x, y)
          if (wanted.has(p)) ends.set(p, [...(ends.get(p) ?? []), id])
        }
        touching.set(t, ends)
      }
      const ids = (from: Iterable<TileData>, p: string) =>
        [...from].flatMap((t) => touching.get(t)!.get(p) ?? []).toSorted((a, b) => a - b)
      for (const { x, y, t, id, near } of asked) {
        assert.ok(near.includes(t), `${kind} wall ${id}: its tile out of reach`)
        const p = point(x, y),
          all = ids(tiles.values(), p)
        assert.deepEqual(ids(near, p), all, `${kind} walls at (${x}, ${y})`)
        // The water's edge is closed outlines only: a wall that crosses a seam carries on.
        if (kind === "shore") assert.equal(all.length % 2, 0, `shore wall ends at (${x}, ${y})`)
      }
      if (kind !== "shore") assert.ok(asked.length > 0, `no ${kind} wall crosses a seam`)
    }
  })
}
