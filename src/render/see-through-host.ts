/**
 * What the view opens to keep the player in sight: the see-through cut while the world hides them
 * (`render/see-through`), and the earth section while they are in a tunnel (`render/underground`).
 * The render schedule hands it the player as drawn every frame.
 *
 * @module render/see-through-host
 */
import { Vector3 } from "three"

import type { Season } from "../sim/sky/leaves.ts"
import { ownerOf } from "./buildings/piece.ts"
import { viewAxes } from "./pipeline.ts"
import { CUT_UNIFORMS, HOUSES } from "./see-through.ts"
import type { Shown } from "./shown.ts"
import { FAR_STEP, housesOn, sight } from "./sightline.ts"
import type { TreeSite } from "./tree-species.ts"
import { Underground } from "./underground/index.ts"

/** How far round the player the ground goes, a share of the view's height on screen: 10 m on foot, 13.5 m in a car, 16 m above 16 m/s. */
const RADIUS_SHARE = 0.3
/** What hides the player goes over this many seconds, and comes back as fast. */
const EASE = 0.2
/** It stays gone this many seconds after it last hid them, so it does not flicker at a wall's edge. */
const HOLD = 0.4
/** The lower of the two heights the sight lines are drawn from, m over the feet; the upper is a little under the top. */
const LOW = 0.4
const UNDER_TOP = 0.1
/** The houses are looked for from the player's middle and from this share of their reach either side of it: half hidden is hidden. */
const ASIDE = 0.5
/**
 * The terrain is cut from this many metres short of where a sight line first meets it (the march's
 * step: it met it somewhere in the last one), and never nearer the player's middle than `least` m,
 * so the ground at their feet stays.
 */
const GROUND = { short: FAR_STEP, least: 1 } as const
/** `uCutGround` while no terrain hides the player: farther than any ground in view, so none is cut. */
const NO_GROUND = 1e6
/** How many trees' sites the cut keeps between frames: the hundreds round two lines, while the player walks a few hundred metres. */
const SITES = 4096
/** The player's heading is known while they move at least this fast, m/s; it is kept while they stand. */
const MOVING = 1
/** A move farther than this in one frame is a jump (a teleport, the respawn), m: the heading is forgotten. */
const JUMP = 25
/** How fast the player's speed is followed, 1/s: a frame's own is noise. */
const SPEED_RATE = 4

const NONE_DOWN: ReadonlySet<number> = new Set()

/** What the cut needs of the view: its yaw (for the camera's axes), its zoom and its texels tall (for the radius in metres). */
export interface CutView {
  readonly yaw: number
  readonly texelsPerMetre: number
  readonly view: { readonly y: number }
}

/** `value` a step of `dt` s nearer `to`, 0 or 1, in `EASE` s from end to end; at once when `reduced`. */
const eased = (value: number, to: 0 | 1, dt: number, reduced: boolean): number =>
  reduced ? to : value + Math.sign(to - value) * Math.min(Math.abs(to - value), dt / EASE)

const point = new Vector3()

