/**
 * How the birds fly (`birds.ts` says which, where and when): bands of one kind, each following a
 * leader that circles a spot near the player at the kind's pace, over the roofs and the ground
 * ahead of it. The leader moves in fixed ticks of sim time and leaves its last seconds in a trail;
 * every bird of the band flies that trail a little later and to one side, so none ever jumps, and
 * all hang still while the game is paused. A band comes from out of view and, once it is no longer
 * wanted, climbs away out of view before it is let go.
 *
 * A kind's birds are one draw call: a pool of a small low-poly bird in the smoke's program.
 *
 * @module render/ambient-life/flight
 */
import {
  type BufferGeometry,
  CustomBlending,
  Euler,
  type InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  OneFactor,
  Quaternion,
  Vector3,
  ZeroFactor,
} from "three"

import { terrainZ } from "../../sim/map/ground.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { VIEW_REACH } from "../../sim/view.ts"
import { yOf } from "../ground.ts"
import { DRAW_ORDER } from "../order.ts"
import { COVER_ALPHA } from "../pipeline.ts"
import { Pool } from "../pool.ts"
import { weatherMaterial } from "../sky/surface.ts"
import { between } from "../smoke.ts"

/** A [min, max] range. */
type Range = readonly [number, number]
/** A map point, m. */
interface Spot {
  readonly x: number
  readonly y: number
}

/** How one kind of bird flies. */
export interface Flight {
  /** The most birds in a band, and bands in the air at once, the ones flying off included. */
  readonly birds: number
  readonly bands: number
  /** Its speed, m/s, and the fastest it turns, rad/s. */
  readonly speed: Range
  readonly turn: number
  /** How far from the player a band sets out, m: once it has flown its trail (`TRAIL`), where it is first drawn, still out of view. */
  readonly from: Range
  /** How far from its spot a band circles, m, and how far from the player that spot lies. */
  readonly circle: Range
  readonly stray: number
  /** How high over the roofs and the ground the leader flies, m: it dips to the lowest once in `dips` s. */
  readonly over: Range
  readonly dips: number
  /**
   * How far behind the leader a bird flies, s, at most; how far its lane lies from the next across the band, m, wider than a
   * bird, so a band flicks over no texel again and again; and how far up or down it flies, m.
   */
  readonly behind: number
  readonly lane: number
  readonly up: number
  /** Its wings: how far up they stand gliding, how far a beat swings them, beats a second and the share of the time they beat. */
  readonly wings: {
    readonly set: number
    readonly swing: number
    readonly beats: number
    readonly share: number
  }
}

/** How far from the player, m, and how much farther for each metre a bird flies over or under them, it still shows: `VIEW_REACH` and some, and 1.73 in the 30° view. */
const SHOWS = { flat: VIEW_REACH + 15, rise: 1.73 } as const
/** The sides a band may come from: of this many drawn, the one nearest the player's height, since one high over or far under them shows from farther off. */
const SIDES = 8
/** Farther than this from the player a band is left behind at once (a jump across the map), m: inside the tiles in memory (`STEP_REACH`). */
const LEFT = 320
/** The leader's tick, s, and the ticks its trail holds. */
const TICK = 1 / 30
const TRAIL = 64
/** The most sim time a frame flies, s: a stalled tab's birds go on from where they were. */
const LONGEST = 0.25
/**
 * How the leader sees what stands ahead along its turn: every `every` ticks, within `wide` m, each building's roof `ridge` m
 * over its eaves at most. It flies over the highest it meets within `near` s, and climbs in time for what comes by `far` s.
 */
const SEES = { every: 6, wide: 14, near: [0, 0.6, 1.2], far: [1.8, 2.4, 3], ridge: 3.5 } as const
/** The fastest the leader climbs and sinks, m/s, and how soon it takes a new climb, s; `steep` is how fast it climbs when a hillside ahead asks it. */
const CLIMB = { up: 10, down: 5, steep: 20, takes: 0.35 } as const
/** How far a bird leans into a turn and noses up or down its climb, of what they ask, and how soon it leans, s: at the whole of it a swift shows the view its edge, a texel or two. */
const LEAN = { share: 0.35, takes: 0.3 } as const
const GRAVITY = 9.81

