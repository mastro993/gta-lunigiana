/**
 * Whether the world hides the player from the camera, and the see-through cut that opens while it
 * does (`render/see-through`). The line from a point toward the camera is marched through the
 * terrain, the buildings (walls up to their ridge), the city walls and the tree crowns, each its lobes as its kind shapes them, as
 * Baldur's Gate 3 traces from its characters toward the camera; where it first meets the terrain
 * is where the cut starts taking the ground.
 *
 * @module render/sightline
 */
import { Vector3 } from "three"

import { pointInRing } from "../sim/collide.ts"
import { type Building, MAP, treesIn } from "../sim/map/index.ts"
import { buildingsIn } from "../sim/map/vectors.ts"
import type { Season } from "../sim/sky/leaves.ts"
import { type BoreAhead, boreAhead } from "./bore-ahead.ts"
import { topOf } from "./buildings/recipes.ts"
import { crossesWall } from "./city-walls.ts"
import { yOf, zOf } from "./ground.ts"
import { viewAxes } from "./pipeline.ts"
import { ABOVE_FEET, CUT_UNIFORMS, NO_FLOOR } from "./see-through.ts"
import { terrainAgainst } from "./terrain-ceiling.ts"
import type { TreeSite } from "./tree-species.ts"
import { CROWN_REACH, crownReach, inCrown } from "./trees.ts"

/** The cut's radius, a share of the view's height on screen: 6.75 m on foot, 9 m in a car, 10.8 m above 16 m/s. */
const RADIUS_SHARE = 0.2
/** The cut opens over this many seconds, and shuts as fast. */
const EASE = 0.2
/** It stays open this many seconds after the player was last hidden, so it does not flicker at a wall's edge. */
const HOLD = 0.4
/** The lower of the two points the sight line is drawn from, m over the feet; the upper is a little under the top. */
const LOW = 0.4
const UNDER_TOP = 0.1
/** Buildings and trees are looked for every `step` m along the line, up to `reach` m (where it is 50 m up: over every roof and crown). */
const NEAR = { step: 0.75, reach: 100 } as const
/** The terrain is sampled every `step` m from `from` m on, up to `reach` m: the camera stands 500 m from the focus (past the tiles in memory, on the coarse grid: `farTerrainY`). */
const FAR = { from: 1, step: 2, reach: 500 } as const
/**
 * The terrain is cut from this many metres short of where a sight line first meets it (the march's
 * step: it met it somewhere in the last one), and never nearer the player's middle than `least` m,
 * so the ground at their feet stays.
 */
const GROUND = { short: FAR.step, least: 1 } as const
/** `uCutGround` while no terrain hides the player: farther than any ground in view, so none is cut. */
const NO_GROUND = 1e6
/** How many trees' sites the cut keeps between frames: the hundreds round two lines, while the player walks a few hundred metres. */
const SITES = 4096
/** The player's heading is known while they move at least this fast, m/s; it is kept while they stand. */
const MOVING = 1
/** A move farther than this in one frame is a jump (a teleport, the respawn), m: the heading is forgotten. */
const JUMP = 25
/**
 * How fast the open cut's centre slides to where it stands, m/s: it never jumps. Back onto a player the
 * world hides it slides faster, there within EASE s.
 */
const SLIDE = 25

/** Each building's top, render y (`topOf`), by its index in the whole map's buildings, worked out the first time a line passes over it. */
const tops = new Float32Array(MAP.vectors.counts.buildings).fill(Number.NaN)
const topAt = (i: number, b: Building): number => {
  if (Number.isNaN(tops[i]!)) tops[i] = topOf(b)
  return tops[i]!
}

/** Whether (x, y) at render height `h` is inside building `b` (index `i`)'s walls and under its top. */
const inBuilding = (i: number, b: Building, x: number, y: number, h: number): boolean =>
  h < topAt(i, b) &&
  h > yOf(b.z0) - 0.5 &&
  pointInRing(x, y, b.outer) &&
  !(b.holes ?? []).some((hole) => pointInRing(x, y, hole))

/** A sight line in the map's frame: at `t` m along, (x + dx t, y + dy t) at render height h + dh t. */
interface Line {
  readonly x: number
  readonly y: number
  readonly h: number
  readonly dx: number
  readonly dy: number
  readonly dh: number
  /** How far over the ground a metre of it goes, m. */
  readonly flat: number
}

/** How far (x, y) lies from the line on the plan, taken as endless, m. */
const offLine = (line: Line, x: number, y: number): number =>
  Math.abs((x - line.x) * line.dy - (y - line.y) * line.dx) / line.flat

