/**
 * The ground model: where the ground is, in metres a.s.l., from ground data. The terrain as the mesh
 * draws it (each 4 m cell split along its south-west to north-east diagonal), station platforms at
 * their tops, at-grade roads floating `ROAD_LIFT` above their profile, and bridge decks and tunnels.
 * It reads no map: an adapter hands it the terrain's nodes, the road buckets holding a point and a
 * road's line near it (`GroundData`), so the game (`./ground.ts`, from the tiles) and the tests
 * (`wholeGround`, from whole data) read the same rules, and answer to the bit alike for the same data
 * (docs/adr/0003-ground-model.md). The map build reads it too, over its own data
 * (src/tools/build-ground.ts).
 *
 * @module map/ground-model
 */
import { pointInRing, segD2, segDist2 } from "../collide.ts"
import { addToBuckets, bucketItems, emptyBuckets } from "./buckets.ts"
import {
  behind,
  BUCKET,
  type GroundRoad,
  groundBuckets,
  approachUnder,
  leadsOff,
  type RoadBuckets,
  pastMouth,
  wallsOf,
  wheelReach,
  type RoadSegment,
  underCut,
} from "./ground-buckets.ts"
import { HALO, ON_DECK, ONE_LEVEL, ROAD_LIFT, roadClassOf } from "./kinds.ts"

/** Which way the ground faces: the north and up parts of its unit normal. */
export interface Facing {
  readonly north: number
  readonly up: number
}
/** Flat ground: what a road, a bridge deck, a platform or a tunnel's floor counts as. */
export const FLAT_GROUND: Facing = { north: 0, up: 1 }
/** Which way the ground at a point faces (the model's `facingAt` gives the map's; it reads the tiles there). */
export type FacingAt = (x: number, y: number, near: number) => Facing

/** A station platform or rail-level walkway: its rings (outer, then holes) and its top along its axis, m a.s.l. */
export interface GroundPlatform {
  readonly rings: ReadonlyArray<ReadonlyArray<number>>
  readonly axis: ReadonlyArray<number>
  readonly top: ReadonlyArray<number>
}

/** What the ground model reads: the port each adapter fills. */
export interface GroundData {
  /** The terrain node cells are counted from, m, and the cells' side, m. */
  readonly anchor: { readonly x: number; readonly y: number }
  readonly cell: number
  /**
   * Writes the nodes of cell (fi, fj), counted from `anchor`, in whole decimetres into `out` as
   * south-west, south-east, north-west, north-east; any (fi, fj), the nodes past the grid's edge
   * the edge's (the apron beyond the map continues the landscape).
   */
  readonly corners: (fi: number, fj: number, out: Int32Array) => void
  /** The road buckets (`groundBuckets`) that hold every road reaching the 16 m bucket whose middle is (x, y). */
  readonly roadsAt: (x: number, y: number) => RoadBuckets
  /** Road `index`, its line whole, wherever (x, y) lies within `HALO` of it; else undefined or the road. */
  readonly road: (index: number, x: number, y: number) => GroundRoad | undefined
  /** Every platform, in the map's order. */
  readonly platforms: ReadonlyArray<GroundPlatform>
}

/** Where a point lies in a road tunnel's bore (`boreAt`). */
export interface InBore {
  /** The bore's floor there, m a.s.l., and its grade along (ux, uy). */
  readonly floor: number
  readonly grade: number
  /** The nearest point of the bore's line, and the way the line runs there (a unit). */
  readonly x: number
  readonly y: number
  readonly ux: number
  readonly uy: number
}

/** A platform's rings, its box and its top along its axis. */
interface PlatformShape {
  readonly rings: ReadonlyArray<ReadonlyArray<number>>
  readonly box: readonly [number, number, number, number]
  readonly axis: ReadonlyArray<number>
  readonly top: ReadonlyArray<number>
}

/** How far apart `rolledTo` reads the ground along its way, m: a deck or a ramp rises less than ON_DECK over it up to a 50% grade. */
const STRIDE = 1

