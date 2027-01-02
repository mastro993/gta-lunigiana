/**
 * The static world, streamed around the camera focus in the chunks of render/chunks. A built
 * chunk is one terrain mesh, one solid mesh (buildings, roofs, bridges, platforms, street-lamp
 * brackets), one buried mesh (the road tunnels' walls: the solid's material, casting no shadow, as the
 * terrain over them casts none), one decal mesh (roads, rail), one water mesh (rivers and streams), one glow mesh
 * (window panes and lantern glass, lit at night) and an InstancedMesh per tree model it holds; empty layers
 * make no mesh. While the Ground cover switch is on (`groundCover`), each built chunk lays its ground cover too, a
 * mesh per kind it grows (render/ground-cover), after the chunks in the same budget. As each map tile comes into memory (`tileProvided`) its buildings, roads and rivers
 * become pieces and its trees are bucketed per chunk (render/pieces, render/trees), so a build reads
 * only its own; the railway, stations, lamps and lifts are pieces from the start. Each frame finds
 * the chunks in reach by the boxes round blocks of them (`chunksWithin` in render/chunk-tiles), so
 * its cost does not grow with the map. A chunk builds once every tile its build reads is in, which
 * it knows once the tiles its pieces come from are (render/chunk-tiles). A build stops between two of
 * its steps when the frame's time is up and goes on in the next, its chunk joining the scene whole.
 * Dynamic actors are not here (see render/index.ts).
 *
 * @module render/world
 */
import {
  BufferAttribute,
  InstancedMesh,
  Mesh,
  type BufferGeometry,
  type Material,
  type Object3D,
  type Vector3,
} from "three"

import type { Made } from "../sim/breaches.ts"
import { finished } from "../sim/map/format/sections.ts"
import { tileLamps, tileVectors } from "../sim/map/tiles.ts"
import { readyWater } from "../sim/water/rivers.ts"
import { chunksWithin, takePlan } from "./chunk-tiles.ts"
import { CHUNKS, chunkOf, exactBox, plan, radiiFor, screenDistance } from "./chunks.ts"
import { FelledTrees } from "./felled.ts"
import {
  decalMaterial,
  emptySink,
  type Sink,
  solidMaterial,
  terrainMaterial,
  treeMaterial,
  waterMaterial,
} from "./geometry.ts"
import { chunkCover, freeScratch } from "./ground-cover/index.ts"
import { terrainY } from "./ground.ts"
import { Pieces } from "./pieces.ts"
import { BEHIND, viewAxes } from "./pipeline.ts"
import { GHOST_LAYER } from "./see-through.ts"
import { glowMaterial } from "./sky/glow.ts"
import { terrainChunk } from "./terrain.ts"
import { followThroats } from "./throats.ts"
import { thrownSink } from "./thrown.ts"
import { bucketTileTrees, chunkTrees, treeSteps } from "./trees.ts"
import { poolWater } from "./water.ts"

/**
 * A chunk's mesh of `geometry`, kept on the GPU as the tree models are (`onGpu` in render/tree-models): it keeps the
 * bounding sphere culling reads, and its arrays leave the heap once three has uploaded them, as nothing on the CPU reads
 * them after. A lost WebGL context takes the buffers with it, so the world then builds the chunk again (`contextLost`).
 */
const staticMesh = (
  geometry: BufferGeometry,
  material: Material,
  cast: boolean,
  receive = true,
): Mesh => {
  geometry.computeBoundingSphere()
  for (const attribute of Object.values(geometry.attributes))
    if (attribute instanceof BufferAttribute)
      attribute.onUpload(() => {
        ;(attribute as { array: unknown }).array = null
      })
  const mesh = new Mesh(geometry, material)
  mesh.layers.enable(GHOST_LAYER)
  mesh.castShadow = cast
  mesh.receiveShadow = receive
  mesh.matrixAutoUpdate = false
  mesh.updateMatrix()
  return mesh
}

/** What a chunk draws (`Pieces.entries`) and the tiles its build reads (`needs` in render/chunk-tiles). */
interface Drawn {
  readonly entries: ReadonlyArray<number>
  readonly needs: ReadonlyArray<number>
}

/** A chunk's build under way: its steps, which give its meshes, in no scene yet and on no GPU. */
interface Building {
  readonly key: number
  readonly steps: Generator<void, Array<Mesh>>
}