/**
 * Whether `hides` holds at any of the line's `NEAR` steps within `reach` m of (x, y) on the plan. It
 * is asked at a step's width past them too, so rounding drops none.
 */
const hiddenNear = (
  line: Line,
  x: number,
  y: number,
  reach: number,
  hides: (x: number, y: number, h: number) => boolean,
): boolean => {
  const r = reach + NEAR.step,
    off = offLine(line, x, y)
  if (off >= r) return false
  const { dx, dy, flat } = line,
    middle = ((x - line.x) * dx + (y - line.y) * dy) / flat,
    half = Math.sqrt(r * r - off * off),
    end = Math.min(NEAR.reach, (middle + half) / flat)
  for (
    let t = NEAR.step * Math.max(1, Math.ceil((middle - half) / flat / NEAR.step));
    t <= end;
    t += NEAR.step
  )
    if (hides(line.x + dx * t, line.y + dy * t, line.h + line.dh * t)) return true
  return false
}

/** Scratch: the trees near a line, (x, y, size, id) each, tested after the query (a tree's site reads the trees round it). */
const near: Array<number> = []

/**
 * Whether the line crosses a city wall, or any of its `NEAR` steps is inside a building or a tree
 * crown (bare ones let it through in `season`, and the trees `down` are gone). The buildings and trees round the line are looked up once, each tested at the
 * steps it can reach; `sites` keeps the trees' sites the line has read, by seed.
 */
const blocked = (
  line: Line,
  season: Season | undefined,
  sites: Map<number, TreeSite>,
  down: ReadonlySet<number>,
): boolean => {
  const x1 = line.x + line.dx * NEAR.reach,
    y1 = line.y + line.dy * NEAR.reach,
    minX = Math.min(line.x, x1),
    minY = Math.min(line.y, y1),
    maxX = Math.max(line.x, x1),
    maxY = Math.max(line.y, y1)
  if (crossesWall(line, NEAR.reach)) return true
  let found = false
  buildingsIn(minX, minY, maxX, maxY, (i, b, [bx0, by0, bx1, by1]) => {
    found ||= hiddenNear(
      line,
      (bx0 + bx1) / 2,
      (by0 + by1) / 2,
      Math.sqrt((bx1 - bx0) ** 2 + (by1 - by0) ** 2) / 2,
      (x, y, h) => inBuilding(i, b, x, y, h),
    )
  })
  if (found) return true
  near.length = 0
  treesIn(
    minX - CROWN_REACH,
    minY - CROWN_REACH,
    maxX + CROWN_REACH,
    maxY + CROWN_REACH,
    (x, y, size, id) => {
      if (offLine(line, x, y) <= crownReach(size) && !down.has(id)) near.push(x, y, size, id)
    },
  )
  for (let k = 0; k < near.length && !found; k += 4) {
    const x = near[k]!,
      y = near[k + 1]!,
      size = near[k + 2]!
    found = hiddenNear(
      line,
      x,
      y,
      crownReach(size),
      inCrown(x, y, size, 3 * near[k + 3]!, season, sites),
    )
  }
  return found
}

const NONE_DOWN: ReadonlySet<number> = new Set()

/** What a sight line meets: whether anything hides its start, and how far along it the terrain first does (m, `Infinity`: none). */
export interface Sight {
  readonly hidden: boolean
  readonly ground: number
}

/**
 * What stands on the line from `from` (three space) along `back` (the camera's back axis: toward
 * the camera, 30° up) within 500 m: a building, a city wall, a tree crown (as the trees wear `season`: all in
 * leaf by default) or the terrain. The trees' sites it reads are kept in `sites` by seed, for the
 * next line near it. The trees `down` (felled, by id) hide nothing.
 */
export const sight = (
  from: Vector3,
  back: Vector3,
  season?: Season,
  sites: Map<number, TreeSite> = new Map(),
  down: ReadonlySet<number> = NONE_DOWN,
): Sight => {
  // Map frame: x east, y north (three z is −north), h render y.
  const dx = back.x,
    dy = -back.z,
    dh = back.y,
    x0 = from.x,
    y0 = -from.z,
    h0 = from.y
  let ground = Number.POSITIVE_INFINITY
  for (let t = FAR.from; t <= FAR.reach && ground === Number.POSITIVE_INFINITY; t += FAR.step) {
    const h = h0 + dh * t
    if (terrainAgainst(x0 + dx * t, y0 + dy * t, h) > h) ground = t
  }
  if (ground < Number.POSITIVE_INFINITY) return { hidden: true, ground }
  const line = { x: x0, y: y0, h: h0, dx, dy, dh, flat: Math.hypot(dx, dy) }
  return { hidden: blocked(line, season, sites, down), ground }
}

