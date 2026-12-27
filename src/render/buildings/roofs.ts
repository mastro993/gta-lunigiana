/**
 * Roofs. A footprint that nearly fills its rectangle, and is not too deep, takes the form its recipe
 * gives it; one of right-angled wings takes it wing by wing at one eave; any other is flat behind a
 * parapet, or on an industrial shed one low metal slope. `roofOf` works a roof out once, and
 * the drawing (`roof-mesh.ts`), the walls that close it (`wallTop`) and the sight line's ridge
 * (`rise`) all read it, so none disagrees with another.
 *
 * @module render/buildings/roofs
 */
import type { Building } from "../../sim/map/index.ts"
import { doorEdge } from "./facades.ts"
import { fillsBox, type OrientedBox, orientedBox, type Rect, wingsOf } from "./footprints.ts"

/** The forms a recipe chooses between: hipped, two slopes between gables, one slope, slopes to a point over the walls, flat. */
export type RoofForm = "hip" | "gable" | "shed" | "pyramid" | "flat"

/** How a recipe builds its roofs. */
export interface RoofStyle {
  /** Rise a metre, 0.4 at most (≈ 22°, coppi's). */
  readonly pitch: number
  /** Overhang past the walls, m. */
  readonly eaves: number
  /** A metal roof: low, over a footprint of any depth, and never flat. */
  readonly metal?: true
  /** How far under its walls' top a flat roof's floor lies in place of a parapet over it, m: a roofless ruin's. */
  readonly sunk?: number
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

/**
 * An end of a wing's ridge: hipped; a gable, which the building's own wall climbs to close; an
 * `inner` gable, over a wing that joins it, where no wall stands; or `joined`, run on into the
 * slope of the wing it joins.
 */
type End = "hip" | "gable" | "inner" | "joined"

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
} & (
  | { readonly form: "hip" | "gable"; readonly wings: ReadonlyArray<Wing> }
  /** One slope over the rectangle `over`, or over the footprint itself where it names none. */
  | { readonly form: "shed"; readonly slope: Slope; readonly over?: Frame }
  | { readonly form: "pyramid"; readonly x: number; readonly y: number; readonly out: number }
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
/** How far a wall may stand past the rectangle its roof is laid over, m. */
const OFF = 2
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

/** What stands at an end of a wing: nothing, another building, a wing after it that joins it, or the wing before it that it joins. */
type Beyond = "open" | "party" | "later" | "earlier"

/** The ends of a wing `l` by `w` m: open ones are hipped where the recipe's `form` is and the slope fits, and one a later wing joins, so that wing's ridge meets a slope. */
const endsOf = (
  form: "hip" | "gable",
  l: number,
  w: number,
  beyond: readonly [Beyond, Beyond],
): readonly [End, End] => {
  const sloped = (at: Beyond) => at === "later" || (at === "open" && form === "hip"),
    fits = beyond.filter(sloped).length * w <= 2 * l + 1e-6
  const end = (at: Beyond): End =>
    at === "earlier" ? "joined" : sloped(at) && fits ? "hip" : at === "later" ? "inner" : "gable"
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

/** Whether two rectangles share a stretch of side, and on which of `a`'s sides `c` lies: 0 −u, 1 +u, 2 −v, 3 +v. */
const joinOf = (a: Rect, c: Rect): number | undefined => {
  const along = Math.min(a.u1, c.u1) - Math.max(a.u0, c.u0),
    across = Math.min(a.v1, c.v1) - Math.max(a.v0, c.v0)
  if (across > 0 && c.u1 === a.u0) return 0
  if (across > 0 && c.u0 === a.u1) return 1
  if (along > 0 && c.v1 === a.v0) return 2
  if (along > 0 && c.v0 === a.v1) return 3
  return undefined
}

/**
 * The wings of a split footprint, `rects` in the frame of `box`, the deepest first: each runs its
 * ridge into the wing before it that it joins, unless it is the wider, whose ridge would pass over it.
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
    const beyond = party.map((len): Beyond => (len > 0 ? "party" : "open"))
    // The half-depth of the narrowest wing before it that it joins: a wider wing's ridge would pass over that one's.
    let room = Number.POSITIVE_INFINITY
    rects.forEach((other, m) => {
      const side = m === n ? undefined : joinOf(r, other)
      if (side === undefined || beyond[side] === "earlier") return
      beyond[side] = m > n ? "later" : "earlier"
      if (m < n) room = Math.min(room, wings[m]!.w)
    })
    const a = (r.u1 - r.u0) / 2,
      c = (r.v1 - r.v0) / 2,
      alongU = beyond.slice(0, 2).includes("earlier") && c <= room,
      alongV = beyond.slice(2).includes("earlier") && a <= room,
      across = alongU === alongV ? c > a : alongV
    const u = (r.u0 + r.u1) / 2,
      v = (r.v0 + r.v1) / 2,
      [l, w] = across ? [c, a] : [a, c],
      // Turned a quarter to the left, +u is +v and +v is −u.
      sides = across ? ([2, 3, 1, 0] as const) : ([0, 1, 2, 3] as const),
      end = (k: 0 | 1): Beyond => {
        const at = beyond[sides[k]]!
        return at === "earlier" && w > room ? "later" : at
      }
    wings.push({
      cx: box.cx + box.ux * u - box.uy * v,
      cy: box.cy + box.uy * u + box.ux * v,
      ux: across ? -box.uy : box.ux,
      uy: across ? box.ux : box.uy,
      l,
      w,
      pitch,
      ends: endsOf(form, l, w, [end(0), end(1)]),
      // A later wing's roof covers the eaves it joins.
      out: sides.map((k) =>
        party[k] > 0 || beyond[k] === "earlier" ? 0 : eaves,
      ) as unknown as Sides,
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
      v = -(ring[j]! - ring[k]!) * box.ux - (ring[j + 1]! - ring[k + 1]!) * box.uy
    high = v > 0 ? 2 : 3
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

/** The roof of `b`, whose walls stand `walls` m to the eaves, in the form its recipe gives it where its footprint takes one. */
export const roofOf = (b: Building, form: RoofForm, style: RoofStyle, walls: number): Roof => {
  if (style.sunk !== undefined)
    return { form: "flat", rise: 0, floor: -Math.min(style.sunk, walls / 2) }
  const flat = {
    form: "flat",
    rise: Math.min(PARAPET.height, PARAPET.share * walls),
    floor: 0,
  } as const
  const metal = style.metal === true
  if (form === "flat" && !metal) return flat
  const box = orientedBox(b.outer),
    pitched = b.holes === undefined ? pitchedOver(b, box, form, style) : undefined
  return pitched ?? (metal ? metalOver(box, style) : flat)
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

/** The pitched roof of a footprint with no courtyard; undefined where it is too deep or of no right-angled wings. */
const pitchedOver = (
  b: Building,
  box: OrientedBox,
  form: RoofForm,
  style: RoofStyle,
): Roof | undefined => {
  const slopes = form === "hip" || form === "pyramid" ? "hip" : "gable",
    deepest = style.metal === true ? Number.POSITIVE_INFINITY : DEEPEST
  let wings: ReadonlyArray<Wing>
  if (fillsBox(b.outer, box)) {
    if (box.b >= deepest) return undefined
    if (form === "shed") return shedOver(b, box, style)
    if (form === "pyramid") {
      const near = nearestWall(b.outer, box.cx, box.cy)
      if (near >= PEAKED * box.b)
        return {
          form,
          x: box.cx,
          y: box.cy,
          out: b.shared === undefined ? style.eaves : 0,
          rise: near * style.pitch,
        }
    }
    wings = [overBox(b, box, slopes, style)]
  } else {
    const rects = wingsOf(b.outer, box)
    if (rects === undefined) return undefined
    wings = overWings(b, box, rects, slopes, style)
    if (wings.some(({ l, w }) => Math.min(l, w) >= deepest)) return undefined
  }
  if (style.metal === true)
    wings = wings.map((w) => ({ ...w, pitch: Math.min(w.pitch, CLIMB.metal / w.w) }))
  return {
    form: wings.some(({ ends }) => ends.includes("hip")) ? "hip" : "gable",
    wings,
    rise: Math.max(...wings.map(({ w, pitch }) => w * pitch)),
  }
}

/** How far `wing`'s slopes stand over the eaves at map point (x, y), m; 0 or less past its walls. */
const wingAt = (wing: Wing, x: number, y: number): number => {
  const dx = x - wing.cx,
    dy = y - wing.cy,
    u = dx * wing.ux + dy * wing.uy,
    v = dy * wing.ux - dx * wing.uy,
    // Past a gable the wall may stand a little off the rectangle it was split or squared to.
    run = (end: End, left: number) =>
      end === "hip" ? left : left >= (end === "joined" ? -wing.w : -OFF) ? wing.w : -1
  return (
    wing.pitch *
    Math.min(wing.w - Math.abs(v), run(wing.ends[0], u + wing.l), run(wing.ends[1], wing.l - u))
  )
}

/** How far the walls of a pitched roof climb over the eaves at (x, y) on them to meet it, m. */
export const riseAt = (roof: Roof, x: number, y: number): number => {
  if (roof.form === "shed")
    return (x * roof.slope.ux + y * roof.slope.uy - roof.slope.from) * roof.slope.pitch
  if (roof.form === "hip" || roof.form === "gable")
    return Math.max(0, ...roof.wings.map((w) => wingAt(w, x, y)))
  return 0
}

/** Whether `roof` reaches past the walls under it. */
const overhangs = (roof: Roof): boolean => {
  if (roof.form === "hip" || roof.form === "gable")
    return roof.wings.some(({ out }) => out.some((m) => m > 0))
  return roof.form === "shed" ? roof.over !== undefined : roof.form === "pyramid" && roof.out > 0
}

/**
 * The rises of a wall from (ax, ay) to (bx, by) under `roof`, as [share of the way, m over the eaves]
 * at its corners and wherever it passes under a ridge: TUCK under the roof, or up to its very edge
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
  if (roof.form === "hip" || roof.form === "gable")
    for (const { cx, cy, ux, uy } of roof.wings) {
      const va = (ay - cy) * ux - (ax - cx) * uy,
        vb = (by - cy) * ux - (bx - cx) * uy
      if (va * vb < 0) at.push(va / (va - vb))
    }
  return at
    .sort((a, b) => a - b)
    .map((t) => [t, riseAt(roof, ax + (bx - ax) * t, ay + (by - ay) * t) - tuck])
}