/** The cut's host state: `follow` the player each frame, or `shut` when there is none. */
export class SeeThrough {
  /** How far the ground and the trees are gone, 0 … 1. */
  open = 0
  /** The earth section, its mesh for the scene. */
  readonly underground = new Underground()
  /** The houses that hide the player, by owner: how far each is gone, and when it last hid them. */
  private readonly houses = new Map<number, { amount: number; seen: number }>()
  private hiddenAt = Number.NEGATIVE_INFINITY
  private last: number | undefined = undefined
  private yaw = Number.NaN
  private back = new Vector3()
  private right = new Vector3()
  /** How far nearer the camera than the player's middle the terrain is cut, m (`uCutGround`): kept while the cut shuts. */
  private ground = NO_GROUND
  /** Where the player was last frame, map x and y, how fast they go, m/s, and which way (a unit), undefined until they move. */
  private x = Number.NaN
  private y = Number.NaN
  private speed = 0
  private heading: readonly [number, number] | undefined = undefined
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
   * Follows the player as drawn, at sim time `now` (s). While the world hides a point low on their
   * body or near its top, the houses on the way go, each whole, and so do the trees and the ground
   * that cover them, and all come back HOLD s after. While the terrain hides them, it is cut from
   * GROUND.short m short of where it first meets either line, measured along the view from the
   * middle of their body. In a tunnel the earth section is open and nothing else hides them.
   */
  follow(player: Shown, now: number): void {
    const { x, feet, z, height, reach } = player
    if (this.view.yaw !== this.yaw) {
      this.yaw = this.view.yaw
      const { back, right } = viewAxes(this.yaw)
      this.back.copy(back)
      this.right.copy(right)
    }
    // Sim time went back (a state restored, as the devtools' replay does): the old timings lie ahead of `now`.
    if (this.last !== undefined && now < this.last) {
      this.hiddenAt = Number.NEGATIVE_INFINITY
      this.houses.clear()
      this.last = undefined
    }
    const dt = this.last === undefined ? 0 : Math.max(0, now - this.last),
      reduced = this.reduced()
    this.last = now
    this.steer(x, -z, dt)
    const walker = {
        x,
        y: -z,
        feet,
        height,
        reach,
        heading: this.heading,
        speed: this.speed,
        rail: player.rail === true,
      },
      inside = this.underground.follow(walker, this.back, now, dt, reduced)
    if (!inside && this.hidden(player)) {
      this.hiddenAt = now
      this.markHouses(player, now)
    }
    this.open = eased(this.open, now - this.hiddenAt < HOLD ? 1 : 0, dt, reduced)
    for (const [owner, house] of this.houses) {
      const to = now - house.seen < HOLD ? 1 : 0
      house.amount = eased(house.amount, to, dt, reduced)
      if (to === 0 && house.amount === 0) this.houses.delete(owner)
    }
    const u = CUT_UNIFORMS
    u.uCutOn.value = this.open > 0
    u.uCutCentre.value.set(x, feet + height / 2, z)
    u.uCutFeet.value = feet
    u.uCutOpen.value = this.open
    u.uCutRadius.value = (RADIUS_SHARE * this.view.view.y) / this.view.texelsPerMetre
    u.uCutReach.value = reach
    u.uCutGround.value = this.ground
    const gone = [...this.houses].sort((a, b) => b[1].seen - a[1].seen)
    for (let i = 0; i < HOUSES; i++)
      u.uCutHouses.value[i]!.set(gone[i]?.[0] ?? 0, gone[i]?.[1].amount ?? 0)
  }

  /** Notes the houses on the sight lines from the player's middle and either side of it. */
  private markHouses({ x, feet, z, height, reach }: Shown, now: number): void {
    for (const side of [-ASIDE * reach, 0, ASIDE * reach])
      for (const over of [LOW, Math.max(LOW, height - UNDER_TOP)]) {
        point.set(x + this.right.x * side, feet + over, z + this.right.z * side)
        housesOn(point, this.back, (b) => {
          const house = this.houses.get(ownerOf(b))
          if (house === undefined) this.houses.set(ownerOf(b), { amount: 0, seen: now })
          else house.seen = now
        })
      }
  }

  /**
   * Whether the world hides the player from either sight line from their middle; where the terrain
   * does, notes how far along the view from their middle the ground is cut.
   */
  private hidden({ x, feet, z, height }: Shown): boolean {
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

  /** Notes the player at map (x, y), `dt` s after the last frame: their speed, and their heading while they move, forgotten after a jump. */
  private steer(x: number, y: number, dt: number): void {
    const dx = x - this.x,
      dy = y - this.y,
      d = Math.hypot(dx, dy)
    // The first frame (NaN) or a jump.
    if (!(d <= JUMP)) {
      this.heading = undefined
      this.speed = 0
    } else if (dt > 0) {
      if (d >= MOVING * dt) this.heading = [dx / d, dy / d]
      this.speed += (d / dt - this.speed) * Math.min(1, SPEED_RATE * dt)
    }
    this.x = x
    this.y = y
  }

  /** Shuts the cut and the section at once: there is no player to show. */
  shut(): void {
    this.open = 0
    this.hiddenAt = Number.NEGATIVE_INFINITY
    this.last = undefined
    this.ground = NO_GROUND
    this.x = Number.NaN
    this.y = Number.NaN
    this.heading = undefined
    this.speed = 0
    this.houses.clear()
    this.underground.shut()
    CUT_UNIFORMS.uCutOn.value = false
    CUT_UNIFORMS.uCutOpen.value = 0
    for (const house of CUT_UNIFORMS.uCutHouses.value) house.set(0, 0)
  }
}