/** Ground within this of the terrain mesh is the terrain, m: under the lowest road's lift (`ROAD_LIFT.path`). */
const ON_TERRAIN = 0.01

/** How far over a wheel's ground (m) `drawnZ` looks for the surface drawn there: junction and hairpin ribbons stand up to 2.9 m over it. */
const DRAWN_REACH = 3

/** The ground's lookups over `data`. */
export const groundModel = (data: GroundData) => {
  const { x: AX, y: AY } = data.anchor,
    CELL = data.cell,
    readCorners = data.corners,
    roadsAt = data.roadsAt,
    roadOf = data.road

  /** Scratch for the four nodes of a cell. */
  const corners = new Int32Array(4)

  /**
   * Terrain elevation under (x, y) on the drawn mesh: each cell is split along its south-west to
   * north-east diagonal. The cell is measured from the anchor.
   */
  const terrainZ = (x: number, y: number): number => {
    const fx = (x - AX) / CELL,
      fy = (y - AY) / CELL
    const fi = Math.floor(fx),
      fj = Math.floor(fy)
    const u = fx - fi,
      v = fy - fj
    readCorners(fi, fj, corners)
    const sw = corners[0]! / 10,
      se = corners[1]! / 10,
      nw = corners[2]! / 10,
      ne = corners[3]! / 10
    return u >= v ? sw + (se - sw) * u + (ne - se) * v : sw + (ne - nw) * u + (nw - sw) * v
  }

  /**
   * The road segments reaching into bucket (bx, by) (the one holding (x, y) is (⌊x / 16⌋, ⌊y / 16⌋)), by road then vertex, as the
   * buckets holding the bucket's middle have them: a box lookup crossing a seam reads each bucket from its own tile.
   */
  const segmentsIn = (bx: number, by: number): ReadonlyArray<RoadSegment> =>
    bucketItems(roadsAt(BUCKET * bx + BUCKET / 2, BUCKET * by + BUCKET / 2), bx, by)

  /** Every platform in 16 m buckets by its box, in `data.platforms` order. */
  const platforms = emptyBuckets<PlatformShape>(BUCKET)
  for (const { rings, axis, top } of data.platforms) {
    const outer = rings[0]!
    let x0 = outer[0]!,
      y0 = outer[1]!,
      x1 = x0,
      y1 = y0
    for (let k = 2; k + 1 < outer.length; k += 2)
      [x0, y0, x1, y1] = [
        Math.min(x0, outer[k]!),
        Math.min(y0, outer[k + 1]!),
        Math.max(x1, outer[k]!),
        Math.max(y1, outer[k + 1]!),
      ]
    addToBuckets(platforms, { rings, box: [x0, y0, x1, y1], axis, top }, x0, y0, x1, y1)
  }

  /**
   * The top of the station platform or rail-level walkway at (x, y), m a.s.l.: its top at the
   * nearest point of its axis; undefined off every platform.
   */
  const platformTop = (x: number, y: number): number | undefined => {
    for (const p of bucketItems(platforms, Math.floor(x / BUCKET), Math.floor(y / BUCKET))) {
      const [x0, y0, x1, y1] = p.box
      if (x < x0 || x > x1 || y < y0 || y > y1 || !pointInRing(x, y, p.rings[0]!)) continue
      if (p.rings.some((hole, i) => i > 0 && pointInRing(x, y, hole))) continue
      let best = Number.MAX_VALUE,
        top = p.top[0]!
      for (let k = 0; k + 1 < p.top.length; k++) {
        const { d2, t } = segDist2(
          x,
          y,
          p.axis[2 * k]!,
          p.axis[2 * k + 1]!,
          p.axis[2 * k + 2]!,
          p.axis[2 * k + 3]!,
        )
        if (d2 < best) [best, top] = [d2, p.top[k]! + (p.top[k + 1]! - p.top[k]!) * t]
      }
      return top
    }
    return undefined
  }

  /** Surface elevation of a road whose profile is `z` (m a.s.l.) at (x, y): at-grade roads never dip under the terrain mesh. */
  const roadZ = (z: number, x: number, y: number, lift: number, lifted: boolean): number =>
    (lifted ? z : Math.max(z, terrainZ(x, y))) + lift

  /**
   * Surface elevation of segment `s` at (x, y), or undefined when (x, y) lies farther than `reach` m
   * off it, by default a wheel's (`wheelReach`), or past the lines across one of its mouths
   * (`pastMouth`), where the approach's own ground lies. Held flat at the mouth's level out to `half` past it, a road tunnel's
   * floor stood 0.5 m over the SR445's approach climbing 13% to its east mouth (issue #265).
   */
  const onSegment = (s: RoadSegment, x: number, y: number, reach?: number): number | undefined => {
    const { d2, t } = segDist2(x, y, s.ax, s.ay, s.bx, s.by),
      r = reach ?? wheelReach(s)
    return d2 > r * r || pastMouth(s, x, y)
      ? undefined
      : roadZ(s.za + (s.zb - s.za) * t, x, y, s.lift, s.lifted)
  }

  /**
   * Surface elevation of bridge or tunnel segment `s` at (x, y) for someone on foot, or undefined beyond its walkers' verges: within
   * `foot` m of it, and past its ends no farther along it than its carriageway's `half` (a wheel's reach at grade), so the verges at a span's
   * end do not hold a walker on its level over the next span rising from there (consecutive bridge ways), where a wheel goes on; none past a
   * tunnel's mouth (`onSegment`). A road tunnel's floor reaches round its ends as a wheel's does: cut to `half` there, the outside of a
   * bore's bend held no walker, who stood 9.4 m up on the hill round Cesena's path tunnel 615269461 (issue #265).
   */
  const onVerge = (s: RoadSegment, x: number, y: number): number | undefined => {
    if (s.bore !== undefined) return onSegment(s, x, y, s.foot)
    const ex = s.bx - s.ax,
      ey = s.by - s.ay,
      l2 = ex * ex + ey * ey,
      u = l2 > 0 ? ((x - s.ax) * ex + (y - s.ay) * ey) / l2 : 0,
      past = Math.max(0, -u, u - 1)
    return past * past * l2 > s.half * s.half ? undefined : onSegment(s, x, y, s.foot)
  }

  /** `groundZ` below, the bores holding an actor in them only with `bores` (not `atGrade`). */
  const surfaceZ = (
    x: number,
    y: number,
    near: number | undefined,
    verges: boolean,
    bores: boolean,
  ): number => {
    const segments = segmentsIn(Math.floor(x / BUCKET), Math.floor(y / BUCKET))
    const terrain = terrainZ(x, y),
      platform = platformTop(x, y)
    let best = Math.max(terrain, platform ?? terrain),
      sum = 0,
      weights = 0,
      // Of the roads leading off a deck or out of a bore there: whether one is in that blend, and the blend of those `near` is on under the hill.
      leading = false,
      // and how far inside the one it is deepest in, as a share of its reach.
      leadIn = 0,
      sunkSum = 0,
      sunkWeights = 0
    for (const s of segments) {
      if (s.lifted) continue
      const { d2, t } = segDist2(x, y, s.ax, s.ay, s.bx, s.by)
      if (d2 > s.half * s.half || behind(s, x, y) || underCut(s, x, y, segments)) continue
      const z = s.za + (s.zb - s.za) * t,
        h = roadZ(z, x, y, s.lift, false),
        depth = s.half - Math.sqrt(d2),
        weight = depth * depth + 1e-9
      const leads = near !== undefined && leadsOff(s, x, y)
      if (leads) {
        leadIn = Math.max(leadIn, depth / s.half)
        const own = z + s.lift,
          off = Math.abs(own - near)
        if (h - near >= ON_DECK && off < ON_DECK) {
          sunkSum += weight * (ON_DECK - off) * own
          sunkWeights += weight * (ON_DECK - off)
          continue
        }
      }
      const under = near === undefined ? undefined : approachUnder(s, x, y)
      if (under !== undefined && near !== undefined) {
        const own = roadZ(under.z, x, y, under.lift, false)
        if (Math.abs(own - near) < Math.abs(h - near)) continue
      }
      sum += weight * h
      weights += weight
      leading ||= leads
    }
    if (weights > 0) best = Math.max(best, sum / weights)
    let score = near === undefined ? -best : Math.abs(best - near),
      // The decks and tunnels within ON_DECK of `near`: how many, the first's surface, and their blend.
      held = 0,
      first = 0,
      heldSum = 0,
      heldWeights = 0,
      heldIn = 0,
      // The floor of the road tunnel whose bore (x, y, `near`) lies in, nearest `near`, with `bores`.
      bored: number | undefined,
      boredOff = Infinity
    for (const s of segments) {
      if (!s.lifted) continue
      const h = verges ? onVerge(s, x, y) : onSegment(s, x, y)
      if (h === undefined) continue
      // A platform beside a rail bridge lies over its deck's edge.
      if (s.deck && platform !== undefined && platform >= h && platform - h < ONE_LEVEL) continue
      if (near === undefined) {
        if (-h < score) [best, score] = [h, -h]
        continue
      }
      const off = Math.abs(h - near)
      if (off >= ON_DECK) {
        if (off < score) [best, score] = [h, off]
        if (bores && weights === 0 && near > h && off < ONE_LEVEL && off < boredOff) {
          const walls = wallsOf(s)
          if (walls !== undefined && segD2(x, y, s.ax, s.ay, s.bx, s.by) <= walls * walls)
            [bored, boredOff] = [h, off]
        }
        continue
      }
      const inside =
          1 - Math.sqrt(segD2(x, y, s.ax, s.ay, s.bx, s.by)) / (verges ? s.foot : wheelReach(s)),
        weight = inside * inside * (ON_DECK - off) + 1e-9
      if (held++ === 0) first = h
      heldSum += weight * h
      heldWeights += weight
      heldIn = Math.max(heldIn, inside)
    }
    const sunk = sunkWeights > 0 ? sunkSum / sunkWeights : undefined
    if (held === 0) return sunk ?? bored ?? best
    const deck = held === 1 ? first : heldSum / heldWeights,
      road = sunk ?? (leading ? sum / weights : deck)
    return leadIn >= heldIn && road > deck && road - near! < ON_DECK ? road : deck
  }

  /**
   * Where an actor at (x, y) stands, m a.s.l. On a platform the ground is its top (`platformTop`), or
   * the terrain where that stands higher (the back of Monzone's north platform rises to the street);
   * elsewhere the terrain. At-grade roads are part of the ground (one ending where its line carries
   * on as a bridge's deck stops there under the deck, `underCut`, one widening at a joint in line
   * with a narrower one reaches behind the joint only as far as the narrower one does, `behind`, and
   * one reaching over a tunnel's approach in front of its mouth on another level, with no junction
   * with it, stops there where the approach's surface lies nearer `near`, `approachUnder`):
   * where several overlap (a junction), their surfaces blend, each weighted by the square of how deep
   * inside its carriageway the point is, so the ground stays continuous where their profiles disagree
   * (by up to a few metres); then the higher of that and the platform or terrain. Bridge decks and
   * tunnels compete with that ground for the one nearest `near`, the actor's previous elevation, so it
   * stays on the level it was on; without `near`, the highest wins. A deck within ON_DECK of `near`
   * wins outright: on a ramp over a gully the ground below can be nearer than the climbing deck, and
   * the actor must not drop onto it. But a road at grade leading off a deck or out of a road tunnel
   * (`leadsOff`) holds whoever goes up it: within ON_DECK of `near`, higher than the deck or the
   * floor there, and the point as deep inside it as inside them, a share of each one's reach (along a
   * tunnel past the steps off its side, the floor holds), it wins, where their round ends, or a bore running on through the foot of the steps
   * out of it, kept a walker on their level while the road climbed away over it; and where the
   * terrain stands over such a road ON_DECK or more above `near`, and the road's own profile within
   * ON_DECK of it, the actor stands on that profile, under the hill, till it comes out of it: the 4 m
   * grid holds no cut as narrow as the steps out of an underpass beside a street or a track, and up
   * those of Aulla's station (1388757323) a walker ended 5.5 m under them. Where several decks or tunnels are within ON_DECK of it (a fork,
   * the joint of two spans) they blend, each weighted by the square of how far inside its reach the
   * point lies, as a share of that reach, and by how much nearer than ON_DECK it stands, so the actor
   * keeps to the deck it is on, not to the one nearer its last level: at the SS1's fork by Sarzana
   * (86257908 climbing 8.3%, the tertiary 23277539 flat) the nearer kept a car's wheels 0.4 m and a
   * walker 0.6 m under the SS1's deck; weighted by the depth in metres, the SS1's 12 m carriageway
   * drew a car on the tertiary 0.5 m over its deck. With none within ON_DECK, an actor in a road
   * tunnel's bore, inside its walls (`wallsOf`) less than ONE_LEVEL over its floor, with no road at
   * grade there, stands on its floor (`bores`): the hill the bore is dug through is no ground in it,
   * where at a shallow end it lies lower than the bore's top (the portal's throat stands there), and
   * a way over it stands more than ONE_LEVEL over its floor (levels.map-test.ts). In the 5 m in from the
   * SR445's east mouth (552592651) the hill lay 0.2–1 m over the floor, and a car's wheel thrown
   * 0.55 m up off the 13% approach climbed it and rolled the car over (issue #265); wheels were
   * thrown up to 0.9 m there in either lane, 1.8 m in the kerbs. A deck less than ONE_LEVEL under a
   * platform's top reaches no farther than the platform's edge (a rail bridge's beside a station's
   * platform), or whoever stands there would sink to the deck. With `verges`, for someone on foot,
   * a deck or a tunnel reaches out to its walkers' verges.
   */
  const groundZ = (x: number, y: number, near?: number, verges = false): number =>
    surfaceZ(x, y, near, verges, true)

  /**
   * Where (x, y) lies in a road tunnel's bore (`InBore`): inside its walls (`wallsOf`), short of the
   * lines across its mouths (`pastMouth`), on the level nearest `near` within ONE_LEVEL of it;
   * undefined out of every bore. The see-through cut reads it to open over a tunnel ahead
   * (src/render/bore-ahead.ts).
   */
  const boreAt = (x: number, y: number, near: number): InBore | undefined => {
    let bore: RoadSegment | undefined,
      floor = 0,
      off = ONE_LEVEL
    for (const s of segmentsIn(Math.floor(x / BUCKET), Math.floor(y / BUCKET))) {
      const walls = wallsOf(s),
        h = walls === undefined ? undefined : onSegment(s, x, y, walls)
      if (h !== undefined && Math.abs(h - near) < off)
        [bore, floor, off] = [s, h, Math.abs(h - near)]
    }
    if (bore === undefined) return undefined
    const { ax, ay, bx, by, za, zb } = bore,
      l = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2),
      { t } = segDist2(x, y, ax, ay, bx, by)
    return {
      floor,
      grade: (zb - za) / l,
      x: ax + (bx - ax) * t,
      y: ay + (by - ay) * t,
      ux: (bx - ax) / l,
      uy: (by - ay) / l,
    }
  }

  /**
   * The ground a wheel standing on ground at `z` (m a.s.l.) at (x0, y0) comes to rolling straight to (x1, y1), m a.s.l.: read every
   * STRIDE along the way, each the level nearest the last (`surface`, by default `groundZ` with the decks and tunnels out to their
   * walkers' verges), as a wheel finds its ground, so it keeps to the deck or the road it rolls on through a sag onto a deck or over
   * a crest into a tunnel, and drops off a deck's side. Past a vehicle's bumper, its level is this along its heading (`onOneLevel`
   * in src/sim/one-level.ts).
   */
  const rolledTo = (
    x0: number,
    y0: number,
    z: number,
    x1: number,
    y1: number,
    surface: (x: number, y: number, near: number) => number = (x, y, near) =>
      groundZ(x, y, near, true),
  ): number => {
    const dx = x1 - x0,
      dy = y1 - y0,
      strides = Math.ceil(Math.sqrt(dx * dx + dy * dy) / STRIDE)
    let level = z
    for (let k = 1; k <= strides; k++)
      level = surface(x0 + (dx * k) / strides, y0 + (dy * k) / strides, level)
    return level
  }

  /**
   * Which way the ground at (x, y) on the level nearest `near` (m a.s.l., as `groundZ`) faces: where that ground is the terrain, its
   * triangle's (split as `terrainZ` splits the cell, the faces the renderer draws); on a road, a deck, a platform or in a tunnel,
   * `FLAT_GROUND`. The snow reads it (`groundAt`, src/sim/sky/local.ts): north faces hold it lower, steep ones none.
   */
  const facingAt: FacingAt = (x, y, near) => {
    if (Math.abs(groundZ(x, y, near) - terrainZ(x, y)) > ON_TERRAIN) return FLAT_GROUND
    const fx = (x - AX) / CELL,
      fy = (y - AY) / CELL
    const fi = Math.floor(fx),
      fj = Math.floor(fy)
    readCorners(fi, fj, corners)
    const sw = corners[0]!,
      se = corners[1]!,
      nw = corners[2]!,
      ne = corners[3]!
    // The slope east and north, m a metre, from the nodes in decimetres.
    const lower = fx - fi >= fy - fj,
      gx = (lower ? se - sw : ne - nw) / (10 * CELL),
      gy = (lower ? ne - se : nw - sw) / (10 * CELL),
      length = Math.sqrt(1 + gx * gx + gy * gy)
    return { north: -gy / length, up: 1 / length }
  }

  /**
   * The highest bridge deck within `pad` m past its edge at (x, y), m a.s.l., or undefined: someone on a bridge's verge (half a
   * metre past its carriageway, as the walkers keep to it) is on the bridge, not on the bank or in the river under it.
   */
  const deckNear = (x: number, y: number, pad: number): number | undefined => {
    let top: number | undefined
    const terrain = terrainZ(x, y)
    // Buckets hold segments by their carriageway's box: look in every bucket the pad reaches.
    for (let bx = Math.floor((x - pad) / BUCKET); bx <= Math.floor((x + pad) / BUCKET); bx++)
      for (let by = Math.floor((y - pad) / BUCKET); by <= Math.floor((y + pad) / BUCKET); by++)
        for (const s of segmentsIn(bx, by)) {
          if (!s.lifted) continue
          const { d2, t } = segDist2(x, y, s.ax, s.ay, s.bx, s.by)
          if (d2 > (s.half + pad) * (s.half + pad)) continue
          const h = roadZ(s.za + (s.zb - s.za) * t, x, y, s.lift, true)
          // A tunnel's floor under the hill is no deck.
          if (h >= terrain && (top === undefined || h > top)) top = h
        }
    return top
  }

  /**
   * Where someone on foot at (x, y) stands, m a.s.l.: keeping to the level nearest `near`, their last (`groundZ` with the decks and
   * tunnels out to their verges); with no previous height to go by, within a road bridge's or tunnel's reach to its verges, its deck
   * or its floor (people walk the road over or through, not the ground under the deck nor the bank over the tunnel), else the
   * highest ground there.
   */
  const footZ = (x: number, y: number, near?: number): number => {
    if (near !== undefined) return groundZ(x, y, near, true)
    for (const s of segmentsIn(Math.floor(x / BUCKET), Math.floor(y / BUCKET))) {
      if (s.foot === 0) continue
      const h = onVerge(s, x, y)
      if (h !== undefined) return h
    }
    return groundZ(x, y)
  }

  /**
   * The surface elevation of road `road` (index into the map's roads) at the point of it nearest (x, y), m a.s.l., where (x, y) lies
   * within `HALO` of it: where a vehicle on that road stands, whatever is above or below. Undefined farther off, where nothing
   * stands on it. `near`: its line's segments to look at, by index in order, for a caller that asks for many points round one
   * stretch and has picked every segment nearest one of them; all of them by default.
   */
  const roadLevel = (
    road: number,
    x: number,
    y: number,
    near?: ReadonlyArray<number>,
  ): number | undefined => {
    const info = roadOf(road, x, y)
    if (info === undefined) return undefined
    const { pts, z } = info,
      count = near?.length ?? z.length - 1
    let best = Number.MAX_VALUE,
      level = z[0]!
    for (let n = 0; n < count; n++) {
      const k = near === undefined ? n : near[n]!
      const { d2, t } = segDist2(
        x,
        y,
        pts[2 * k]!,
        pts[2 * k + 1]!,
        pts[2 * k + 2]!,
        pts[2 * k + 3]!,
      )
      if (d2 < best) [best, level] = [d2, z[k]! + (z[k + 1]! - z[k]!) * t]
    }
    if (best > HALO * HALO) return undefined
    return roadZ(
      level,
      x,
      y,
      ROAD_LIFT[roadClassOf(info)],
      info.bridge === true || info.tunnel === true,
    )
  }

  /**
   * The ground at (x, y) on the level of the terrain there: a road at grade, never a deck above or a
   * tunnel below, nor the floor of a bore the terrain lies in at a shallow end.
   */
  const atGrade = (x: number, y: number): number => surfaceZ(x, y, terrainZ(x, y), false, false)

  /**
   * What shows on top over ground `near` at (x, y): the highest at-grade road ribbon as it is drawn (each at its own profile), or the
   * terrain, within DRAWN_REACH over it, where the blended `groundZ` sits under a junction's or a hairpin's higher ribbon; else `near`
   * (a deck, or a tunnel's floor under the hill). Tyre marks lie on it.
   */
  const drawnZ = (x: number, y: number, near: number): number => {
    let top = near
    const over = (h: number) => h > top && h <= near + DRAWN_REACH
    if (over(terrainZ(x, y))) top = terrainZ(x, y)
    const segments = segmentsIn(Math.floor(x / BUCKET), Math.floor(y / BUCKET))
    for (const s of segments) {
      if (s.lifted || behind(s, x, y) || underCut(s, x, y, segments)) continue
      const h = onSegment(s, x, y)
      if (h !== undefined && over(h)) top = h
    }
    return top
  }

  return {
    terrainZ,
    platformTop,
    roadZ,
    groundZ,
    boreAt,
    rolledTo,
    facingAt,
    deckNear,
    footZ,
    roadLevel,
    atGrade,
    drawnZ,
  }
}

/** The ground's lookups (`groundModel`). */
export type Ground = ReturnType<typeof groundModel>

/** Whole ground data: the terrain's nodes, every road (its index its place in `roads`) and every platform. */
export interface WholeGround {
  readonly anchor: GroundData["anchor"]
  readonly cell: number
  readonly corners: GroundData["corners"]
  readonly roads: ReadonlyArray<Omit<GroundRoad, "index">>
  readonly platforms: ReadonlyArray<GroundPlatform>
}

/** The ground over whole data, every road in one set of buckets: the whole-map check's and the tests' scenes. */
export const wholeGround = ({ anchor, cell, corners, roads, platforms }: WholeGround): Ground => {
  const all = roads.map((road, index): GroundRoad => ({ ...road, index }))
  const buckets = groundBuckets(all)
  return groundModel({
    anchor,
    cell,
    corners,
    roadsAt: () => buckets,
    road: (index) => all[index],
    platforms,
  })
}
