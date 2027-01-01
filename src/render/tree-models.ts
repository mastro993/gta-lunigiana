/**
 * The tree models: each kind's variants, low-poly geometries built once and shared by every chunk
 * (`render/trees`): a young tree's slender crown on a thin trunk, a grown tree's blob or lobes, an
 * old tree's broad lobed crown on a thick, forked trunk. Each deciduous variant holds its bare
 * tree inside its leafy crown (the forked branches, the twigs in the bare-crown colour), so one
 * model draws it all year: the tree shader shrinks the leaves away out of leaf
 * (`render/sky/season`), and recolours them through the season. The snags (dead standing trees)
 * have no crown. A crown is built in unit crown space: its base at y 0, its top at y 1, reaching 1
 * from the trunk's axis at most. Its trunk runs from `DEPTH` under the crown's base, so one instance
 * matrix sizes the crown and stands it on a trunk of any length, the rest buried in the ground.
 * Three vertex weights, one job each: `canopy` (1 on the leaves and the twigs: what holds snow),
 * `leaf` (1 on the leaves alone: what the season shrinks away and colours) and `bend` (0 up to the
 * crown's base, rising to 1 at its top, 0 all over a snag: what the wind bends,
 * `render/sky/surface`).
 *
 * @module render/tree-models
 */
import {
  BufferAttribute,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  TetrahedronGeometry,
  Vector3,
} from "three"

import { seasonal } from "../sim/sky/leaves.ts"
import { merge, paint, Triangles } from "./geometry.ts"
import { CODE, made } from "./material-code.ts"
import { PALETTE } from "./palette.ts"
import type { TreeKind } from "./tree-species.ts"

/** A tree's age class: its model's form and girth show it, never its height (the canopy's). */
type Age = "young" | "grown" | "old"

/** A lobe of a round crown (an icosahedron), m as grown. */
type Lobe = readonly [x: number, y: number, z: number, rx: number, ry: number, rz: number]
/** A tier of a conifer's crown (a six-sided cone), m as grown. */
type Tier = readonly [y: number, top: number, r: number]

/** How a variant grows; `girth` is its trunk's radius over its crown's reach. */
interface Grown {
  readonly age: Age
  readonly lobes?: ReadonlyArray<Lobe>
  readonly tiers?: ReadonlyArray<Tier>
  readonly girth: number
}

/** A face of a hull: the points p inside it have n · p ≤ d. */
type Plane = readonly [nx: number, ny: number, nz: number, d: number]

/** A variant as drawn: its model (built when first read), its crown's hull and proportions. */
export interface Variant {
  readonly age: Age
  readonly model: BufferGeometry
  /** The crown's convex pieces (its lobes or tiers) as planes, unit crown space. */
  readonly hull: ReadonlyArray<ReadonlyArray<Plane>>
  /** The crown's height over its reach, as grown: the proportions it keeps at the canopy's crown width. */
  readonly aspect: number
}

/**
 * How far the trunk runs under the crown's base, in crown heights: past the ground under any tree
 * 1.5 m tall or more whose crown takes 35% of its height or more (`CROWN_SHARE` in render/trees),
 * flattened to 65% of that on a crest or near the treeline (`FLATTEN` in render/tree-shape). Each
 * tree's instance cuts it shorter, to its own length (`TRUNK_CODE` in render/sky/surface), the cut
 * raising its foot's ring: the trunk drawn is the same whatever this is.
 */
export const DEPTH = 4
/** Where the trunk ends inside the crown, unit crown space. */
const TRUNK_TOP = 0.3
/**
 * The bare tree's branches, 3–5: one to each lobe of a crown of several, a third back to its
 * first lobe another way when it has two, and 3–5 round a lone lobe by the tree's age. Each runs
 * from the trunk's top to `reach` of the way to its lobe's surface,
 * each forking into two twigs reaching `twigs` of it, each ending in a tuft of twigs `tuft` of the
 * lobe's radii across, and a tuft `top` across under each lobe's top: the twigs' sparse mass, held
 * inside the lobe (a twenty-sided lobe holds 0.79 of its radius every way).
 */
