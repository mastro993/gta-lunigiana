/**
 * The ground cover's shapes, one per kind, and a chunk's mesh of one kind: the shape drawn once a
 * spot (`layCover`), as one instanced draw. A shape stands at its root (the origin, y up), at the
 * size a spot's code scales by 1; each vertex carries its colour, linear, and its part
 * (`PARTS`), which the shader (render/ground-cover/material) colours, sways and hides by.
 *
 * @module render/ground-cover/shapes
 */
import {
  Box3,
  BufferAttribute,
  type Frustum,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  type Material,
  Mesh,
  Sphere,
  Vector3,
} from "three"

import { linear } from "../geometry.ts"
import { DRAW_ORDER } from "../order.ts"
import type { Kind } from "./lay.ts"

/** What a vertex is part of: a grass blade, a flower's stem or its head, or a stone. */
export const PARTS = { blade: 0, stem: 1, head: 2, stone: 3 } as const

/**
 * A shape's vertices, flat, three a triangle: position (m), normal, colour (linear) and part. A stone's
 * normal is its face's; a blade's, a stem's and a head's points up here, and the shader swaps it for
 * the ground face the spot's code holds (render/ground-cover/material), so they take the light the
 * ground under them takes and their colours draw their shape, at any hour.
 */
interface Shape {
  readonly position: Float32Array
  readonly normal: Float32Array
  readonly color: Float32Array
  readonly part: Float32Array
}

/** Colours (TUNED on the previews): a blade from its root to its tip, a flower's head (white: the shader tints it), a stone's foot and top. */
const COLOURS = {
  root: 0x56702f,
  tip: 0xa6bb5c,
  head: 0xffffff,
  stoneFoot: 0x6f6a5c,
  stoneTop: 0xe2dccd,
} as const

/** A vertex: its place and its colour. */
type Vertex = readonly [x: number, y: number, z: number, hex: number]

/** A triangle of a shape: three vertices and its part. */
type Triangle = readonly [Vertex, Vertex, Vertex, number]

/** A shape of `triangles`, each but a stone's drawn from both sides: a second copy wound the other way. */
const shape = (triangles: ReadonlyArray<Triangle>): Shape => {
  const all = triangles.flatMap((t): Array<Triangle> =>
    t[3] === PARTS.stone ? [t] : [t, [t[0], t[2], t[1], t[3]]],
  )
  const n = all.length * 3
  const position = new Float32Array(n * 3),
    normal = new Float32Array(n * 3),
    color = new Float32Array(n * 3),
    part = new Float32Array(n)
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  all.forEach(([p, q, r, of], t) => {
    a.set(p[0], p[1], p[2])
    b.set(q[0], q[1], q[2]).sub(a)
    c.set(r[0], r[1], r[2]).sub(a)
    const face = of === PARTS.stone ? b.cross(c).normalize() : a.set(0, 1, 0)
    ;[p, q, r].forEach(([x, y, z, hex], k) => {
      const v = 3 * t + k
      position.set([x, y, z], 3 * v)
      normal.set([face.x, face.y, face.z], 3 * v)
      color.set(linear(hex), 3 * v)
      part[v] = of
    })
  })
  return { position, normal, color, part }
}

/** Blades in a ring round a root, each a triangle turned `turn` rad, `tall` m, its foot `wide` m on the ring `ring` m out, its tip `lean` m out. */
const blades = (
  list: ReadonlyArray<{ readonly turn: number; readonly tall: number }>,
  { wide, ring, lean }: { readonly wide: number; readonly ring: number; readonly lean: number },
): Array<Triangle> =>
  list.map(({ turn, tall }) => {
    const ox = Math.cos(turn),
      oz = Math.sin(turn),
      px = -oz * (wide / 2),
      pz = ox * (wide / 2)
    return [
      [ox * ring - px, 0, oz * ring - pz, COLOURS.root],
      [ox * ring + px, 0, oz * ring + pz, COLOURS.root],
      [ox * lean, tall, oz * lean, COLOURS.tip],
      PARTS.blade,
    ] as const
  })

/**
 * A tuft: seven blades of uneven heights fanning out of a ring, a clump some 0.8 m across, so it
 * stands out as one at 5 to 8 texels a metre (TUNED on the previews, 270 texels tall; 10 to 16 at 540).
 */
