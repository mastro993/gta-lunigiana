import assert from "node:assert/strict"
import { test } from "node:test"

import { BufferAttribute, Group, InstancedMesh, type Mesh, Vector2, Vector3 } from "three"

import { MAP } from "../../sim/map/index.ts"
import { setTileSource, tileFromDisk } from "../../sim/map/source.ts"
import { dropTile, provideTile } from "../../sim/map/tiles.ts"
import { CROSSINGS } from "../../sim/rail/crossings.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../sim/sky/calendar.ts"
import { SEASONAL, since } from "../../sim/sky/leaves.ts"
import { initialWeather } from "../../sim/sky/weather.ts"
import { QUARTER } from "../../sim/view.ts"
import { chunkTiles } from "../chunk-tiles.ts"
import {
  CHUNKS,
  chunkOf,
  exactBox,
  radiiFor,
  screenDistance,
  screenDistances,
  screenRects,
} from "../chunks.ts"
import { makeCrossings } from "../crossings.ts"
import {
  decalMaterial,
  linear,
  solidMaterial,
  terrainMaterial,
  treeMaterial,
  waterMaterial,
} from "../geometry.ts"
import { coverMaterial } from "../ground-cover/material.ts"
import { terrainY } from "../ground.ts"
import { SR445 } from "../mouths/__tests__/tunnels.ts"
import { PALETTE } from "../palette.ts"
import { viewAxes } from "../pipeline.ts"
import { glowMaterial } from "../sky/glow.ts"
import { SkyHost } from "../sky/host.ts"
import { lampsIn } from "../sky/lamps.ts"
import { makePost } from "../sky/post.ts"
import { SEASON_UNIFORMS } from "../sky/season.ts"
import { makeSplashes } from "../splashes.ts"
import { streamAround } from "../testing.ts"
import { SNAGS } from "../tree-models.ts"
import { World } from "../world.ts"

const count = CHUNKS.x * CHUNKS.y
/** Every chunk's box from its tiles' lowest and highest nodes (no tile read): it holds the exact one. */
const bound = chunkTiles().boxes
/** The exact boxes (`exactBox` reads the terrain) of the chunks measured so far, as a whole-map build would measure them. */
const exact = new Float32Array(count * 6),
  measured = new Set<number>()
const REACH = 60
const ground = (x: number, y: number) => new Vector3(x, terrainY(x, y), -y)
/**
 * Chunk keys within `radius` screen metres of `focus` for a view turned `yaw`, by their exact boxes. Only a chunk whose
 * bound box is that near can be, so only those are measured: the tiles read are those round the view, never the whole map.
 */
const within = (focus: Vector3, radius: number, yaw = 0): Array<number> => {
  const { right, up } = viewAxes(yaw),
    r = focus.dot(right),
    u = focus.dot(up)
  const d = screenDistances(
    screenRects(bound, right, up, new Float32Array(count * 4)),
    r,
    u,
    new Float32Array(count),
  )
  return [...d.keys()].filter((key) => {
    if (d[key]! > radius) return false
    if (!measured.has(key)) {
      exactBox(exact, key)
      measured.add(key)
    }
    // As `screenDistances` holds them: 32-bit floats.
    return Math.fround(screenDistance(exact, key, right, up, r, u)) <= radius
  })
}

// First, before any test has drawn a platform, a crossing or a canopy (each built on its first draw).
test("world streaming: making the world and the crossings' nodes reads no map tile: a host has none in memory yet", () => {
  setTileSource(undefined)
  for (const { i, j } of MAP.tiles) dropTile(`${i}_${j}`)
  try {
    const world = new World(new Group()),
      crossings = makeCrossings(new Group())
    const { x, y } = MAP.spawns.player
    world.update(new Vector3(x, 0, -y), 0, REACH, Infinity)
    assert.equal(world.loaded.size, 0)
    assert.ok(world.wanted().size > 0, "it says which tiles it wants")
    crossings.draw(
      CROSSINGS.map(() => ({ phase: "open", since: 0, from: 0, demanded: 0 })),
      0,
    )
    assert.ok(crossings.boxes.every((box) => box === undefined || !box.placed))
  } finally {
    setTileSource(tileFromDisk)
  }
})