const BRANCH = {
  reach: 0.45,
  twigs: 0.55,
  radius: 0.035,
  twig: 0.015,
  tuft: 0.17,
  top: 0.25,
} as const

const weigh = (
  piece: BufferGeometry,
  canopy: 0 | 1,
  leaf: 0 | 1,
  bends: 0 | 1 = 1,
): BufferGeometry => {
  const at = piece.getAttribute("position"),
    n = at.count,
    bend = new Float32Array(n)
  for (let v = 0; v < n; v++) bend[v] = bends * Math.min(1, Math.max(0, at.getY(v)))
  piece.setAttribute("canopy", new Float32BufferAttribute(new Float32Array(n).fill(canopy), 1))
  piece.setAttribute("leaf", new Float32BufferAttribute(new Float32Array(n).fill(leaf), 1))
  piece.setAttribute("bend", new Float32BufferAttribute(bend, 1))
  return piece
}

/** A three-sided rod's rings round `a` and `b`, radii `ra` and `rb`, square to the line between them. */
const ringsOf = (a: Vector3, b: Vector3, ra: number, rb: number) => {
  const axis = b.clone().sub(a).normalize()
  const side = new Vector3(0, 1, 0).cross(axis)
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
  side.normalize()
  const other = axis.clone().cross(side)
  const ring = (at: Vector3, r: number) =>
    [0, 1, 2].map((k) => {
      const t = (k * 2 * Math.PI) / 3
      return at
        .clone()
        .addScaledVector(side, r * Math.cos(t))
        .addScaledVector(other, r * Math.sin(t))
    })
  return [ring(a, ra), ring(b, rb)] as const
}

/** A rod's sides between two of its rings. */
const sides = (lower: ReadonlyArray<Vector3>, upper: ReadonlyArray<Vector3>, hex: number) => {
  const out = new Triangles()
  for (let k = 0; k < 3; k++) {
    const m = (k + 1) % 3
    out.quad(
      lower[k]!.toArray(),
      lower[m]!.toArray(),
      upper[m]!.toArray(),
      upper[k]!.toArray(),
      hex,
    )
  }
  return out.geometry()
}

const rod = (a: Vector3, b: Vector3, ra: number, rb: number, hex: number): BufferGeometry =>
  sides(...ringsOf(a, b, ra, rb), hex)

/**
 * `rod`, in two pieces where its edges cross the crown's base (y 0) when it runs up through it, so
 * the wind bends only its piece in the crown (`weigh`).
 */
const rodsAtBase = (
  a: Vector3,
  b: Vector3,
  ra: number,
  rb: number,
  hex: number,
): Array<BufferGeometry> => {
  const [lower, upper] = ringsOf(a, b, ra, rb)
  if (!lower.every((at, k) => at.y < 0 && upper[k]!.y > 0)) return [sides(lower, upper, hex)]
  const base = lower.map((at, k) =>
    at
      .clone()
      .lerp(upper[k]!, -at.y / (upper[k]!.y - at.y))
      .setY(0),
  )
  return [sides(lower, base, hex), sides(base, upper, hex)]
}

/** The planes of a closed convex `piece`'s faces (non-indexed, wound outward). */
const planesOf = (piece: BufferGeometry): Array<Plane> => {
  const at = piece.getAttribute("position"),
    a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  const planes: Array<Plane> = []
  for (let v = 0; v < at.count; v += 3) {
    a.fromBufferAttribute(at, v)
    b.fromBufferAttribute(at, v + 1)
    c.fromBufferAttribute(at, v + 2)
    const n = b.sub(a).cross(c.sub(a))
    if (n.lengthSq() < 1e-12) continue
    n.normalize()
    planes.push([n.x, n.y, n.z, n.dot(a)])
  }
  return planes
}

/** Whether unit-crown-space point (x, y, z) lies in `hull` (any of its pieces), to `slack`. */
export const inHull = (
  hull: ReadonlyArray<ReadonlyArray<Plane>>,
  x: number,
  y: number,
  z: number,
  slack = 1e-6,
): boolean =>
  hull.some((planes) => planes.every(([nx, ny, nz, d]) => nx * x + ny * y + nz * z <= d + slack))