const TUFT = shape(
  blades(
    [
      { turn: 0, tall: 0.3 },
      { turn: 0.9, tall: 0.24 },
      { turn: 1.8, tall: 0.34 },
      { turn: 2.7, tall: 0.26 },
      { turn: 3.6, tall: 0.32 },
      { turn: 4.5, tall: 0.22 },
      { turn: 5.4, tall: 0.28 },
    ],
    { wide: 0.22, ring: 0.1, lean: 0.36 },
  ),
)

/** A flower's head: its middle's height, m, and its half size. */
const HEAD = { y: 0.3, half: 0.07 } as const

/** A flower: four shorter blades, a stem and a head of two crossed squares (seen from any side). */
const FLOWER = shape([
  ...blades(
    [
      { turn: 0.4, tall: 0.22 },
      { turn: 1.9, tall: 0.18 },
      { turn: 3.3, tall: 0.24 },
      { turn: 4.8, tall: 0.2 },
    ],
    { wide: 0.2, ring: 0.08, lean: 0.28 },
  ),
  [
    [-0.02, 0, 0, COLOURS.root],
    [0.02, 0, 0, COLOURS.root],
    [0, HEAD.y, 0, COLOURS.tip],
    PARTS.stem,
  ],
  ...[0, Math.PI / 2].flatMap((turn): Array<Triangle> => {
    const x = Math.cos(turn) * HEAD.half,
      z = Math.sin(turn) * HEAD.half,
      lo = HEAD.y - HEAD.half,
      hi = HEAD.y + HEAD.half,
      h = COLOURS.head
    return [
      [[-x, lo, -z, h], [x, lo, z, h], [x, hi, z, h], PARTS.head],
      [[-x, lo, -z, h], [x, hi, z, h], [-x, hi, -z, h], PARTS.head],
    ]
  }),
])

/**
 * A stone: four uneven sides from a foot sunk in the ground to a wide flat top, about 0.45 m across and
 * 0.1 m high, so from the 30° view its light top shows more than its dark sides (TUNED on the previews).
 */
const STONE = (() => {
  const foot = [0.26, 0.2, 0.24, 0.19].map((r, k): Vertex => {
    const a = (k * Math.PI) / 2 + 0.2 * k
    return [Math.cos(a) * r, -0.03, Math.sin(a) * r, COLOURS.stoneFoot]
  })
  const top = foot.map(([x, , z]): Vertex => [x * 0.7, 0.1, z * 0.7, COLOURS.stoneTop])
  return shape([
    ...foot.flatMap((f, k) => {
      const g = foot[(k + 1) % 4]!,
        t = top[k]!,
        u = top[(k + 1) % 4]!
      // Wound counter-clockwise seen from outside, as the top is, so the sides face out.
      return [
        [f, u, g, PARTS.stone],
        [f, t, u, PARTS.stone],
      ] satisfies Array<Triangle>
    }),
    [top[0]!, top[2]!, top[1]!, PARTS.stone],
    [top[0]!, top[3]!, top[2]!, PARTS.stone],
  ])
})()

/** Each kind's shape. */
const SHAPES: Readonly<Record<Kind, Shape>> = { tuft: TUFT, flower: FLOWER, stone: STONE }

/** How far a shape reaches from its root at the largest size, m, swaying or sunk: what each instance adds to its block's bounding sphere, and its mesh's. */
const REACH = 1
/** The side of the blocks a chunk's spots are ordered by, m: the view on foot is 57 × 67 m of level ground, half a chunk's side. */
const BLOCK = 16

/** A chunk's spots of one kind, a block after another. */
interface Blocks {
  readonly spots: Float32Array
  /** Where each block's spots start, and the end of the last one's. */
  readonly starts: Uint32Array
  /** The sphere round each block's shapes (x, y, z, radius). */
  readonly spheres: Float32Array
}

/** `spots` in blocks of `BLOCK` m, row by row from their north-west corner, each block's in their order; the blocks that hold none left out. */
const blocksOf = (spots: Float32Array, { min, max }: Box3): Blocks => {
  const cols = Math.floor((max.x - min.x) / BLOCK) + 1,
    rows = Math.floor((max.z - min.z) / BLOCK) + 1
  const blockOf = (k: number) =>
    Math.floor((spots[k + 2]! - min.z) / BLOCK) * cols + Math.floor((spots[k]! - min.x) / BLOCK)
  const ends = new Uint32Array(cols * rows)
  for (let k = 0; k < spots.length; k += 4) ends[blockOf(k)]!++
  const filled = [...ends.keys()].filter((b) => ends[b]! > 0)
  for (let b = 1; b < ends.length; b++) ends[b]! += ends[b - 1]!
  const starts = Uint32Array.from([0, ...filled.map((b) => ends[b]!)])
  const ordered = new Float32Array(spots.length)
  // From the last spot back, each at its block's end, which then stands before it.
  for (let k = spots.length - 4; k >= 0; k -= 4)
    ordered.set(spots.subarray(k, k + 4), 4 * --ends[blockOf(k)]!)
  const spheres = new Float32Array(4 * filled.length)
  for (let b = 0; b < filled.length; b++) {
    const { center, radius } = sphereOf(boxOf(ordered.subarray(4 * starts[b]!, 4 * starts[b + 1]!)))
    spheres.set([center.x, center.y, center.z, radius], 4 * b)
  }
  return { spots: ordered, starts, spheres }
}