test("world streaming: nearest chunk first on a tight budget, everything in the load radius on a free one", () => {
  const parent = new Group(),
    world = new World(parent),
    stumps = parent.children.length // drawn all along, in no chunk
  const { x, y } = MAP.spawns.player,
    focus = ground(x, y)
  world.update(focus, 0, REACH, 0)
  assert.equal(world.loaded.size, 0, "no tile handed over yet: nothing builds")
  for (const key of world.wanted()) world.tileProvided(key)
  assert.equal(
    world.update(focus, 0, REACH, 0),
    1,
    "a zero budget still runs a step, its chunk under way",
  )
  assert.equal(world.loaded.size, 0)
  while (world.loaded.size === 0) world.update(focus, 0, REACH, 0)
  assert.equal(world.loaded.size, 1)
  assert.ok(within(focus, 0).includes([...world.loaded.keys()][0]!), "the one under the focus")
  // Once its base is in, a chunk wants the tiles its pieces read too: handed them, a free budget builds them all.
  streamAround(world, focus, 0, REACH)
  assert.deepEqual(
    [...world.loaded.keys()].sort((a, b) => a - b),
    within(focus, radiiFor(REACH).load),
  )
  assert.equal(
    parent.children.length,
    [...world.loaded.values()].reduce((n, meshes) => n + meshes.length, stumps),
  )
})

test("world streaming: a quarter turn of the view builds what the turned view shows", () => {
  const parent = new Group(),
    world = new World(parent)
  const { x, y } = MAP.spawns.player,
    focus = ground(x, y),
    { load } = radiiFor(REACH)
  streamAround(world, focus)
  const turned = within(focus, load, QUARTER)
  assert.ok(
    turned.some((key) => !world.loaded.has(key)),
    "the turned view needs chunks the home view did not",
  )
  streamAround(world, focus, QUARTER)
  for (const key of turned) assert.ok(world.loaded.has(key), `chunk ${key} built`)
})

test("world streaming: small moves keep chunks (hysteresis), leaving frees their geometry but not the shared tree models", () => {
  const parent = new Group(),
    world = new World(parent)
  const { x, y } = MAP.spawns.player
  streamAround(world, ground(x, y))
  const before = new Map(world.loaded)
  // Moving a little past the load radius builds new chunks but drops none.
  streamAround(world, ground(x + 100, y))
  for (const key of before.keys()) assert.ok(world.loaded.has(key), `chunk ${key} kept`)

  const freed = new Set<object>()
  const meshes: Array<Mesh> = [...before.values()].flat()
  const trees = meshes.filter((m): m is InstancedMesh => m instanceof InstancedMesh)
  assert.ok(trees.length > 0, "the spawn area has trees")
  for (const m of meshes) {
    if (m instanceof InstancedMesh) m.addEventListener("dispose", () => freed.add(m))
    else m.geometry.addEventListener("dispose", () => freed.add(m))
  }
  for (const t of trees)
    t.geometry.addEventListener("dispose", () => assert.fail("shared tree shape disposed"))

  world.update(ground(x + 2000, y + 1500), 0, REACH, Infinity)
  for (const key of before.keys()) assert.ok(!world.loaded.has(key), `chunk ${key} dropped`)
  assert.equal(freed.size, meshes.length, "every mesh of every dropped chunk freed")
  assert.ok(meshes.every((m) => m.parent === null))
})

test("world streaming: the clock moved across the seasons turns the woods in their shaders, and builds no chunk again", () => {
  const parent = new Group(),
    world = new World(parent),
    sky = new SkyHost(new Group(), { reduced: () => false })
  const { x, y } = MAP.spawns.player,
    focus = ground(x, y)
  streamAround(world, focus)
  const meshes = [...parent.children]
  const renderer = {
    shadowMap: { autoUpdate: true, needsUpdate: false },
    setClearColor: () => {},
  }
  const view = {
    focus,
    yaw: 0,
    texelsPerMetre: 8,
    view: new Vector2(427, 240),
    post: makePost(),
    splashes: makeSplashes(),
  }
  // Whether the chestnut at 400 m wears its leaves, as its shader reads the fronts (`seasonInLeaf`, render/sky/season).
  const inLeaf = () => {
    const [out, fall] = [
      SEASON_UNIFORMS.uLeafOut.value[SEASONAL.indexOf("chestnut")]!,
      SEASON_UNIFORMS.uLeafFall.value,
    ]
    return (
      since({ z: out.x, rate: out.y }, 400, 0) >= 0 &&
      since({ z: fall.x, rate: fall.y }, 400, 0) < 0
    )
  }
  // A frame at 10:00 on each day, as the dev clock jumps there: the sky drawn, then the world streamed.
  const frame = (month: number, day: number) => {
    const t = utcFromRome(daysFromCivil(2027, month, day) * DAY + 10 * 3600)
    sky.sky(t, 1, initialWeather(t, 1), 0, 0.04, 0)
    sky.draw(view, renderer)
    return { built: world.update(focus, 0, REACH, Infinity), leaves: inLeaf() }
  }
  assert.deepEqual(
    [frame(1, 15), frame(7, 15), frame(12, 1), frame(5, 20)],
    [
      { built: 0, leaves: false },
      { built: 0, leaves: true },
      { built: 0, leaves: false },
      { built: 0, leaves: true },
    ],
  )
  assert.deepEqual(parent.children, meshes, "the same meshes all year")
})

