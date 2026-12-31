/**
 * Roofs. A footprint that nearly fills its rectangle, and is not too deep, takes the form its recipe
 * gives it; one of right-angled wings takes it wing by wing at one eave; any other is hipped all
 * round (`skeleton-roof.ts`), or on an industrial shed one low metal slope, and one with a courtyard,
 * or too deep for a ridge, is flat behind a parapet. `roofOf` works a roof out once, and the drawing
 * (`roof-mesh.ts`), the walls that close it (`wallTop`) and the sight line's ridge (`rise`) all read
 * it, so none disagrees with another.
 *
 * @module render/buildings/roofs
 */
import type { Building } from "../../sim/map/index.ts"
import { doorEdge } from "./facades.ts"
import { fillsBox, type OrientedBox, orientedBox, type Rect, wingsOf } from "./footprints.ts"
import { type Corner3, hippedOver, type Peak } from "./skeleton-roof.ts"

/** The forms a recipe chooses between: hipped, two slopes between gables, one slope, slopes to a point over the walls, flat. */
export type RoofForm = "hip" | "gable" | "shed" | "pyramid" | "flat"

/** How a recipe builds its roofs. */
export interface RoofStyle {
  /** Rise a metre, 0.4 at most (≈ 22°, coppi's). */
  readonly pitch: number
  /** Overhang past the walls, m. */
  readonly eaves: number
  /** A metal roof, or a greenhouse's glass: low, over a footprint of any depth, and never flat. */
  readonly metal?: true
}

/** A length for each side of a rectangle, m: −u, +u, −v, +v (v to the left of u). */
type Sides = readonly [number, number, number, number]

/** A rectangle of roof: `l` m each way from its centre along (ux, uy), `w` m across. */
interface Frame {
  readonly cx: number
  readonly cy: number
  readonly ux: number
  readonly uy: number
  readonly l: number
  readonly w: number
  /** The overhang past each side, m. */
  readonly out: Sides
}

/** An end of a wing's ridge: hipped, a gable, or run on into the slope of the wing it joins. */
type End = "hip" | "gable" | "joined"

/** One wing under two slopes, its ridge along (ux, uy). */
export interface Wing extends Frame {
  readonly pitch: number
  /** The ends at −u and +u. */
  readonly ends: readonly [End, End]
}

/** One slope: it climbs `pitch` m a metre along (ux, uy), from the eaves, which lie `from` m along it. */
interface Slope {
  readonly ux: number
  readonly uy: number
  readonly from: number
  readonly pitch: number
}

/** A building's roof, its heights over the eaves. */
export type Roof = {
  /** Its highest point over the eaves, m. */
  readonly rise: number
} &
  /** One wing over the footprint's rectangle, its gables closed by the building's walls, or the wings of a `split` footprint, which stand a little off its walls and close their own. */
  (
    | {
        readonly form: "hip" | "gable"
        readonly wings: ReadonlyArray<Wing>
        readonly split: boolean
      }
    /** One slope over the rectangle `over`, or over the footprint itself where it names none. */
    | { readonly form: "shed"; readonly slope: Slope; readonly over?: Frame }
    | { readonly form: "pyramid"; readonly x: number; readonly y: number; readonly out: number }
    /** Slopes rising `pitch` m a metre from every wall of a footprint of no right-angled wings, each a flat polygon of map points and their heights over the eaves, and where they peak. */
    | {
        readonly form: "skeleton"
        readonly facets: ReadonlyArray<ReadonlyArray<Corner3>>
        readonly pitch: number
        readonly peak: Peak
      }
    /** A floor `floor` m over the eaves (under them where negative), the walls `rise` m over them. */
    | { readonly form: "flat"; readonly floor: number }
  )

