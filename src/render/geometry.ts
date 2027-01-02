/**
 * Geometry plumbing and the lit materials shared by the world and actor builders. Everything is
 * non-indexed with exactly `position`, `normal`, `color` (linear) and `code` (what the face is made
 * of, `render/material-code`, which its colour carries), so any two pieces merge into one draw call
 * and get faceted normals; only the tree models add theirs (`tree-models.ts`: `canopy`, the crown that holds snow, `leaf`, `axis` and `bend`, what the wind bends). Each material is a
 * surface-weather variant with its own program (`render/sky/surface`).
 *
 * @module render/geometry
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  MeshLambertMaterial,
  Uint8BufferAttribute,
} from "three"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"

import { codeOf } from "./material-code.ts"
import { VEHICLE_GLOSS } from "./sky/shine.ts"
import { weatherMaterial } from "./sky/surface.ts"

/** Vertex colours, flat Lambert: the look of every lit mesh. */
const flat = (): MeshLambertMaterial =>
  new MeshLambertMaterial({ vertexColors: true, flatShading: true })
/** Flat Lambert pulled towards the camera in depth, so a decal never fights what it lies on. */
const decal = (): MeshLambertMaterial =>
  new MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })

/** Buildings, bridges, platforms and the lamps' iron: snow, wet ground and cloud shadows (`render/sky/surface`); the see-through cut takes a house whole. */
export const solidMaterial = weatherMaterial(flat(), "solid")
/** The terrain: the solid's weather, but the see-through cut takes only the ground that hides the player. */
export const terrainMaterial = weatherMaterial(flat(), "terrain")
/** Ground decals (roads, rail): half-cleared snow, wet ground and puddles that mirror the sky, cloud shadows. */
export const decalMaterial = weatherMaterial(decal(), "road")
/** Rivers and streams, a decal of their own: never snowed on or darkened by rain, ringed by raindrops, cloud shadows. */
export const waterMaterial = weatherMaterial(decal(), "water")
/** The trees (instanced): snow on the canopies' tops, wet, cloud shadows, crowns bending by whole texels in the wind. */
export const treeMaterial = weatherMaterial(flat(), "tree")
/** People, animals, trains and wrecks: cloud shadows only (no snow on a passer-by's head or a car's roof), matte. */
export const actorMaterial = weatherMaterial(flat(), "actor")
/**
 * A crash's glass: the actors' program, pulled towards the camera like the roads it lies on. Under
 * the 30° view a decal's offset is about a decimetre of depth, more than a shard lying a few
 * centimetres over the road rises: drawn as an actor, every one on the asphalt hid under it.
 */
export const glassMaterial = weatherMaterial(decal(), "actor")
/** The road vehicles' bodies: the actors' program, but the sun and the lamps glint on their paint and glass (`render/sky/shine`). */
export const vehicleMaterial = weatherMaterial(flat(), "actor", VEHICLE_GLOSS)

const linearCache = new Map<number, readonly [number, number, number]>()
/** Linear RGB of an sRGB hex colour (vertex colours are linear), whatever material code it carries. */
export const linear = (hex: number): readonly [number, number, number] => {
  let rgb = linearCache.get(hex)
  if (rgb === undefined) {
    const c = new Color(hex)
    rgb = [c.r, c.g, c.b]
    linearCache.set(hex, rgb)
  }
  return rgb
}

/** Grows flat-shaded, vertex-coloured triangles, each `hex` a colour with its material code (`made`); `geometry()` hands them to three. */
export class Triangles {
  readonly position: Array<number> = []
  readonly normal: Array<number> = []
  readonly color: Array<number> = []
  /** What each vertex's face is made of (`render/material-code`). */
  readonly code: Array<number> = []
  /** Which building each vertex belongs to (`ownerOf`, render/buildings/piece), 0 for none. */
  readonly owners: Array<number> = []
  /** The building the triangles pushed from now on belong to. */
  owner = 0

  /** One triangle (three-world coordinates), counter-clockwise seen from its front. */
  tri(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    hex: number,
  ): void {
    const ux = bx - ax,
      uy = by - ay,
      uz = bz - az,
      vx = cx - ax,
      vy = cy - ay,
      vz = cz - az
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
    nx /= l
    ny /= l
    nz /= l
    const [r, g, b] = linear(hex),
      code = codeOf(hex)
    this.position.push(ax, ay, az, bx, by, bz, cx, cy, cz)
    this.normal.push(nx, ny, nz, nx, ny, nz, nx, ny, nz)
    this.color.push(r, g, b, r, g, b, r, g, b)
    this.code.push(code, code, code)
    this.owners.push(this.owner, this.owner, this.owner)
  }