/**
 * The streamed static world under `parent`; `update` it every frame with the camera focus. The
 * host hands it each map tile it takes into memory (`tileProvided`, after `provideTile`) and tells
 * it before letting one go (`tileDropped`, before `dropTile`); `wanted` says which tiles the chunks
 * in reach read.
 */
export class World {
  /** The meshes of every built chunk, by key. */
  readonly loaded = new Map<number, ReadonlyArray<Mesh>>()
  /** The build that waits for the next `update`, if one does. */
  private building: Building | undefined
  /** The ground cover of every built chunk that has laid it, by key: none while the switch is off. */
  private readonly covered = new Map<number, ReadonlyArray<Mesh>>()
  private readonly felled = new FelledTrees(this.loaded)
  private cover = false
  private readonly parent: Object3D
  private readonly tiles = takePlan()
  /** The pieces: the global ones from the start, those of each tile once it is in. */
  private readonly pieces = new Pieces(this.tiles)
  /** Per chunk, once every tile of its base is in: what it draws and reads (`drawnBy`). */
  private readonly drawn: Array<Drawn | undefined> = []
  /** Per tile, the chunks whose build reads it, of those whose needs are known. */
  private readonly readers: ReadonlyArray<Set<number>> = this.tiles.keys.map(() => new Set())
  /** Each chunk's box: from its tiles' lowest and highest nodes until its terrain is in, then exact (`exact`); the plan's own, which this world alone took. */
  private readonly boxes = this.tiles.boxes
  private readonly exact = new Uint8Array(CHUNKS.x * CHUNKS.y)
  /** Per tile (index into `MAP.tiles`): its trees by chunk once the host has handed it over. */
  private readonly trees: Array<ReturnType<typeof bucketTileTrees> | undefined> =
    this.tiles.keys.map(() => undefined)
  /** This frame's screen distance of every chunk in reach and every built one. */
  private readonly distances = new Map<number, number>()
  private readonly wanting = new Set<string>()
  private axes = viewAxes(0)
  /** The view yaw `axes` are for. */
  private yaw = Number.NaN
  /** The world under `parent`: its woods wear the day's season in their shaders (render/sky/season), so no chunk is built again for it. */
  constructor(parent: Object3D) {
    this.parent = parent
    parent.add(this.felled.stumps)
  }

  /** The trees lying felled, by id. */
  get down(): ReadonlySet<number> {
    return this.felled.down
  }

  /** Whether the built chunks lay their ground cover (the Ground cover switch). */
  get groundCover(): boolean {
    return this.cover
  }

  /**
   * Turned on, `update` lays the ground cover of every built chunk, nearest first, in its budget (behind the paused
   * settings, with none, all at once); turned off, every chunk's goes at once and its buffers and the lays' scratch are
   * freed.
   */
  set groundCover(on: boolean) {
    this.cover = on
    if (on) return
    for (const key of this.covered.keys()) this.dropCover(key)
    freeScratch()
  }