/** Variant `grown`'s hull and proportions, and its model, merged when called: a deciduous kind's holds its bare tree inside its crown. */
const grow = (grown: Grown, hex: number, deciduous: boolean) => {
  const pieces = [
    ...(grown.lobes ?? []).map(([x, y, z, rx, ry, rz]) =>
      new IcosahedronGeometry(1, 0).scale(rx, ry, rz).translate(x, y, z),
    ),
    ...(grown.tiers ?? []).map(([y, top, r]) =>
      new ConeGeometry(r, top - y, 6).translate(0, (y + top) / 2, 0),
    ),
  ]
  let low = Infinity,
    high = -Infinity,
    reach = 0
  for (const piece of pieces) {
    const at = piece.getAttribute("position")
    for (let v = 0; v < at.count; v++) {
      low = Math.min(low, at.getY(v))
      high = Math.max(high, at.getY(v))
      reach = Math.max(reach, Math.hypot(at.getX(v), at.getZ(v)))
    }
  }
  const fit = new Matrix4()
    .makeScale(1 / reach, 1 / (high - low), 1 / reach)
    .multiply(new Matrix4().makeTranslation(0, -low, 0))
  const leafy = pieces.map((piece) =>
    weigh(paint(piece.clone().applyMatrix4(fit), made(CODE.leaves, hex)), 1, 1),
  )
  const centres = (grown.lobes ?? []).map(([x, y, z, rx, ry, rz]) => ({
    at: new Vector3(x, y, z).applyMatrix4(fit),
    radii: new Vector3(rx / reach, ry / (high - low), rz / reach),
  }))
  // The stem, from `DEPTH` under the crown's base to `TRUNK_TOP` in it and narrowing to 0.8 of its
  // girth, and an old tree's forks, each in two pieces meeting at the base: the wind bends what
  // stands in the crown (`weigh`), and one piece through the base would lean the trunk under it too.
  const trunk = (): Array<BufferGeometry> => {
    const girth = (y: number) => grown.girth * (1 - (0.2 * (y + DEPTH)) / (DEPTH + TRUNK_TOP))
    const stem = (from: number, to: number) =>
      paint(
        new CylinderGeometry(girth(to), girth(from), to - from, 5, 1, true).translate(
          0,
          (from + to) / 2,
          0,
        ),
        PALETTE.woodBrown,
      )
    const parts = [stem(-DEPTH, 0), stem(0, TRUNK_TOP)]
    if (grown.age === "old")
      for (const { at } of centres.slice(0, 2))
        parts.push(
          ...rodsAtBase(
            new Vector3(0, -0.15, 0),
            at.clone().multiplyScalar(0.6),
            0.7 * grown.girth,
            0.4 * grown.girth,
            PALETTE.woodBrown,
          ),
        )
    return parts.map((part) => weigh(part, 0, 0))
  }
  const start = new Vector3(0, TRUNK_TOP, 0)
  const targets = () => {
    if (centres.length > 1)
      return Array.from({ length: Math.max(3, centres.length) }, (_, k) => ({
        ...centres[k % centres.length]!,
        turn: k * 2.4,
      }))
    const ways = { young: 3, grown: 4, old: 5 }[grown.age]
    return Array.from({ length: ways }, (_, k) => ({
      ...centres[0]!,
      turn: (k * 2 * Math.PI) / ways,
    }))
  }
  const tuft = (at: Vector3, radii: Vector3, size: number) =>
    weigh(
      paint(
        new TetrahedronGeometry(1, 0)
          .scale(size * radii.x, size * radii.y, size * radii.z)
          .translate(at.x, at.y, at.z),
        PALETTE.bareCrown,
      ),
      1,
      0,
    )
  const bare = (): Array<BufferGeometry> => [
    ...targets().flatMap(({ at, radii, turn }) => {
      const toward = (share: number, angle: number, rise: number) =>
        new Vector3(
          at.x + share * radii.x * Math.cos(angle),
          at.y + share * radii.y * rise,
          at.z + share * radii.z * Math.sin(angle),
        )
      const end = toward(BRANCH.reach, turn, 0.2)
      return [
        weigh(rod(start, end, BRANCH.radius, BRANCH.radius / 2, PALETTE.woodBrown), 0, 0),
        ...[-0.6, 0.6].flatMap((fork) => {
          const tip = toward(BRANCH.twigs, turn + fork, 0.5)
          return [
            weigh(rod(end, tip, BRANCH.twig, BRANCH.twig / 2, PALETTE.bareCrown), 1, 0),
            tuft(tip, radii, BRANCH.tuft),
          ]
        }),
      ]
    }),
    ...centres.map(({ at, radii }) =>
      tuft(new Vector3(at.x, at.y + 0.45 * radii.y, at.z), radii, BRANCH.top),
    ),
  ]
  const model = () => merge([...trunk(), ...(deciduous ? bare() : []), ...leafy])
  return { hull: leafy.map(planesOf), aspect: (high - low) / reach, model }
}