const round = new Sphere()

/**
 * A chunk's cover of one kind: its spots lie in blocks (`blocksOf`), and each frame it draws the one run of them from the
 * first block in the view to the last, a single draw. Drawn whole while any of its 128 m was in the view, a chunk's cover
 * was mostly off it.
 */
class CoverMesh extends Mesh<InstancedBufferGeometry> {
  private readonly blocks: Pick<Blocks, "starts" | "spheres">
  private readonly buffer: InstancedInterleavedBuffer
  /** The block the run starts at. */
  private first = 0

  constructor(geometry: InstancedBufferGeometry, material: Material, blocks: Blocks) {
    super(geometry, material)
    this.blocks = { starts: blocks.starts, spheres: blocks.spheres }
    const buffer = (this.buffer = new InstancedInterleavedBuffer(blocks.spots, 4))
    buffer.onUpload(() => {
      ;(buffer as { array: unknown }).array = null
    })
    this.startAt(0)
    geometry.instanceCount = blocks.spots.length / 4
  }

  /** Starts the run at block `first`: a view of the same buffer from its spots on, as WebGL 2 draws instances from the first of an attribute alone. */
  private startAt(first: number): void {
    this.first = first
    this.geometry.setAttribute(
      "spot",
      new InterleavedBufferAttribute(this.buffer, 4, 4 * this.blocks.starts[first]!),
    )
  }

  /** Takes the run `frustum` shows; whether it shows any. */
  override intersectsFrustum(frustum: Frustum): boolean {
    if (!super.intersectsFrustum(frustum)) return false
    const { starts, spheres } = this.blocks,
      shows = (b: number) => {
        round.center.fromArray(spheres, 4 * b)
        round.radius = spheres[4 * b + 3]!
        return frustum.intersectsSphere(round)
      }
    let first = 0,
      last = starts.length - 2
    while (first <= last && !shows(first)) first++
    if (first > last) return false
    while (!shows(last)) last--
    if (first !== this.first) this.startAt(first)
    this.geometry.instanceCount = starts[last + 1]! - starts[first]!
    return true
  }
}

/**
 * A chunk's mesh of `kind` at `spots` (a `vec4` each, `layCover`'s), drawn with `material`: it receives the
 * sun's shadows and casts none, and draws after the x-ray silhouettes (`DRAW_ORDER.cover`), so its tufts
 * never light one. Its own copies of the shape's attributes, so freeing it frees no other
 * chunk's; its spots' array leaves the heap once three has uploaded it, as a chunk's do (`staticMesh` in
 * render/world), and the bounding spheres culling reads, its own and its blocks', are worked out first.
 */
export const coverMesh = (kind: Kind, spots: Float32Array, material: Material): CoverMesh => {
  const { position, normal, color, part } = SHAPES[kind]
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(position, 3))
  geometry.setAttribute("normal", new BufferAttribute(normal, 3))
  geometry.setAttribute("color", new BufferAttribute(color, 3))
  geometry.setAttribute("part", new BufferAttribute(part, 1))
  const box = boxOf(spots)
  geometry.boundingSphere = sphereOf(box)
  const mesh = new CoverMesh(geometry, material, blocksOf(spots, box))
  mesh.castShadow = false
  mesh.receiveShadow = true
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = DRAW_ORDER.cover
  return mesh
}

/** The box round every spot of `spots`. */
const boxOf = (spots: Float32Array): Box3 => {
  const box = new Box3(),
    p = new Vector3()
  for (let k = 0; k < spots.length; k += 4) box.expandByPoint(p.fromArray(spots, k))
  return box
}

/** The sphere round the shapes of the spots in `box`, each `REACH` m round. */
const sphereOf = (box: Box3): Sphere => {
  const centre = box.min.clone().add(box.max).multiplyScalar(0.5)
  return new Sphere(centre, centre.distanceTo(box.max) + REACH)
}