  /**
   * Streams around `focus` (three space) for a view turned `yaw` rad (see `PixelView.yaw`). `reach`
   * is how far from its centre the view shows, in screen metres (see `radiiFor`). Drops chunks
   * beyond the unload radius, then builds the missing ones within the load radius whose tiles are
   * all in, nearest first, until `budgetMs` is spent (always at least one step of one: a build the time
   * runs out on goes on in the next update, before any other, and is dropped once its chunk is no longer
   * to build), then, while the ground cover is on and time is left, lays that of the built chunks that
   * have none, nearest first; gives how many chunks it built and covers it laid, and one more while a
   * build is under way: 0 once nothing is left to do. The terrain is clipped by the throats in
   * sight nearest `focus` (render/throats).
   */
  update(focus: Vector3, yaw: number, reach: number, budgetMs: number): number {
    const start = performance.now(),
      spent = () => performance.now() - start >= budgetMs
    const { keys, base } = this.tiles
    followThroats(focus.x, -focus.z, reach)
    if (yaw !== this.yaw) {
      this.axes = viewAxes(yaw)
      this.yaw = yaw
    }
    const { right, up } = this.axes,
      r = focus.dot(right),
      u = focus.dot(up),
      radii = radiiFor(reach),
      distances = this.distances
    distances.clear()
    this.wanting.clear()
    for (const key of this.loaded.keys())
      distances.set(key, screenDistance(this.boxes, key, right, up, r, u))
    for (const key of chunksWithin(this.tiles, this.axes, r, u, radii.load)) {
      let d = screenDistance(this.boxes, key, right, up, r, u)
      if (this.exact[key] === 0 && this.tiles.terrain[key]!.every(this.isIn)) {
        exactBox(this.boxes, key)
        this.exact[key] = 1
        d = screenDistance(this.boxes, key, right, up, r, u)
        if (d > radii.load) continue
      }
      // Until its base is in, a chunk does not know what it draws: it wants its base, then what its pieces read too.
      const needs = this.drawnBy(key)?.needs
      // A chunk wholly behind the camera's near plane shows nowhere: built if its tiles are in (it may cast a shadow), but
      // never the reason to fetch one (the follow camera would swing such tiles in and out again and again).
      if (!this.behind(key, focus)) for (const n of needs ?? base[key]!) this.wanting.add(keys[n]!)
      if (!this.loaded.has(key) && needs?.every(this.isIn) === true) distances.set(key, d)
    }
    const { build, drop } = plan(distances, this.loaded, radii)
    for (const key of drop) this.drop(key)
    let built = 0
    const begun = this.building?.key
    if (begun !== undefined && !build.includes(begun)) this.building = undefined
    else if (begun !== undefined) build.sort((a, b) => Number(b === begun) - Number(a === begun))
    for (const key of build) {
      const { steps } = (this.building ??= { key, steps: this.build(key) })
      let step = steps.next()
      while (step.done !== true && !spent()) step = steps.next()
      if (step.done !== true) return built + 1
      this.building = undefined
      this.show(key, step.value)
      built++
      if (spent()) break
    }
    if (!this.cover || this.covered.size === this.loaded.size) return built
    const bare = [...this.loaded.keys()].filter((key) => !this.covered.has(key))
    bare.sort((a, b) => distances.get(a)! - distances.get(b)!)
    for (const key of bare) {
      if (spent()) break
      const meshes = chunkCover(
        key,
        this.tiles.terrain[key]!.map((t) => tileVectors(keys[t]!)),
      )
      if (meshes.length > 0) this.parent.add(...meshes)
      this.covered.set(key, meshes)
      built++
    }
    return built
  }

  /**
   * The gaps vehicles and blasts left in the fences and hedges, and the trees the blasts felled, as the sim has them (`Breaches`),
   * at sim time `now` (s): the built chunks where a gap was made or mended since the last call are built again at once and swapped,
   * so a car never drives through a fence still standing, and a build under way there starts again; the felled trees fall on where
   * they stand in theirs.
   */
  breach(breaches: ReadonlyArray<Made>, now: number): void {
    for (const key of this.pieces.setBreaches(breaches)) {
      if (this.building?.key === key) this.building = undefined
      if (!this.loaded.has(key)) continue
      const meshes = finished(this.build(key))
      this.drop(key)
      this.show(key, meshes)
    }
    this.felled.update(breaches, now)
  }

  /** Whether chunk `key`'s box lies wholly behind the near plane of the camera looking at `focus` (`BEHIND`). */
  private behind(key: number, focus: Vector3): boolean {
    const { back } = this.axes,
      b = this.boxes,
      k = 6 * key
    // Three space is (x, height, −y): the box corner nearest the camera along `back`.
    const nearest =
      Math.min(b[k]! * back.x, b[k + 1]! * back.x) +
      Math.min(b[k + 4]! * back.y, b[k + 5]! * back.y) +
      Math.min(-b[k + 2]! * back.z, -b[k + 3]! * back.z)
    return nearest > focus.dot(back) + BEHIND
  }

  /** What chunk `key` draws and the tiles its build reads, worked out the first time every tile of its base is in; undefined until then. */
  private drawnBy(key: number): Drawn | undefined {
    let drawn = this.drawn[key]
    if (drawn !== undefined || !this.tiles.base[key]!.every(this.isIn)) return drawn
    const entries = this.pieces.entries(key)
    const needs = this.tiles.needs(key, entries, (n) => this.pieces.piece(entries[n]!))
    this.drawn[key] = drawn = { entries, needs }
    for (const t of needs) this.readers[t]!.add(key)
    return drawn
  }

  /**
   * The keys of the tiles the chunks within the load radius read and that show in the view, as far as their boxes and
   * needs are known yet (until its base is in, a chunk wants that alone), as of the last `update`; the next one changes it.
   */
  wanted(): ReadonlySet<string> {
    return this.wanting
  }

  /** Tile `key` is in memory (`provideTile`): makes its pieces and buckets its trees, so the chunks it holds can build. */
  tileProvided(key: string): void {
    const t = this.tileIndex(key)
    if (this.trees[t] !== undefined) return
    this.trees[t] = bucketTileTrees(key)
    this.pieces.provide(t, tileVectors(key), tileLamps(key))
  }