test("world streaming: the spawn view's chunks glow at night (window panes and lantern glass, one unlit mesh per chunk, no shadows)", () => {
  const parent = new Group(),
    world = new World(parent)
  const { x, y } = MAP.spawns.player
  streamAround(world, ground(x, y))
  const glow = [...world.loaded.values()].flatMap((meshes) =>
    meshes.filter((m) => m.material === glowMaterial),
  )
  assert.ok(
    glow.length > 0 && glow.length <= world.loaded.size,
    `${glow.length} glow meshes in ${world.loaded.size} chunks`,
  )
  assert.ok(glow.every((m) => !m.castShadow && !m.receiveShadow))
  // Every lamp within 60 m is in a loaded chunk. A lantern's glass is a box with a top and a bottom
  // (4 level triangles); window panes are upright.
  let lamps = 0
  lampsIn(x - 60, y - 60, x + 60, y + 60, () => lamps++)
  assert.ok(lamps > 0, "street lamps around the station")
  const level = glow.reduce((n, m) => {
    const normal = m.geometry.getAttribute("normal")
    for (let i = 0; i < normal.count; i += 3) if (Math.abs(normal.getY(i)) > 0.99) n++
    return n
  }, 0)
  assert.ok(level / 4 >= lamps, `${level / 4} lantern glasses drawn, ${lamps} lamps within 60 m`)
})

test("world streaming: rivers draw in their own water mesh (no snow on them), roads and rail in the decal one, trees with the swaying material", () => {
  const parent = new Group(),
    world = new World(parent)
  const { x, y } = MAP.spawns.player
  streamAround(world, ground(x, y))
  const meshes = [...world.loaded.values()].flat()
  const colours = (m: Mesh): Set<string> => {
    const c = m.geometry.getAttribute("color"),
      seen = new Set<string>()
    for (let i = 0; i < c.count; i += 3)
      seen.add(`${c.getX(i).toFixed(4)},${c.getY(i).toFixed(4)},${c.getZ(i).toFixed(4)}`)
    return seen
  }
  const water = new Set(
    [PALETTE.waterShallow, PALETTE.waterDeep].map((hex) =>
      linear(hex)
        .map((v) => v.toFixed(4))
        .join(","),
    ),
  )
  const rivers = meshes.filter((m) => m.material === waterMaterial),
    decals = meshes.filter((m) => m.material === decalMaterial)
  assert.ok(
    rivers.length > 0 && decals.length > 0,
    `the Lucido and the roads by the station: ${rivers.length} water, ${decals.length} decal meshes`,
  )
  assert.ok(
    rivers.every((m) => [...colours(m)].every((c) => water.has(c)) && !m.castShadow),
    "the water mesh holds only water",
  )
  assert.ok(
    decals.every((m) => [...colours(m)].every((c) => !water.has(c))),
    "the decal mesh holds no water",
  )
  const trees = meshes.filter((m): m is InstancedMesh => m instanceof InstancedMesh)
  assert.ok(trees.length > 0 && trees.every((m) => m.material === treeMaterial))
  // A chunk's tree mesh draws its model itself.
  const snags = new Set<unknown>(Object.values(SNAGS))
  for (const t of trees) {
    const canopy = t.geometry.getAttribute("canopy")
    const values = new Set(Array.from({ length: canopy.count }, (_, i) => canopy.getX(i)))
    assert.deepEqual(
      [...values].sort((a, b) => a - b),
      snags.has(t.geometry) ? [0] : [0, 1],
      "the trunk stays, the crown sways; a snag has none",
    )
  }
  assert.ok(
    meshes
      .filter(
        (m) =>
          !(m instanceof InstancedMesh) &&
          m.material !== glowMaterial &&
          m.material !== waterMaterial &&
          m.material !== decalMaterial,
      )
      .every((m) => m.material === solidMaterial || m.material === terrainMaterial),
    "buildings in the solid variant, the terrain in its own",
  )
  assert.ok(meshes.some((m) => m.material === terrainMaterial))
})