/** Half the depth of a pitched roof at most, m: past it a ridge would stand higher than a storey over the eaves. */
const DEEPEST = 12
/** A parapet's height, m, and the most it is of its walls'. */
const PARAPET = { height: 0.9, share: 0.15 } as const
/** The highest a single slope, and a metal roof, climbs, m. */
const CLIMB = { shed: 1.6, metal: 2.5 } as const
/** A side faces the way its walls do within 45°, as a cosine. */
const FACES = Math.SQRT1_2
/** How far what a roof covers stays under it, m: in the roof's own plane it shows through as specks. */
export const TUCK = 0.03
/** A shared wall stands this far in from its side of the rectangle at least, m, for a roof over the whole of it to lie over the neighbour. */
const INSET = 0.5
/** The least share of a footprint's half-depth its nearest wall's line lies from its middle for a peak over it: a notch nearer in would flatten it, and it is hipped. */
const PEAKED = 0.5
/** Share of a side another building stands against from which the ridge runs onto it. */
const PARTY = 0.5

/** The length of `b`'s walls another building stands against, on each side of a rectangle whose long axis is (ux, uy), m: −u, +u, −v, +v. */
const partyWalls = (b: Building, ux: number, uy: number): Sides => {
  const sides: [number, number, number, number] = [0, 0, 0, 0],
    ring = b.outer
  for (const k of b.shared ?? []) {
    const j = (2 * k + 2) % ring.length,
      dx = ring[j]! - ring[2 * k]!,
      dy = ring[j + 1]! - ring[2 * k + 1]!,
      len = Math.hypot(dx, dy)
    // The outside is to the right of travel: (dy, −dx).
    const u = (dy * ux - dx * uy) / len,
      v = (-dx * ux - dy * uy) / len
    if (Math.abs(u) > FACES) sides[u < 0 ? 0 : 1] += len
    else sides[v < 0 ? 2 : 3] += len
  }
  return sides
}

/** `value` on every side but those of `sides` another building stands against. */
const clear = (value: number, sides: Sides): Sides =>
  sides.map((len) => (len > 0 ? 0 : value)) as unknown as Sides

/** What stands past an end of a wing: nothing, another building, a wing that meets it, or the one it runs on into. */
type Beyond = "open" | "party" | "wing" | "host"

/** The ends of a wing `l` by `w` m: open ones are hipped where the recipe's `form` is, and one another wing meets, so that wing's ridge meets a slope, where the hips fit. */
const endsOf = (
  form: "hip" | "gable",
  l: number,
  w: number,
  beyond: readonly [Beyond, Beyond],
): readonly [End, End] => {
  const sloped = (at: Beyond) => at === "wing" || (at === "open" && form === "hip"),
    fits = beyond.filter(sloped).length * w <= 2 * l + 1e-6,
    end = (at: Beyond): End => (at === "host" ? "joined" : sloped(at) && fits ? "hip" : "gable")
  return [end(beyond[0]), end(beyond[1])]
}

/** A roof of two slopes over the rectangle `box` of `b`, its ridge along it, or across where another building stands against its long sides. */
const overBox = (
  b: Building,
  box: OrientedBox,
  form: "hip" | "gable",
  { pitch, eaves }: RoofStyle,
): Wing => {
  const party = partyWalls(b, box.ux, box.uy),
    ends = (party[0] + party[1]) / (4 * box.b),
    sides = (party[2] + party[3]) / (4 * box.a),
    onSide = Math.max(party[2], party[3]) >= PARTY * 2 * box.a,
    across = onSide && sides > ends && box.a < DEEPEST
  // Turned a quarter to the left, +u is +v and +v is −u.
  const [ux, uy, l, w] = across ? [-box.uy, box.ux, box.b, box.a] : [box.ux, box.uy, box.a, box.b],
    held: Sides = across ? [party[2], party[3], party[1], party[0]] : party
  return {
    cx: box.cx,
    cy: box.cy,
    ux,
    uy,
    l,
    w,
    pitch,
    ends: endsOf(form, l, w, [held[0] > 0 ? "party" : "open", held[1] > 0 ? "party" : "open"]),
    out: clear(eaves, held),
  }
}