/** The chestnut's variants as grown (`GROWN`), which the holm oak's share. */
const CHESTNUT: ReadonlyArray<Grown> = [
  { age: "young", lobes: [[0, 0, 0, 1.8, 2.2, 1.8]], girth: 0.06 },
  { age: "grown", lobes: [[0, 0, 0, 3, 2.5, 3]], girth: 0.09 },
  {
    age: "grown",
    lobes: [
      [-0.8, 0, 0.2, 2.3, 2.1, 2.3],
      [1.1, 0.7, -0.3, 2, 1.9, 2],
    ],
    girth: 0.09,
  },
  {
    age: "old",
    lobes: [
      [-1.3, 0, -0.5, 2.2, 1.9, 2.2],
      [1.3, 0.3, -0.4, 2.1, 1.8, 2.1],
      [0, 1.1, 1.1, 2, 1.9, 2],
    ],
    girth: 0.13,
  },
]

/**
 * Each kind's variants as grown, m: young, grown and old, their lobes or tiers and girth. Design
 * values, drawn from photographs of the kinds (facts only): the chestnut's round crown, two or
 * three lobes when grown and old, which the holm oak's dense dome shares; the beech's taller
 * ovoid; the black pine's and fir's cone, in tiers when grown; the maritime and stone pine's
 * umbrella; the olive's low, wide crown on a thick trunk.
 */