/** Floats a tick of the trail: x, y (map), height (m a.s.l.), heading and bank (rad), climb (rad). */
const STRIDE = 6

/** A bird's own place in its band, drawn once. */
interface Place {
  readonly behind: number
  readonly across: number
  readonly up: number
  /** Its wander's and its wings' phase, 0 to 1. */
  readonly phase: number
}

/** A band in the air. */
interface Band {
  readonly trail: Float32Array
  /** Ticks flown: the last one's slot is `(ticks - 1) % TRAIL`. */
  ticks: number
  x: number
  y: number
  z: number
  heading: number
  bank: number
  rise: number
  floor: number
  /** The climb what comes ahead asks for, m/s. */
  asks: number
  readonly speed: number
  readonly side: 1 | -1
  readonly radius: number
  readonly off: Spot
  readonly phase: number
  readonly birds: ReadonlyArray<Place>
  leaving: boolean
}

/**
 * The birds' material: the smoke's program (`render/smoke`), its alpha written as the ground
 * cover's mark (`COVER_ALPHA`) over an opaque colour, writing no depth: the post pass draws no
 * outline of what lies under a bird on it, nor a rain splash.
 */
const material = weatherMaterial(
  new MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    transparent: true,
    opacity: COVER_ALPHA,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: ZeroFactor,
  }),
  "actor",
)

const matrix = new Matrix4(),
  at = new Vector3(),
  turn = new Quaternion(),
  euler = new Euler(0, 0, 0, "YZX"),
  scale = new Vector3()

/** `a` wrapped to [−π, π). */
const wrap = (a: number): number => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI))
const clamp = (v: number, most: number): number => Math.max(-most, Math.min(most, v))

/** The top of what stands within `SEES.wide` m of (x, y), m a.s.l.: its roofs, its ground, or the sea's surface. */
const topAt = (x: number, y: number): number => {
  const r = SEES.wide
  let top = Math.max(
    0,
    terrainZ(x, y),
    terrainZ(x - r, y),
    terrainZ(x + r, y),
    terrainZ(x, y - r),
    terrainZ(x, y + r),
  )
  buildingsIn(x - r, y - r, x + r, y + r, (_, b, [x0, y0, x1, y1]) => {
    if (x0 <= x + r && x1 >= x - r && y0 <= y + r && y1 >= y - r)
      top = Math.max(top, b.z0 + b.h + SEES.ridge)
  })
  return top
}

/** How far up the wings of the bird of `phase` stand at sim time `now` (s), 0 level: beating a share of the time, in bursts, else set. */
const wingsOf = (
  { set, swing, beats, share }: Flight["wings"],
  phase: number,
  now: number,
): number => {
  const burst = (now / 5 + phase) % 1
  return burst < share
    ? set +
        swing * Math.sin((Math.PI * burst) / share) * Math.sin(2 * Math.PI * (beats * now + phase))
    : set
}

/** Every band of one kind in the air. Host state for the page's life. */
export class Flock {
  readonly flight: Flight
  private readonly random: () => number
  private readonly pool: Pool
  private bands: Array<Band> = []
  private last: number | undefined

  constructor(flight: Flight, shape: BufferGeometry, random: () => number) {
    this.flight = flight
    this.random = random
    this.pool = new Pool(shape, material, flight.birds * flight.bands, 0, DRAW_ORDER.birds)
    // Each bird wears its shape's own colours.
    this.pool.mesh.instanceColor!.array.fill(1)
  }

  /** The birds' mesh, for the scene. */
  get mesh(): InstancedMesh {
    return this.pool.mesh
  }

  /** How many birds are in the air. */
  get count(): number {
    return this.pool.mesh.count
  }