  /**
   * Tile `key` is about to leave memory (`dropTile`): drops every chunk built or being built that read it, its pieces and its trees,
   * and forgets what the chunks it is the base of draw.
   */
  tileDropped(key: string): void {
    const t = this.tileIndex(key)
    if (this.trees[t] === undefined) return
    for (const chunk of this.readers[t]!) {
      if (this.building?.key === chunk) this.building = undefined
      if (this.loaded.has(chunk)) this.drop(chunk)
    }
    for (const chunk of this.tiles.bases[t]!) {
      for (const n of this.drawn[chunk]?.needs ?? []) this.readers[n]!.delete(chunk)
      this.drawn[chunk] = undefined
    }
    this.pieces.drop(t)
    this.trees[t] = undefined
  }

  /**
   * The WebGL context is lost, and every buffer with it: drops the build under way, every built chunk and its ground cover, whose arrays
   * left the heap once uploaded (`staticMesh`, `coverMesh` in render/ground-cover), so each builds and lays again (`update`)
   * for the restored context to upload.
   */
  contextLost(): void {
    this.building = undefined
    for (const key of this.loaded.keys()) this.drop(key)
  }

  /** Whether tile `t` has been handed over (and not let go since). */
  private readonly isIn = (t: number): boolean => this.trees[t] !== undefined

  private tileIndex(key: string): number {
    const t = this.tiles.index.get(key)
    if (t === undefined) throw new Error(`map tile ${key} is not on this map`)
    return t
  }

  /** Chunk `key` is built: its `meshes` join the scene. */
  private show(key: number, meshes: ReadonlyArray<Mesh>): void {
    this.parent.add(...meshes)
    this.loaded.set(key, meshes)
  }

  /** Removes chunk `key`'s ground cover from the scene and frees it. */
  private dropCover(key: number): void {
    for (const mesh of this.covered.get(key) ?? []) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    this.covered.delete(key)
  }

  /** Removes chunk `key`'s meshes and its ground cover from the scene and frees them. */
  private drop(key: number): void {
    this.dropCover(key)
    for (const mesh of this.loaded.get(key) ?? []) {
      mesh.removeFromParent()
      // Tree models are shared by every chunk: an InstancedMesh frees only its instance buffers.
      if (mesh instanceof InstancedMesh) mesh.dispose()
      else mesh.geometry.dispose()
    }
    this.loaded.delete(key)
  }

  /**
   * Chunk `key`'s meshes, worked out in steps that read its tiles, its pieces and the breaches as they stand: where one
   * changes, whoever holds the steps drops them. Nothing is on the GPU until the meshes are drawn, so there is nothing to free.
   */
  private *build(key: number): Generator<void, Array<Mesh>> {
    const sink = emptySink(),
      elsewhere = thrownSink()
    const at = (x: number, y: number): Sink => (chunkOf(x, y) === key ? sink : elsewhere)
    const { entries, needs } = this.drawn[key]!
    for (const t of needs) yield* readyWater(this.tiles.keys[t]!)
    for (let n = 0; n < entries.length; n += 3) {
      this.pieces.piece(entries[n]!).draw(at, entries[n + 1]!, entries[n + 2]!)
      yield
    }
    poolWater(key, sink.water)
    yield
    const meshes: Array<Mesh> = [staticMesh(terrainChunk(key), terrainMaterial, false)]
    yield
    if (!sink.solid.empty) meshes.push(staticMesh(sink.solid.owned(terrainY), solidMaterial, true))
    yield
    if (!sink.buried.empty)
      meshes.push(staticMesh(sink.buried.owned(terrainY), solidMaterial, false))
    if (!sink.decal.empty) meshes.push(staticMesh(sink.decal.geometry(), decalMaterial, false))
    if (!sink.water.empty) meshes.push(staticMesh(sink.water.geometry(), waterMaterial, false))
    // Unlit: it neither casts nor receives (an unlit program has no use for the shadow map).
    if (!sink.glow.empty)
      meshes.push(staticMesh(sink.glow.owned(terrainY), glowMaterial, false, false))
    yield
    const trees = chunkTrees(needs.map((t) => [this.tiles.keys[t]!, this.trees[t]?.get(key)]))
    if (trees !== undefined) meshes.push(...(yield* treeSteps(trees, treeMaterial)))
    return meshes
  }
}