/** What the cut needs of the view: its yaw (for the camera's back axis), its zoom and its texels tall (for the radius in metres). */
export interface CutView {
  readonly yaw: number
  readonly texelsPerMetre: number
  readonly view: { readonly y: number }
}

const point = new Vector3()

/**
 * The cut's host state: how far it is open, and when the player was last hidden. The render
 * schedule hands it the player as drawn every frame (`follow`), or `shut` when there is none.
 */
export class SeeThrough {
  /** How far the cut is open, 0 shut … 1 open. */
  open = 0
  private hiddenAt = Number.NEGATIVE_INFINITY
  /** When the world last hid the player from the camera (`hidden`), apart from a tunnel the cut opens over. */
  private coveredAt = Number.NEGATIVE_INFINITY
  private last: number | undefined = undefined
  private yaw = Number.NaN
  private back = new Vector3()
  /** How far nearer the camera than the player's middle the terrain is cut, m (`uCutGround`): kept while the cut shuts. */
  private ground = NO_GROUND
  /** Where the player was last frame, map x and y, and which way they head (a unit), undefined until they move. */
  private x = Number.NaN
  private y = Number.NaN
  private heading: readonly [number, number] | undefined = undefined
  /** Where the cut's centre stands from the player, map x and y, m: eased toward a tunnel's (`boreAhead`) along the heading, (0, 0) out of one. */
  private offset: [number, number] = [0, 0]
  private readonly view: CutView
  private readonly reduced: () => boolean
  private readonly season: () => Season | undefined
  private readonly down: () => ReadonlySet<number>
  /** The sites of the trees the lines have met, by seed (`sight`), dropped past `SITES`. */
  private readonly sites = new Map<number, TreeSite>()

  /** The cut for `view`; `season` reads the day the trees wear (the sky host's), all in leaf when not given, and `down` the trees felled, by id (the world's). */
  constructor(
    view: CutView,
    reduced: () => boolean,
    season: () => Season | undefined = () => undefined,
    down: () => ReadonlySet<number> = () => NONE_DOWN,
  ) {
    this.view = view
    this.reduced = reduced
    this.season = season
    this.down = down
  }

  /**
   * Follows the player drawn at (x, `feet`, z), three space, `height` m tall, at sim time `now`
   * (s): opens the cut while the world hides a point low on their body or near its top, and shuts
   * it HOLD s after neither is. Under `prefers-reduced-motion` it opens and shuts at once. While
   * the terrain hides them, the ground is cut from GROUND.short m short of where it first meets
   * either line, measured along the view from the middle of their body. In a road tunnel, or
   * heading into one whose mouth lies a little way ahead (`boreAhead`), it opens however they are
   * seen and cuts everything over the bore's floor between its mouths: the hill, the throats'
   * lining and the walls go, the road and whoever is on it stay. There it stands AHEAD radii past
   * them or past the mouth along their heading and cuts the ground by depth not at all, unless
   * they are still out of the bore and the world hides them (or did HOLD s ago): then it stands
   * round them and cuts the ground as anywhere. Shut, it opens where it stands; open, its centre
   * slides there (SLIDE).
   */
  follow(x: number, feet: number, z: number, height: number, now: number): void {
    if (this.view.yaw !== this.yaw) {
      this.yaw = this.view.yaw
      this.back.copy(viewAxes(this.yaw).back)
    }
    // Sim time went back (a state restored, as the devtools' replay does): the old timings lie ahead of `now`.
    if (this.last !== undefined && now < this.last) {
      this.hiddenAt = this.coveredAt = Number.NEGATIVE_INFINITY
      this.last = undefined
    }
    const dt = this.last === undefined ? 0 : Math.max(0, now - this.last)
    this.steer(x, -z, dt)
    const radius = (RADIUS_SHARE * this.view.view.y) / this.view.texelsPerMetre,
      [hx, hy] = this.heading ?? [0, 0],
      bore = boreAhead(x, -z, zOf(feet), hx, hy, radius),
      out = bore === undefined || bore.from > 0
    if (out && this.hidden(x, feet, z, height)) {
      this.hiddenAt = this.coveredAt = now
      if (bore === undefined) {
        CUT_UNIFORMS.uCutFloor.value.copy(NO_FLOOR.floor)
        CUT_UNIFORMS.uCutAlong.value.copy(NO_FLOOR.along)
      }
    }
    // Out of a bore, the world hiding the player comes first: the cut stands round them, as
    // anywhere, and shows a bore ahead only where it reaches.
    const covered = out && now - this.coveredAt < HOLD
    if (bore !== undefined) {
      this.hiddenAt = now
      if (!covered) this.ground = NO_GROUND
      cutOver(bore, x, -z)
    }
    const target = now - this.hiddenAt < HOLD ? 1 : 0,
      shut = this.open === 0
    this.last = now
    this.open = this.reduced()
      ? target
      : this.open +
        Math.sign(target - this.open) * Math.min(Math.abs(target - this.open), dt / EASE)
    const tunnel = bore !== undefined && !covered ? bore : undefined,
      ahead = tunnel?.ahead ?? 0,
      [ox, oy] = this.offset,
      dx = hx * ahead - ox,
      dy = hy * ahead - oy,
      gap = Math.hypot(dx, dy),
      speed = tunnel === undefined ? Math.max(SLIDE, gap / EASE) : SLIDE,
      slid = shut || this.reduced() || gap <= speed * dt ? 1 : (speed * dt) / gap
    this.offset = [ox + dx * slid, oy + dy * slid]
    const [cx, cy] = this.offset,
      middle =
        tunnel === undefined
          ? feet + height / 2
          : yOf(tunnel.floor + tunnel.grade * (tunnel.ux * cx + tunnel.uy * cy)) + height / 2
    CUT_UNIFORMS.uCutCentre.value.set(x + cx, middle, z - cy)
    CUT_UNIFORMS.uCutFeet.value = feet
    CUT_UNIFORMS.uCutGround.value = this.ground
    CUT_UNIFORMS.uCutRadius.value = this.open * radius
  }