const GROWN = {
  chestnut: CHESTNUT,
  holm: CHESTNUT,
  beech: [
    { age: "young", lobes: [[0, 0, 0, 1.5, 2.6, 1.5]], girth: 0.06 },
    { age: "grown", lobes: [[0, 0, 0, 2.4, 3.6, 2.4]], girth: 0.08 },
    {
      age: "grown",
      lobes: [
        [0, 0, 0, 2.4, 2.6, 2.4],
        [0.4, 2.4, 0.2, 1.9, 2.2, 1.9],
      ],
      girth: 0.08,
    },
    {
      age: "old",
      lobes: [
        [-1, 0, 0, 2.2, 2.8, 2.2],
        [1.1, 0.4, 0.3, 2, 2.6, 2],
        [0, 2.4, -0.4, 1.8, 2.2, 1.8],
      ],
      girth: 0.12,
    },
  ],
  conifer: [
    { age: "young", tiers: [[0, 5, 1.3]], girth: 0.07 },
    { age: "grown", tiers: [[0, 6.5, 2]], girth: 0.09 },
    {
      age: "grown",
      tiers: [
        [0, 3.6, 2],
        [2, 5.2, 1.6],
        [3.6, 6.6, 1.1],
      ],
      girth: 0.09,
    },
    {
      age: "old",
      tiers: [
        [0, 3.2, 2.3],
        [1.8, 4.8, 1.9],
        [3.4, 6.2, 1.4],
        [4.8, 7.2, 0.9],
      ],
      girth: 0.13,
    },
  ],
  pine: [
    { age: "young", lobes: [[0, 0, 0, 1.8, 1.4, 1.8]], girth: 0.07 },
    { age: "grown", lobes: [[0, 0, 0, 2.6, 1.1, 2.6]], girth: 0.09 },
    {
      age: "old",
      lobes: [
        [-1, 0, 0.2, 2.2, 1, 2.2],
        [1.3, 0.3, -0.3, 2, 0.9, 2],
      ],
      girth: 0.12,
    },
  ],
  olive: [
    { age: "young", lobes: [[0, 0, 0, 1.2, 1.2, 1.2]], girth: 0.09 },
    {
      age: "grown",
      lobes: [
        [-0.4, 0, 0.1, 1.4, 1.2, 1.4],
        [0.6, 0.3, -0.2, 1.2, 1.1, 1.2],
      ],
      girth: 0.12,
    },
    {
      age: "old",
      lobes: [
        [-0.6, 0, -0.3, 1.3, 1.1, 1.3],
        [0.7, 0.1, -0.2, 1.2, 1, 1.2],
        [0, 0.6, 0.6, 1.1, 1, 1.1],
      ],
      girth: 0.18,
    },
  ],
  poplar: [
    { age: "young", lobes: [[0, 0, 0, 1, 2.6, 1]], girth: 0.08 },
    { age: "grown", lobes: [[0, 0, 0, 1.7, 4.4, 1.7]], girth: 0.1 },
    {
      age: "old",
      lobes: [
        [-0.5, 0, 0.2, 1.8, 3.6, 1.8],
        [0.7, 2.2, -0.3, 1.5, 3, 1.5],
      ],
      girth: 0.14,
    },
  ],
  willow: [
    { age: "young", lobes: [[0, 0, 0, 1.6, 1.4, 1.6]], girth: 0.07 },
    {
      age: "grown",
      lobes: [
        [-0.6, 0, 0.3, 2.2, 1.6, 2.2],
        [0.8, 0.3, -0.3, 2, 1.5, 2],
      ],
      girth: 0.1,
    },
    {
      age: "old",
      lobes: [
        [-1, 0, -0.4, 2, 1.5, 2],
        [1.1, 0.2, -0.3, 1.9, 1.4, 1.9],
        [0, 0.6, 1, 1.8, 1.4, 1.8],
      ],
      girth: 0.15,
    },
  ],
} as const satisfies Record<string, ReadonlyArray<Grown>>

const COLOUR = {
  chestnut: PALETTE.forest,
  holm: PALETTE.holmOak,
  beech: PALETTE.beech,
  conifer: PALETTE.conifer,
  pine: PALETTE.pine,
  olive: PALETTE.olive,
  poplar: PALETTE.poplar,
  willow: PALETTE.willow,
} as const satisfies Record<keyof typeof GROWN, number>
/** Whether `kind` has models of its own; the others wear the chestnut's (`VARIANTS`). */
const grown = (kind: TreeKind): kind is keyof typeof GROWN => kind in GROWN
/** The colour of the model `kind` wears in leaf, which the tree shader multiplies by the kind's own (`summerHex` in render/sky/season). */
export const crownHex = (kind: TreeKind): number => COLOUR[grown(kind) ? kind : "chestnut"]

/**
 * A snag's model, tree space (its base at y 0, its broken top at y 1, reaching its crown's radius
 * at 1): a broadleaf's trunk with three stubs, or a conifer's spike with short ones, in the
 * bare-crown grey-brown. No crown: it holds no snow, sheds no leaves and hides nothing, and a dead
 * stem with nothing to catch the wind does not bend (weighed by its height from its foot, it would
 * wave whole like a reed).
 */
const snagOf = (stubs: ReadonlyArray<readonly [y: number, reach: number, turn: number]>) =>
  merge([
    weigh(
      paint(
        new CylinderGeometry(0.025, 0.045, 1, 5, 1, true).translate(0, 0.5, 0),
        PALETTE.bareCrown,
      ),
      0,
      0,
      0,
    ),
    ...stubs.map(([y, reach, turn]) =>
      weigh(
        rod(
          new Vector3(0, y, 0),
          new Vector3(reach * Math.cos(turn), y + 0.1 * reach, reach * Math.sin(turn)),
          0.015,
          0.008,
          PALETTE.bareCrown,
        ),
        0,
        0,
        0,
      ),
    ),
  ])