/** On which of `a`'s sides (0 −u, 1 +u, 2 −v, 3 +v) `c` meets it, and whether along the whole of that side; undefined where they do not meet. */
const meetingOf = (
  a: Rect,
  c: Rect,
): { readonly side: number; readonly whole: boolean } | undefined => {
  const over = (a0: number, a1: number, c0: number, c1: number) =>
      Math.min(a1, c1) > Math.max(a0, c0),
    acrossV = c.v0 <= a.v0 && c.v1 >= a.v1,
    alongU = c.u0 <= a.u0 && c.u1 >= a.u1
  if (over(a.v0, a.v1, c.v0, c.v1)) {
    if (c.u1 === a.u0) return { side: 0, whole: acrossV }
    if (c.u0 === a.u1) return { side: 1, whole: acrossV }
  }
  if (over(a.u0, a.u1, c.u0, c.u1)) {
    if (c.v1 === a.v0) return { side: 2, whole: alongU }
    if (c.v0 === a.v1) return { side: 3, whole: alongU }
  }
  return undefined
}

/**
 * The wings of a split footprint, `rects` in the frame of `box`, the deepest first. A wing runs its
 * ridge into the slope of one before it that spans its whole end and is as deep; past a narrower
 * one its ridge would show over that one's, and past one that spans less it would hang in the air.
 */
const overWings = (
  b: Building,
  box: OrientedBox,
  rects: ReadonlyArray<Rect>,
  form: "hip" | "gable",
  { pitch, eaves }: RoofStyle,
): ReadonlyArray<Wing> => {
  const wings: Array<Wing> = [],
    party = partyWalls(b, box.ux, box.uy)
  for (const [n, r] of rects.entries()) {
    const beyond = party.map((len): Beyond => (len > 0 ? "party" : "open")),
      // The half-depth of the wing before it that spans each side, m.
      hosts = [0, 0, 0, 0]
    rects.forEach((other, m) => {
      const met = m === n ? undefined : meetingOf(r, other)
      if (met === undefined) return
      beyond[met.side] = "wing"
      if (m < n && met.whole) hosts[met.side] = wings[m]!.w
    })
    const a = (r.u1 - r.u0) / 2,
      c = (r.v1 - r.v0) / 2,
      intoU = Math.max(hosts[0]!, hosts[1]!) >= c,
      intoV = Math.max(hosts[2]!, hosts[3]!) >= a,
      across = intoU === intoV ? c > a : intoV,
      [l, w] = across ? [c, a] : [a, c],
      // Turned a quarter to the left, +u is +v and +v is −u.
      sides = across ? ([2, 3, 1, 0] as const) : ([0, 1, 2, 3] as const),
      end = (k: 0 | 1): Beyond => (hosts[sides[k]]! >= w ? "host" : beyond[sides[k]]!)
    const u = (r.u0 + r.u1) / 2,
      v = (r.v0 + r.v1) / 2
    wings.push({
      cx: box.cx + box.ux * u - box.uy * v,
      cy: box.cy + box.uy * u + box.ux * v,
      ux: across ? -box.uy : box.ux,
      uy: across ? box.ux : box.uy,
      l,
      w,
      pitch,
      ends: endsOf(form, l, w, [end(0), end(1)]),
      // Where another wing meets a side, its roof covers the eaves.
      out: sides.map((k) => (party[k] > 0 ? 0 : eaves)) as unknown as Sides,
    })
  }
  return wings
}

/** One slope over the rectangle `box` of `b`, its high side against the building it leans on, else at the back. */
const shedOver = (b: Building, box: OrientedBox, { pitch, eaves }: RoofStyle): Roof => {
  const party = partyWalls(b, box.ux, box.uy),
    door = doorEdge(b)
  let high = party.indexOf(Math.max(...party))
  if (party[high] === 0) {
    const ring = b.outer,
      k = 2 * Math.max(0, door),
      j = (k + 2) % ring.length,
      dx = ring[j]! - ring[k]!,
      dy = ring[j + 1]! - ring[k + 1]!,
      // The way the front faces, (dy, −dx), in the rectangle's frame.
      u = dy * box.ux - dx * box.uy,
      v = -dx * box.ux - dy * box.uy
    if (Math.abs(u) > Math.abs(v)) high = u > 0 ? 0 : 1
    else high = v > 0 ? 2 : 3
  }
  // The slope climbs along (ux, uy), so the wing's ends are its foot and its head.
  const [ux, uy, l, w] = [
      [-box.ux, -box.uy, box.a, box.b],
      [box.ux, box.uy, box.a, box.b],
      [box.uy, -box.ux, box.b, box.a],
      [-box.uy, box.ux, box.b, box.a],
    ][high] as [number, number, number, number],
    out = clear(eaves, partyWalls(b, ux, uy)),
    slope = Math.min(pitch, CLIMB.shed / (2 * l))
  return {
    form: "shed",
    rise: (2 * l + out[1]) * slope,
    slope: { ux, uy, from: box.cx * ux + box.cy * uy - l, pitch: slope },
    over: { cx: box.cx, cy: box.cy, ux, uy, l, w, out },
  }
}