  /**
   * Whether the world hides the player drawn at (x, `feet`, z), `height` m tall, from either sight
   * line; where the terrain does, notes how far along the view from their middle the ground is cut.
   */
  private hidden(x: number, feet: number, z: number, height: number): boolean {
    const season = this.season()
    if (this.sites.size > SITES) this.sites.clear()
    let hidden = false,
      ground = Number.POSITIVE_INFINITY
    for (const over of [LOW, Math.max(LOW, height - UNDER_TOP)]) {
      const seen = sight(point.set(x, feet + over, z), this.back, season, this.sites, this.down())
      hidden ||= seen.hidden
      // The line starts `over − height / 2` m above the middle: along the view, that much times the back axis's rise nearer.
      ground = Math.min(ground, seen.ground + (over - height / 2) * this.back.y)
    }
    if (hidden)
      this.ground =
        ground < Number.POSITIVE_INFINITY
          ? Math.max(GROUND.least, ground - GROUND.short)
          : NO_GROUND
    return hidden
  }

  /** Notes the player at map (x, y), `dt` s after the last frame: their heading while they move, forgotten after a jump. */
  private steer(x: number, y: number, dt: number): void {
    const dx = x - this.x,
      dy = y - this.y,
      d = Math.hypot(dx, dy)
    // The first frame (NaN) or a jump.
    if (!(d <= JUMP)) this.heading = undefined
    else if (dt > 0 && d >= MOVING * dt) this.heading = [dx / d, dy / d]
    this.x = x
    this.y = y
  }

  /** Shuts the cut at once: there is no player to show. */
  shut(): void {
    this.open = 0
    this.hiddenAt = this.coveredAt = Number.NEGATIVE_INFINITY
    this.last = undefined
    this.ground = NO_GROUND
    this.x = Number.NaN
    this.y = Number.NaN
    this.heading = undefined
    this.offset = [0, 0]
    CUT_UNIFORMS.uCutRadius.value = 0
    CUT_UNIFORMS.uCutFloor.value.copy(NO_FLOOR.floor)
    CUT_UNIFORMS.uCutAlong.value.copy(NO_FLOOR.along)
  }
}

/** Stands for an end of a tunnel's stretch past the cut's reach in the shader's cells, m along. */
const FAR_ALONG = 1e9

/**
 * Sets the cut's floor (`uCutFloor`, `uCutAlong`) over `bore` for the player at map (x, y):
 * everything ABOVE_FEET over its floor's plane, between its mouths along its line.
 */
const cutOver = ({ ux, uy, from, to, floor, grade }: BoreAhead, x: number, y: number) => {
  // The bore's way in three space (x east, z south), and how far along it the player stands.
  const ax = ux,
    az = -uy,
    here = ux * x + uy * y,
    top = yOf(floor) + ABOVE_FEET
  // Over the floor: y > top + grade · (along − here).
  CUT_UNIFORMS.uCutFloor.value.set(-grade * ax, 1, -grade * az, grade * here - top)
  CUT_UNIFORMS.uCutAlong.value.set(
    ax,
    az,
    Math.max(-FAR_ALONG, here + from),
    Math.min(FAR_ALONG, here + to),
  )
}