/** The models built so far, each with what builds it afresh (`restoreTreeModels`). */
const BUILT = new Map<BufferGeometry, () => BufferGeometry>()

/**
 * `make`'s model, built now and kept on the GPU: its arrays leave the heap once three has uploaded
 * it, and it keeps the bounding sphere its instances' culling reads
 * (`InstancedMesh.computeBoundingSphere`).
 */
const onGpu = (make: () => BufferGeometry): BufferGeometry => {
  const model = make()
  model.computeBoundingSphere()
  for (const attribute of Object.values(model.attributes))
    if (attribute instanceof BufferAttribute)
      attribute.onUpload(() => {
        ;(attribute as { array: unknown }).array = null
      })
  BUILT.set(model, make)
  return model
}

const built = {} as Record<keyof typeof GROWN, ReadonlyArray<Variant>>
for (const kind of Object.keys(GROWN) as Array<keyof typeof GROWN>)
  built[kind] = GROWN[kind].map((grown: Grown): Variant => {
    const how = [grown, COLOUR[kind], seasonal(kind)] as const
    const { hull, aspect } = grow(...how)
    let model: BufferGeometry | undefined
    // The model grows the variant afresh, so the variant holds none of its pieces.
    return {
      age: grown.age,
      hull,
      aspect,
      get model() {
        return (model ??= onGpu(() => grow(...how).model()))
      },
    }
  })

/**
 * Each kind's variants: the rest of the broadleaf's, the oak's, the hop-hornbeam's, the alder's and the robinia's are the
 * chestnut's very models (their own colours in the tree shader, `render/sky/season`), so they draw in the chestnut's meshes.
 */
export const VARIANTS: Record<TreeKind, ReadonlyArray<Variant>> = {
  ...built,
  broadleaf: built.chestnut,
  oak: built.chestnut,
  hornbeam: built.chestnut,
  alder: built.chestnut,
  robinia: built.chestnut,
}

/** The snags: a broadleaf's (for the broad-leaved kinds) and a conifer's (for the conifers and pines). */
export const SNAGS = {
  broadleaf: onGpu(() =>
    snagOf([
      [0.62, 0.45, 0.4],
      [0.74, 0.35, 2.6],
      [0.84, 0.25, 4.4],
    ]),
  ),
  conifer: onGpu(() =>
    snagOf([
      [0.55, 0.2, 1],
      [0.7, 0.18, 3.2],
      [0.82, 0.15, 5.1],
    ]),
  ),
} as const

/**
 * Gives every model built so far back the arrays it dropped on upload, built afresh, for a restored
 * WebGL context to upload again (three reads them on its first frame after `webglcontextrestored`).
 */
export const restoreTreeModels = (): void => {
  for (const [model, make] of BUILT) {
    const fresh = make()
    for (const [name, attribute] of Object.entries(model.attributes))
      if (attribute instanceof BufferAttribute) attribute.array = fresh.getAttribute(name).array
  }
}

/**
 * The age classes' shares of the trees, over each kind's variants of that age: young trees
 * (saplings and poles), grown and old ones. Design values.
 */
const AGES: Record<Age, number> = { young: 0.2, grown: 0.6, old: 0.2 }

const CUMULATIVE_SHARES = {} as Record<TreeKind, ReadonlyArray<number>>
for (const kind of Object.keys(VARIANTS) as Array<TreeKind>) {
  const variants = VARIANTS[kind]
  let at = 0
  CUMULATIVE_SHARES[kind] = variants.map(
    (v) => (at += AGES[v.age] / variants.filter(({ age }) => age === v.age).length),
  )
}

/** The variant of `kind` that draw `u` in [0, 1) picks: an age by `AGES`, then one of that age's variants evenly. */
export const variantOf = (kind: TreeKind, u: number): Variant => {
  const shares = CUMULATIVE_SHARES[kind]
  let k = 0
  while (k < shares.length - 1 && u >= shares[k]!) k++
  return VARIANTS[kind][k]!
}