/** One low metal slope over a footprint of any outline, across its rectangle `box`. */
const metalOver = (box: OrientedBox, { pitch }: RoofStyle): Roof => {
  const rise = Math.min(2 * box.b * pitch, CLIMB.metal),
    ux = -box.uy,
    uy = box.ux
  return {
    form: "shed",
    rise,
    slope: { ux, uy, from: box.cx * ux + box.cy * uy - box.b, pitch: rise / (2 * box.b) },
  }
}

/** The least distance from (x, y) to the lines the walls of `ring` stand on, m: 0 where it lies past one. */
const nearestWall = (ring: ReadonlyArray<number>, x: number, y: number): number => {
  let near = Number.POSITIVE_INFINITY
  for (let k = 0, n = ring.length; k < n; k += 2) {
    const dx = ring[(k + 2) % n]! - ring[k]!,
      dy = ring[(k + 3) % n]! - ring[k + 1]!
    near = Math.min(
      near,
      ((y - ring[k + 1]!) * dx - (x - ring[k]!) * dy) / (Math.hypot(dx, dy) || 1),
    )
  }
  return Math.max(0, near)
}

/** Whether a roof over the whole rectangle `box` of `b` would lie over a neighbour: a wall one stands against is set in from its side. */
const overNeighbour = (b: Building, box: OrientedBox): boolean => {
  const ring = b.outer
  return (b.shared ?? []).some((k) => {
    const j = (2 * k + 2) % ring.length,
      dx = ring[j]! - ring[2 * k]!,
      dy = ring[j + 1]! - ring[2 * k + 1]!,
      x = (ring[2 * k]! + ring[j]!) / 2 - box.cx,
      y = (ring[2 * k + 1]! + ring[j + 1]!) / 2 - box.cy,
      facesU = Math.abs(dy * box.ux - dx * box.uy) > FACES * Math.hypot(dx, dy)
    return facesU
      ? box.a - Math.abs(x * box.ux + y * box.uy) > INSET
      : box.b - Math.abs(y * box.ux - x * box.uy) > INSET
  })
}

/** The peak over a footprint, pitched to its nearest wall; undefined where a notch would flatten it. */
const peakOver = (b: Building, { cx: x, cy: y, b: half }: OrientedBox, style: RoofStyle) => {
  const near = nearestWall(b.outer, x, y)
  return near < PEAKED * half
    ? undefined
    : ({
        form: "pyramid",
        x,
        y,
        out: b.shared === undefined ? style.eaves : 0,
        rise: near * style.pitch,
      } as const)
}

/** The roof of two slopes over each of `wings`; undefined where one is too deep. */
const pitchedOver = (
  wings: ReadonlyArray<Wing>,
  split: boolean,
  metal: boolean,
): Roof | undefined => {
  if (!metal && wings.some(({ l, w }) => Math.min(l, w) >= DEEPEST)) return undefined
  const deepest = Math.max(...wings.map(({ w }) => w)),
    // One pitch for all, so their slopes meet; a wide metal roof's is lower.
    pitch = metal ? Math.min(wings[0]!.pitch, CLIMB.metal / deepest) : wings[0]!.pitch
  return {
    form: wings.some(({ ends }) => ends.includes("hip")) ? "hip" : "gable",
    wings: wings.map((wing) => ({ ...wing, pitch })),
    split,
    rise: deepest * pitch,
  }
}

/** The flat roof of a building whose walls stand `walls` m to the eaves: behind a parapet, or `sunk` m under the walls' top. */
export const flatRoof = (walls: number, sunk?: number): Roof =>
  sunk === undefined
    ? { form: "flat", rise: Math.min(PARAPET.height, PARAPET.share * walls), floor: 0 }
    : { form: "flat", rise: 0, floor: -Math.min(sunk, walls / 2) }