  /** Lets every bird go, as the switch turns off: none is left to show when it turns on again. */
  clear(): void {
    this.bands = []
    this.pool.clear()
    this.last = undefined
  }

  /**
   * Flies to sim time `now` (s) round the player, `bands` bands wanted over `spot`, a new one of
   * `size` birds (none wanted: those in the air fly off); `still`: the wings are held set.
   */
  fly(
    player: Spot,
    spot: Spot,
    { bands, size }: { readonly bands: number; readonly size: Range },
    now: number,
    still: boolean,
  ): void {
    const from = this.last === undefined ? now : Math.max(this.last, now - LONGEST)
    this.last = now
    const away = (b: Band): number => Math.hypot(b.x - player.x, b.y - player.y)
    const ground = this.bands.length === 0 ? 0 : terrainZ(player.x, player.y),
      shows = (b: Band): number => SHOWS.flat + SHOWS.rise * Math.abs(b.z - ground)
    this.bands = this.bands.filter(
      (b) => away(b) < (b.leaving ? Math.min(LEFT, shows(b) + TRAIL * TICK * b.speed) : LEFT),
    )
    let staying = 0
    for (const b of this.bands) if (!b.leaving) b.leaving = ++staying > bands
    for (
      staying = Math.min(staying, bands);
      staying < bands && this.bands.length < this.flight.bands;
      staying++
    )
      this.bands.push(this.band(player, spot, size))
    if (this.bands.length === 0 && this.pool.idle) return
    // The trail's ticks fall on the same sim times at any frame rate; the birds are drawn between two of them.
    const ticks = Math.floor(now / TICK) - Math.floor(from / TICK),
      into = now / TICK - Math.floor(now / TICK)
    this.pool.clear()
    for (const b of this.bands) {
      for (let n = 0; n < ticks; n++) this.step(b, player, spot)
      for (const bird of b.birds) this.draw(b, bird, into, now, still)
    }
    this.pool.upload()
  }

  /** A band of `size` birds come from out of view round the player, heading for `spot`, its trail already flown. */
  private band(player: Spot, spot: Spot, size: Range): Band {
    const r = this.random,
      f = this.flight,
      far = between(r, f.from),
      ground = terrainZ(player.x, player.y),
      { x, y, floor } = Array.from({ length: SIDES }, () => {
        const round = r() * 2 * Math.PI,
          sx = player.x + Math.cos(round) * far,
          sy = player.y + Math.sin(round) * far
        return { x: sx, y: sy, floor: topAt(sx, sy) }
      }).reduce((best, side) =>
        Math.abs(side.floor - ground) < Math.abs(best.floor - ground) ? side : best,
      ),
      stray = r() * 2 * Math.PI,
      n = Math.min(f.birds, Math.round(between(r, size)))
    const band: Band = {
      trail: new Float32Array(TRAIL * STRIDE),
      ticks: 0,
      x,
      y,
      z: floor + between(r, f.over),
      heading: Math.atan2(spot.y - y, spot.x - x),
      bank: 0,
      rise: 0,
      floor,
      asks: 0,
      speed: between(r, f.speed),
      side: r() < 0.5 ? 1 : -1,
      radius: between(r, f.circle),
      off: { x: Math.cos(stray) * f.stray * r(), y: Math.sin(stray) * f.stray * r() },
      phase: r(),
      birds: Array.from({ length: n }, (_, k) => ({
        behind: f.behind * r(),
        across: f.lane * (k - (n - 1) / 2),
        up: f.up * (2 * r() - 1),
        phase: r(),
      })),
      leaving: false,
    }
    for (let k = 0; k < TRAIL; k++) this.step(band, player, spot)
    return band
  }