// Regression: the bore walls stood in the solid mesh, which casts shadows, under a hill that casts
// none, so a low sun threw a wall's shadow through the hill onto lit ground past it.
test("world streaming: the SR445's tunnel by Groppoli: its bore walls in a mesh of their own, the solid's material, casting no shadow", () => {
  const parent = new Group(),
    world = new World(parent)
  streamAround(world, ground(SR445.x, SR445.y))
  const buried = [...world.loaded.values()]
      .flat()
      .filter((m) => m.material === solidMaterial && !m.castShadow),
    dark = linear(PALETTE.tunnelDark)
      .map((v) => v.toFixed(4))
      .join(",")
  assert.ok(buried.length > 0, "the tunnel's chunks hold its walls")
  for (const m of buried) {
    assert.ok(m.receiveShadow, "they still receive shadows, as the solid does")
    const c = m.geometry.getAttribute("color")
    for (let i = 0; i < c.count; i++)
      assert.equal(
        `${c.getX(i).toFixed(4)},${c.getY(i).toFixed(4)},${c.getZ(i).toFixed(4)}`,
        dark,
        "nothing but the bore's dark walls",
      )
  }
})

test("world streaming: the railway in its layers: a crossing's panel, rails and stop lines in the decal mesh, its housings and the ballast bed in the solid one; a platform's yellow line a decal, its name board solid", () => {
  const has = (meshes: ReadonlyArray<Mesh>, hex: number) => {
    // The meshes hold 32-bit colours.
    const [r, g, b] = linear(hex).map(Math.fround) as [number, number, number]
    return meshes.some((m) => {
      const c = m.geometry.getAttribute("color")
      for (let i = 0; i < c.count; i += 3)
        if (c.getX(i) === r && c.getY(i) === g && c.getZ(i) === b) return true
      return false
    })
  }
  const riolo = MAP.railway.crossings.find((c) => MAP.roads[c.road]!.name === "Via Riolo")!
  for (const [at, decals, solids] of [
    [
      riolo,
      [PALETTE.crossingPanel, PALETTE.railHead, PALETTE.marbleWhite, PALETTE.railSteel],
      [PALETTE.barrierWhite, PALETTE.signalBlack, PALETTE.ballast],
    ],
    [
      MAP.pois.find((p) => p.kind === "railway=stop" && p.name === "Gragnola")!,
      [PALETTE.signYellow],
      [PALETTE.rfiBlue, PALETTE.kerb, PALETTE.canopyGrey],
    ],
  ] as const) {
    const world = new World(new Group())
    streamAround(world, ground(at.x, at.y))
    const meshes = [...world.loaded.values()].flat()
    for (const hex of decals)
      assert.ok(
        has(
          meshes.filter((m) => m.material === decalMaterial),
          hex,
        ),
        `decal ${hex.toString(16)}`,
      )
    for (const hex of solids)
      assert.ok(
        has(
          meshes.filter((m) => m.material === solidMaterial),
          hex,
        ),
        `solid ${hex.toString(16)}`,
      )
  }
})