/** The roof of `b`, whose walls stand `walls` m to the eaves, in the form its recipe gives it where its footprint takes one. */
export const roofOf = (b: Building, form: RoofForm, style: RoofStyle, walls: number): Roof => {
  const flat = flatRoof(walls),
    metal = style.metal === true
  if (form === "flat") return flat
  const box = orientedBox(b.outer),
    bare = metal ? metalOver(box, style) : flat
  if (b.holes !== undefined) return bare
  const slopes = form === "hip" || form === "pyramid" ? "hip" : "gable",
    fills = fillsBox(b.outer, box),
    split = () => {
      const rects = wingsOf(b.outer, box)
      return rects && pitchedOver(overWings(b, box, rects, slopes, style), true, metal)
    },
    hipped = (): Roof | undefined => {
      const over = metal ? undefined : hippedOver(b, style.pitch, style.eaves, DEEPEST)
      return over && { form: "skeleton", pitch: style.pitch, ...over }
    }
  if (!fills) return split() ?? hipped() ?? bare
  const over = overNeighbour(b, box)
  if (over && form !== "pyramid") {
    const wings = split()
    if (wings !== undefined || metal) return wings ?? bare
  }
  if (box.b >= DEEPEST && !metal) return flat
  if (form === "shed") return shedOver(b, box, style)
  return (
    (form === "pyramid" ? peakOver(b, box, style) : undefined) ??
    pitchedOver([overBox(b, box, slopes, style)], false, metal) ??
    bare
  )
}

/** How far `wing`'s slopes stand over the eaves at map point (x, y) inside its rectangle, m. */
const wingAt = (wing: Wing, x: number, y: number): number => {
  const dx = x - wing.cx,
    dy = y - wing.cy,
    u = dx * wing.ux + dy * wing.uy,
    v = dy * wing.ux - dx * wing.uy,
    run = (end: End, left: number) => (end === "hip" ? left : wing.w)
  return (
    wing.pitch *
    Math.min(wing.w - Math.abs(v), run(wing.ends[0], u + wing.l), run(wing.ends[1], wing.l - u))
  )
}

/** How far the walls under `roof` climb over the eaves at (x, y) on them to meet it, m; none under a split one, whose wings close their own gables, nor a hipped one's. */
export const riseAt = (roof: Roof, x: number, y: number): number => {
  if (roof.form === "shed")
    return (x * roof.slope.ux + y * roof.slope.uy - roof.slope.from) * roof.slope.pitch
  if ((roof.form === "hip" || roof.form === "gable") && !roof.split)
    return Math.max(0, wingAt(roof.wings[0]!, x, y))
  return 0
}

/** Whether `roof` reaches past the walls under it. */
const overhangs = (roof: Roof): boolean => {
  if (roof.form === "hip" || roof.form === "gable")
    return roof.wings.some(({ out }) => out.some((m) => m > 0))
  if (roof.form === "skeleton") return roof.facets.some((facet) => facet.some(([, , h]) => h < 0))
  return roof.form === "shed" ? roof.over !== undefined : roof.form === "pyramid" && roof.out > 0
}

/**
 * The rises of a wall from (ax, ay) to (bx, by) under `roof`, as [share of the way, m over the eaves]
 * at its corners and where it passes under a ridge: TUCK under the roof, or up to its very edge
 * where no eaves hang over it (a `shared` wall, a roof with no overhang), as a gap there shows.
 */
export const wallTop = (
  roof: Roof,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  shared = false,
): Array<readonly [number, number]> => {
  const at = [0, 1],
    tuck = shared || !overhangs(roof) ? 0 : TUCK
  if ((roof.form === "hip" || roof.form === "gable") && !roof.split) {
    const { cx, cy, ux, uy } = roof.wings[0]!,
      va = (ay - cy) * ux - (ax - cx) * uy,
      vb = (by - cy) * ux - (bx - cx) * uy
    if (va * vb < 0) at.splice(1, 0, va / (va - vb))
  }
  return at.map((t) => [t, riseAt(roof, ax + (bx - ax) * t, ay + (by - ay) * t) - tuck])
}