  /** A quad a-b-c-d (counter-clockwise seen from its front) as two triangles. */
  quad(a: Point3, b: Point3, c: Point3, d: Point3, hex: number): void {
    this.tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], hex)
    this.tri(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2], hex)
  }

  /** A quad wound so its front faces `outward` (any vector on the wanted side). */
  face(a: Point3, b: Point3, c: Point3, d: Point3, outward: Point3, hex: number): void {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2]
    const dot =
      (uy * vz - uz * vy) * outward[0] +
      (uz * vx - ux * vz) * outward[1] +
      (ux * vy - uy * vx) * outward[2]
    if (dot >= 0) this.quad(a, b, c, d, hex)
    else this.quad(d, c, b, a, hex)
  }

  /** Whether nothing was added. */
  get empty(): boolean {
    return this.position.length === 0
  }

  /** `geometry`, with each vertex's building and the ground under it there (render y, `ground` at map x, y): the layers the see-through cut takes by house, down to its base. */
  owned(ground: (x: number, y: number) => number): BufferGeometry {
    const g = this.geometry(),
      own = new Float32Array(this.owners.length * 2)
    for (const [k, owner] of this.owners.entries())
      if (owner !== 0)
        own.set([owner, ground(this.position[3 * k]!, -this.position[3 * k + 2]!)], 2 * k)
    g.setAttribute("owner", new BufferAttribute(own, 2))
    return g
  }

  /** The triangles as a non-indexed BufferGeometry. */
  geometry(): BufferGeometry {
    const g = new BufferGeometry()
    g.setAttribute("position", new Float32BufferAttribute(this.position, 3))
    g.setAttribute("normal", new Float32BufferAttribute(this.normal, 3))
    g.setAttribute("color", new Float32BufferAttribute(this.color, 3))
    g.setAttribute("code", new Uint8BufferAttribute(this.code, 1))
    return g
  }
}

/** A three-world point. */
export type Point3 = readonly [number, number, number]

/** A river vertex's own: its rise per unit stage (m: the depth at q^STAGE = 1), and its flow, map x east and y north (a unit vector) and its mean speed per unit (m/s). */
export type Flowing = readonly [stage: number, x: number, y: number, speed: number]

/** A value at each corner of a quad. */
type Corners = readonly [number, number, number, number]
const NONE: Corners = [0, 0, 0, 0]

/** What a quad of water carries besides its corners' `Flowing`: still water's depth, the sea's hold and the share of the sea's look at each corner. */
export interface WaterCorners {
  /** How deep still water stands over each corner's node, m (`still`). */
  readonly still?: Corners
  /** How far the sea holds a river up over each corner's bed at least, m (`heldBySea`; `held`). */
  readonly held?: Corners
  /** The share of the sea's look at each corner (`sea`): 1 for the sea's water, which the shader colours by its depth and foams at the shore, a river's the sea holds up by `seaShare`, else 0. */
  readonly sea?: Corners
}

/**
 * Water's triangles: each vertex lies on the river's bed and carries how far its surface rises
 * (`stage`), at least up to the sea's level (`held`), and the way and speed it flows (`flow`),
 * which the water shader turns into the level and current the rivers run at
 * (`render/sky/water-shader`); a lake's or the sea's lies on its still surface and carries how deep
 * the water stands there (`still`), which shades it. Each carries its share of the sea's look
 * (`sea`): the sea's whole, a river's the sea holds up by how far it holds it.
 */
export class WaterTriangles extends Triangles {
  readonly stage: Array<number> = []
  readonly flow: Array<number> = []
  readonly still: Array<number> = []
  readonly held: Array<number> = []
  readonly sea: Array<number> = []

  /** A quad a-b-c-d of water (counter-clockwise seen from above), each corner with its own `Flowing`, and what `corners` adds (none by default). */
  waterQuad(
    a: Point3,
    b: Point3,
    c: Point3,
    d: Point3,
    hex: number,
    flowing: readonly [Flowing, Flowing, Flowing, Flowing],
    corners: WaterCorners = {},
  ): void {
    this.quad(a, b, c, d, hex)
    const { still = NONE, held = NONE, sea = NONE } = corners
    for (const k of [0, 1, 2, 0, 2, 3] as const) {
      const [stage, x, y, speed] = flowing[k]
      this.stage.push(stage)
      this.flow.push(x, y, speed)
      this.still.push(still[k])
      this.held.push(held[k])
      this.sea.push(sea[k])
    }
  }

  /** The triangles as a non-indexed BufferGeometry, with `stage`, `flow`, `still`, `held` and `sea`. */
  override geometry(): BufferGeometry {
    const g = super.geometry()
    g.setAttribute("stage", new Float32BufferAttribute(this.stage, 1))
    g.setAttribute("flow", new Float32BufferAttribute(this.flow, 3))
    g.setAttribute("still", new Float32BufferAttribute(this.still, 1))
    g.setAttribute("held", new Float32BufferAttribute(this.held, 1))
    g.setAttribute("sea", new Float32BufferAttribute(this.sea, 1))
    return g
  }
}