test("world streaming: a chunk builds only once every tile its build reads is in, and goes when one of them goes", () => {
  // Round the origin, where four tiles meet by Monzone's station.
  const focus = ground(0, 0),
    { load } = radiiFor(REACH)
  const world = new World(new Group())
  world.update(focus, 0, REACH, Infinity)
  const wanted = [...world.wanted()],
    every = within(focus, load)
  // With no tile in, each chunk wants its base, the tiles under its square; what its pieces read past it, once that is in.
  assert.deepEqual(wanted.toSorted(), ["-1_-1", "-1_0", "0_-1", "0_0"])
  // Every tile but one in, that one out of memory and nowhere to read it from: a build reading it throws.
  const out = "0_0"
  for (const key of wanted) if (key !== out) world.tileProvided(key)
  setTileSource(undefined)
  dropTile(out)
  try {
    world.update(focus, 0, REACH, Infinity)
    const partial = [...world.loaded.keys()]
    assert.ok(partial.length > 0, "the chunks that read only the tiles in build")
    assert.ok(partial.length < every.length, "the ones that read the tile out do not")
    // In again: the rest build, and the world is the one a host with every tile in streams.
    setTileSource(tileFromDisk)
    provideTile(tileFromDisk(out))
    world.tileProvided(out)
    world.update(focus, 0, REACH, Infinity)
    assert.deepEqual(
      [...world.loaded.keys()].toSorted((a, b) => a - b),
      every,
    )
    // Out again: the chunks that read it go, the others stay.
    world.tileDropped(out)
    dropTile(out)
    assert.deepEqual(
      [...world.loaded.keys()].toSorted((a, b) => a - b),
      partial.toSorted((a, b) => a - b),
    )
  } finally {
    setTileSource(tileFromDisk)
  }
})

/** A built chunk's meshes as their vertices (a tree mesh's instances). */
const shapes = (world: World) =>
  new Map(
    [...world.loaded].map(([key, meshes]) => [
      key,
      meshes.map((m) =>
        m instanceof InstancedMesh
          ? m.instanceMatrix.array
          : m.geometry.getAttribute("position").array,
      ),
    ]),
  )

test("world streaming: handed its tiles in either order, or one let go and handed back, a world builds the same chunks, vertex for vertex", () => {
  // Round the origin, where the roads and rivers crossing the seams lie in every tile they come near.
  const focus = ground(0, 0),
    first = new World(new Group())
  streamAround(first, focus)
  const keys = [...first.wanted()].toSorted(),
    second = new World(new Group())
  assert.ok(keys.length >= 4, keys.join(" "))
  for (const key of keys.toReversed()) second.tileProvided(key)
  second.update(focus, 0, REACH, Infinity)
  assert.deepEqual(shapes(second), shapes(first))
  // Let go, a tile takes only the pieces no other tile in holds: the chunks that do not read it build again the same with
  // it out (their roads across the seam still the other tiles'); back in, the world is the first one again.
  second.tileDropped("0_0")
  second.update(ground(2000, 1500), 0, REACH, Infinity)
  assert.equal(second.loaded.size, 0, "every chunk dropped")
  second.update(focus, 0, REACH, Infinity)
  const without = shapes(second)
  assert.ok(without.size > 0 && without.size < first.loaded.size, `${without.size} chunks`)
  for (const [key, meshes] of without) assert.deepEqual(meshes, shapes(first).get(key))
  second.tileProvided("0_0")
  second.update(focus, 0, REACH, Infinity)
  assert.deepEqual(shapes(second), shapes(first))
})

test("world streaming: a chunk's meshes let their arrays go once uploaded, keeping the bounding sphere culling reads, and after a lost WebGL context every chunk in view builds again, vertex for vertex", () => {
  const parent = new Group(),
    world = new World(parent),
    stumps = parent.children.length // drawn all along, in no chunk
  const { x, y } = MAP.spawns.player,
    focus = ground(x, y)
  streamAround(world, focus)
  const before = shapes(world)
  // The tree meshes' models are shared (tree-models.test.ts): here, every chunk's own geometry.
  const own = [...world.loaded.values()].flat().filter((m) => !(m instanceof InstancedMesh))
  const spheres = own.map((m) => {
    const copy = m.geometry.clone()
    copy.boundingSphere = null
    copy.computeBoundingSphere()
    return copy.boundingSphere!
  })
  // What three calls once it has copied an attribute to the GPU.
  for (const m of own)
    for (const attribute of Object.values(m.geometry.attributes)) {
      assert.ok(attribute instanceof BufferAttribute)
      attribute.onUploadCallback()
    }
  for (const [k, m] of own.entries()) {
    for (const [name, { array }] of Object.entries(m.geometry.attributes))
      assert.equal(array, null, `${name} left the heap`)
    assert.ok(m.geometry.boundingSphere?.equals(spheres[k]!), "the sphere culling reads is kept")
  }
  // A lost context takes the buffers with it: every chunk goes, and builds again as it was.
  world.contextLost()
  assert.equal(world.loaded.size, 0)
  assert.equal(parent.children.length, stumps)
  world.update(focus, 0, REACH, Infinity)
  assert.deepEqual(shapes(world), before)
})

