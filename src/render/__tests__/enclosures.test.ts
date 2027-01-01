import assert from "node:assert/strict"
import { test } from "node:test"

import { Group, Vector3 } from "three"

import { MAP } from "../../sim/map/index.ts"
import { ENCLOSURE_HEIGHTS, type EnclosureKind } from "../../sim/map/kinds.ts"
import { tilesOver, tileVectors } from "../../sim/map/tiles.ts"
import { chunkOf } from "../chunks.ts"
import { enclosurePiece } from "../enclosures.ts"
import { emptySink } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { barrierPiece } from "../pieces.ts"
import { residentAround, streamAround } from "../testing.ts"
import { World } from "../world.ts"

const { x, y } = MAP.spawns.player
residentAround([{ x, y }], 100)
const PTS = [x, y, x + 12, y, x + 12, y + 8]
const KINDS = Object.keys(ENCLOSURE_HEIGHTS) as ReadonlyArray<EnclosureKind>

/** The corners of what `piece` draws in the solid layer, map x, map y and height over the terrain there, m. */
const cornersOf = (piece: ReturnType<typeof enclosurePiece>) => {
  const sink = emptySink()
  piece.draw(() => sink, 0, 1)
  const { position } = sink.solid
  return Array.from({ length: position.length / 3 }, (_, i) => {
    const [cx, h, z] = [position[3 * i]!, position[3 * i + 1]!, position[3 * i + 2]!]
    return { x: cx, y: -z, over: h - terrainY(cx, -z) }
  })
}

test("a garden wall, a fence and a hedge stand their kind's height over the terrain, or OSM's, their foot under it", () => {
  for (const kind of KINDS)
    for (const height of [undefined, 2.4]) {
      const corners = cornersOf(
          enclosurePiece({ kind, pts: PTS, ...(height === undefined ? {} : { height }) }),
        ),
        top = Math.max(...corners.map((c) => c.over)),
        // The terrain across the line may slope by a little under a wall's half thickness.
        want = height ?? ENCLOSURE_HEIGHTS[kind]
      assert.ok(Math.abs(top - want) < 0.25, `${kind}: ${top.toFixed(2)} m over the ground`)
      assert.ok(Math.min(...corners.map((c) => c.over)) < -0.2, `${kind}: its foot`)
      for (const c of corners)
        assert.ok(
          c.x > x - 0.7 && c.x < x + 12.7 && c.y > y - 0.7 && c.y < y + 8.7,
          `${kind}: a corner off its line`,
        )
    }
})

test("a fence is seen through: between its kerb and its rails nothing but posts stands", () => {
  const corners = cornersOf(enclosurePiece({ kind: "fence", pts: [x, y, x + 12, y] }))
  // The posts stand every 2 m; between them, over the kerb and under the lower rail, no corner.
  const between = corners.filter((c) => {
    const off = Math.abs(((c.x - x + 1) % 2) - 1)
    return off > 0.2 && c.over > 0.45 && c.over < 0.7
  })
  assert.deepEqual(between, [])
})

test("a gap in a hedge changes only the steps it reaches, so each chunk's part of it is drawn alone", () => {
  const drawn = (gaps: boolean) => {
    const parts = new Map<number, ReturnType<typeof emptySink>>()
    enclosurePiece(
      { kind: "hedge", pts: [x, y, x + 40, y] },
      gaps
        ? () => [
            [0, 0.45],
            [0.5, 1],
          ]
        : undefined,
    ).draw(
      (mx) => {
        const key = Math.round(mx - x)
        if (!parts.has(key)) parts.set(key, emptySink())
        return parts.get(key)!
      },
      0,
      0,
    )
    return new Map([...parts].map(([key, sink]) => [key, [...sink.solid.position]]))
  }
  const whole = drawn(false),
    broken = drawn(true)
  assert.deepEqual([...broken.keys()], [...whole.keys()])
  for (const [middle, position] of whole)
    // The gap runs from 18 to 20 m along, in the step of 16–20 m.
    if (middle === 18) assert.notDeepEqual(broken.get(middle), position)
    else assert.deepEqual(broken.get(middle)?.slice(0, 9), position.slice(0, 9), `${middle} m`)
})

test("a breach leaves what a world built with it draws, chunk by chunk", () => {
  // A long hedge near Aulla over two chunks, the breach in one of them.
  const { pts } = tilesOver(-11200, 4400, -11100, 4500)
      .flatMap((key) => tileVectors(key).barriers.items)
      .find(({ kind, pts: line }) => {
        const [ax, ay, bx, by] = [line[0]!, line[1]!, line[2]!, line[3]!]
        return (
          kind === "hedge" &&
          Math.hypot(bx - ax, by - ay) > 24 &&
          chunkOf(ax, ay) !== chunkOf(ax + (bx - ax) * 0.6, ay + (by - ay) * 0.6)
        )
      })!,
    [ax, ay, bx, by] = [pts[0]!, pts[1]!, pts[2]!, pts[3]!],
    at = { x: ax + (bx - ax) * 0.6, y: ay + (by - ay) * 0.6 },
    breaches = [{ ...at, r: 1.25, since: 0 }],
    focus = new Vector3(at.x, terrainY(at.x, at.y), -at.y)
  const later = new World(new Group()),
    fresh = new World(new Group()),
    before = new World(new Group())
  for (const world of [later, before]) streamAround(world, focus)
  later.breach(breaches, 0)
  fresh.breach(breaches, 0)
  streamAround(fresh, focus)
  const drawn = (world: World) =>
    new Map(
      [...world.loaded].map(([key, meshes]) => [
        key,
        meshes.map((mesh) => [...mesh.geometry.getAttribute("position").array]),
      ]),
    )
  assert.deepEqual(drawn(later), drawn(fresh))
  assert.notDeepEqual(drawn(later), drawn(before))
})

test("every kind of enclosure and the city walls have a piece, a guard rail, a cliff and a breakwater none", () => {
  for (const kind of [...KINDS, "city_wall"])
    assert.ok(barrierPiece({ kind, pts: PTS }) !== undefined, kind)
  for (const kind of ["guard_rail", "cliff", "breakwater"])
    assert.equal(barrierPiece({ kind, pts: PTS }), undefined, kind)
})