/** The per-chunk buckets static builders write into: merged into one mesh per layer per chunk (`solid` and `buried` share `solidMaterial`, `buried` casting no shadow). */
export interface Sink {
  /** Opaque world geometry (terrain-like depth). */
  readonly solid: Triangles
  /** Opaque geometry that casts no shadow, in the solid's material: under the hill (the road tunnels' walls), where the terrain over it casts none, and the lifts' ropes, too thin for the shadow map's texels (0.3 m at its widest) to draw but as flicker. */
  readonly buried: Triangles
  /** Ground decals (roads, rail) drawn with a polygon offset over what they cover. */
  readonly decal: Triangles
  /** Rivers and streams: decals with their own material (`waterMaterial`), so no snow lies on them; their level and current are the shader's. */
  readonly water: WaterTriangles
  /** Things that shine at night (window panes, lantern glass): dark glass by day, their vertex colour lit at night (`glowMaterial`). */
  readonly glow: Triangles
}
/** A sink with nothing in it. */
export const emptySink = (): Sink => ({
  solid: new Triangles(),
  buried: new Triangles(),
  decal: new Triangles(),
  water: new WaterTriangles(),
  glow: new Triangles(),
})
/** The sink of the chunk holding map point (x, y). */
export type SinkAt = (x: number, y: number) => Sink

/** A map box, metres: (minX, minY, maxX, maxY). */
export type Box = readonly [number, number, number, number]

/** The map box over vertices `from` … `to` of a flat polyline or ring (all of them by default). */
export const boxOver = (pts: ReadonlyArray<number>, from = 0, to = pts.length / 2 - 1): Box => {
  let minX = Number.POSITIVE_INFINITY,
    minY = Number.POSITIVE_INFINITY,
    maxX = Number.NEGATIVE_INFINITY,
    maxY = Number.NEGATIVE_INFINITY
  for (let k = from; k <= to; k++) {
    minX = Math.min(minX, pts[2 * k]!)
    minY = Math.min(minY, pts[2 * k + 1]!)
    maxX = Math.max(maxX, pts[2 * k]!)
    maxY = Math.max(maxY, pts[2 * k + 1]!)
  }
  return [minX, minY, maxX, maxY]
}

/**
 * A static item drawn chunk by chunk. `pts` is its anchor polyline (one point for a building);
 * `draw` emits segments k0..k1 of it, reading their neighbours for joints, and puts every
 * triangle in `at` of the point it belongs to, so a chunk keeps exactly its share. A draw reads
 * the ground near those segments; `reads` is where it reads instead, for a piece that is built
 * whole on its first draw (a platform, a level crossing) or reaches off its anchor (a building's
 * footprint, a canopy's). A level crossing works its `reads` out when first asked, from the road
 * pieces of the tiles round it, so the world asks only once its chunk's tiles are in.
 */
export interface Piece {
  readonly pts: ReadonlyArray<number>
  readonly draw: (at: SinkAt, k0: number, k1: number) => void
  readonly reads?: Box
}

/** A three primitive (Box, Cylinder, Extrude...) as non-indexed position/normal/color/code in one colour. */
export const paint = (source: BufferGeometry, hex: number): BufferGeometry => {
  const g = source.index === null ? source : source.toNonIndexed()
  for (const name of Object.keys(g.attributes))
    if (name !== "position" && name !== "normal") g.deleteAttribute(name)
  if (g.getAttribute("normal") === undefined) g.computeVertexNormals()
  const [r, gg, b] = linear(hex)
  const n = g.getAttribute("position").count
  const color = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) color.set([r, gg, b], i * 3)
  g.setAttribute("color", new Float32BufferAttribute(color, 3))
  g.setAttribute("code", new Uint8BufferAttribute(new Uint8Array(n).fill(codeOf(hex)), 1))
  g.clearGroups()
  return g
}

/** One geometry from many painted pieces (throws instead of three's silent `null`). */
export const merge = (pieces: ReadonlyArray<BufferGeometry>): BufferGeometry => {
  const merged = mergeGeometries([...pieces])
  if (merged === null) throw new Error("mergeGeometries failed: attribute sets differ")
  return merged
}

const built = new Map<string, BufferGeometry>()
/** The geometry named `key` (a train car's, a crossing arm's), merged from `make`'s pieces the first time and shared for good (never disposed). */
export const sharedGeometry = (key: string, make: () => Array<BufferGeometry>): BufferGeometry => {
  let geometry = built.get(key)
  if (geometry === undefined) built.set(key, (geometry = merge(make())))
  return geometry
}