/** The ground cover's meshes under `parent`, and each one's spots, in the order they were added. */
const covers = (parent: Group) =>
  parent.children
    .filter((m): m is Mesh => (m as Mesh).material === coverMaterial)
    .map((m) => ({ mesh: m, spots: m.geometry.getAttribute("spot").array }))

test("world streaming: with Ground cover on, every built chunk lays its tufts, flowers and stones; off, they go at once and are freed; a dropped chunk's go with it; their spots let go once uploaded, and after a lost WebGL context they lay again as they were", () => {
  const parent = new Group(),
    world = new World(parent),
    stumps = parent.children.length // drawn all along, in no chunk
  const { x, y } = MAP.spawns.player,
    focus = ground(x, y)
  streamAround(world, focus)
  assert.equal(covers(parent).length, 0, "off at first: no cover")
  world.groundCover = true
  // Behind the paused settings: everything in memory at once, nothing built again.
  const built = new Map(world.loaded)
  assert.ok(world.update(focus, 0, REACH, Infinity) > 0)
  assert.deepEqual(new Map(world.loaded), built)
  const laid = covers(parent)
  assert.ok(laid.length > 0, "the spawn's village grows cover")
  assert.equal(world.update(focus, 0, REACH, Infinity), 0, "each chunk lays its cover once")
  const freed = new Set<object>()
  for (const { mesh } of laid) mesh.geometry.addEventListener("dispose", () => freed.add(mesh))
  world.groundCover = false
  assert.equal(covers(parent).length, 0)
  assert.equal(freed.size, laid.length, "every cover mesh freed")
  assert.deepEqual(new Map(world.loaded), built, "the chunks stay")
  world.groundCover = true
  world.update(focus, 0, REACH, Infinity)
  const again = covers(parent)
  assert.deepEqual(
    again.map(({ spots }) => spots),
    laid.map(({ spots }) => spots),
    "laid again as it was",
  )
  // Once uploaded, a mesh's spots leave the heap; the shape it shares with every chunk stays for the next to copy.
  for (const { mesh } of again) {
    const { spot, position } = mesh.geometry.attributes
    assert.ok(spot !== undefined && !(spot instanceof BufferAttribute))
    assert.ok(position instanceof BufferAttribute)
    spot.data.onUploadCallback()
    position.onUploadCallback()
    assert.equal(spot.array, null)
    assert.ok(position.array.length > 0, "the shape kept")
    assert.ok(mesh.geometry.boundingSphere !== null && !mesh.castShadow && mesh.receiveShadow)
  }
  world.contextLost()
  assert.equal(parent.children.length, stumps)
  world.update(focus, 0, REACH, Infinity)
  assert.deepEqual(
    covers(parent).map(({ spots }) => spots),
    laid.map(({ spots }) => spots),
  )
  // Leaving: the dropped chunks' cover goes with them.
  const gone = new Set<object>(),
    mine = covers(parent)
  for (const { mesh } of mine) mesh.geometry.addEventListener("dispose", () => gone.add(mesh))
  world.update(ground(x + 2000, y + 1500), 0, REACH, Infinity)
  assert.equal(gone.size, mine.length)
  assert.ok(mine.every(({ mesh }) => mesh.parent === null))
})

test("world streaming: the ground cover lays nearest the focus first, not in the order its chunks were built", () => {
  const parent = new Group(),
    world = new World(parent)
  const { x, y } = MAP.spawns.player
  // Built round the spawn first, then round a point 300 m east: the chunks there come last.
  streamAround(world, ground(x, y))
  const focus = ground(x + 300, y)
  streamAround(world, focus)
  world.groundCover = true
  world.update(focus, 0, REACH, Infinity)
  // Each cover mesh's chunk's screen distance from the focus, as the world measures it: the first is the least.
  const { right, up } = viewAxes(0)
  const distance = ({ mesh }: { readonly mesh: Mesh }) => {
    const { x: cx, z: cz } = mesh.geometry.boundingSphere!.center,
      key = chunkOf(cx, -cz)
    if (!measured.has(key)) {
      exactBox(exact, key)
      measured.add(key)
    }
    return screenDistance(exact, key, right, up, focus.dot(right), focus.dot(up))
  }
  const laid = covers(parent).map(distance)
  assert.ok(laid.length > 0, "cover laid")
  assert.equal(laid[0], Math.min(...laid), "the nearest chunk's cover first")
  assert.ok(laid.some((d) => d > laid[0]!))
})