  /** One tick of a band's leader: round `spot`, or straight away from the player and up as it leaves. */
  private step(b: Band, player: Spot, spot: Spot): void {
    const f = this.flight,
      t = b.ticks * TICK,
      cx = spot.x + b.off.x,
      cy = spot.y + b.off.y,
      far = Math.hypot(b.x - cx, b.y - cy),
      // The circle breathes, so no two rounds are the same.
      radius = b.radius * (1 + 0.35 * Math.sin(0.23 * t + 2 * Math.PI * b.phase)),
      out = Math.atan2(b.y - cy, b.x - cx)
    const to = b.leaving
      ? Math.atan2(b.y - player.y, b.x - player.x)
      : out + b.side * (Math.PI / 2 + Math.atan((2 * (far - radius)) / radius))
    const rate = clamp(1.5 * wrap(to - b.heading), f.turn)
    b.heading = wrap(b.heading + rate * TICK)
    b.x += Math.cos(b.heading) * b.speed * TICK
    b.y += Math.sin(b.heading) * b.speed * TICK
    // Leaning into the turn: a turn to the left, the heading growing, lifts the right wing.
    b.bank += ((-LEAN.share * Math.atan((b.speed * rate) / GRAVITY) - b.bank) * TICK) / LEAN.takes
    const [low, high] = f.over
    if (b.ticks % SEES.every === 0) {
      // Where the turn it is in brings it `s` seconds on.
      const ahead = (s: number): number => {
        const way = b.heading + 0.5 * rate * s
        return topAt(b.x + Math.cos(way) * b.speed * s, b.y + Math.sin(way) * b.speed * s)
      }
      b.floor = Math.max(...SEES.near.map(ahead))
      b.asks = Math.max(...SEES.far.map((s) => (ahead(s) + low - b.z) / s))
    }
    const u = 0.5 + 0.5 * Math.sin((2 * Math.PI * t) / f.dips + 9 * b.phase),
      want = b.floor + (b.leaving ? high : low + (high - low) * u * u),
      // Short of its floor it climbs as steeply as it can.
      most = b.z < b.floor ? CLIMB.steep : CLIMB.up,
      climb = Math.max(
        -CLIMB.down,
        Math.min(most, 1.5 * (want - b.z)),
        Math.min(CLIMB.steep, b.asks),
      )
    b.rise += ((climb - b.rise) * TICK) / CLIMB.takes
    b.z += b.rise * TICK
    const o = (b.ticks % TRAIL) * STRIDE
    b.trail[o] = b.x
    b.trail[o + 1] = b.y
    b.trail[o + 2] = b.z
    b.trail[o + 3] = b.heading
    b.trail[o + 4] = b.bank
    b.trail[o + 5] = LEAN.share * Math.atan2(b.rise, b.speed)
    b.ticks++
  }

  /** Draws `bird` of `b`, `into` a tick past the trail's last but one. */
  private draw(b: Band, bird: Place, into: number, now: number, still: boolean): void {
    const f = this.flight,
      p = b.trail,
      age = b.ticks - 2 + into - bird.behind / TICK,
      k = Math.floor(age),
      s = age - k,
      i = (k % TRAIL) * STRIDE,
      j = ((k + 1) % TRAIL) * STRIDE
    const mix = (c: number): number => p[i + c]! + (p[j + c]! - p[i + c]!) * s,
      heading = p[i + 3]! + wrap(p[j + 3]! - p[i + 3]!) * s,
      swing = 2 * Math.PI * (0.12 * now + bird.phase),
      across = bird.across + 0.25 * f.lane * Math.sin(swing),
      up = bird.up + 0.3 * f.up * Math.sin(1.7 * swing)
    at.set(
      mix(0) - Math.sin(heading) * across,
      yOf(mix(2) + up),
      -(mix(1) + Math.cos(heading) * across),
    )
    turn.setFromEuler(euler.set(mix(4), heading, mix(5), "YZX"))
    scale.set(1, still ? f.wings.set : wingsOf(f.wings, bird.phase, now), 1)
    this.pool.mesh.setMatrixAt(this.pool.take(), matrix.compose(at, turn, scale))
  }
}
