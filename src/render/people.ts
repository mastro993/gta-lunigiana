/**
 * People: the rule that picks a person's frame (`person-figure.ts`) for what they are doing, the node that shows
 * it, lying down, afloat, in a fight or with a gun in hand, and the x-ray proxies the player shows (one per gait, one
 * lying down).
 *
 * @module render/people
 */
import { type BufferGeometry, Euler, type Material, Matrix4, Mesh } from "three"

import { type CombatMoveValue, type Look, type Mood, STEP } from "../sim/index.ts"
import { WALK_SPEED } from "../sim/tuning.ts"
import { xray } from "./actors.ts"
import { FigureNode, Frames, seeded } from "./figure.ts"
import { actorMaterial } from "./geometry.ts"
import {
  type Armed,
  gunIn,
  GunInHand,
  type Hand,
  type Drawn,
  isLong,
  onBack,
  raisedNow,
} from "./gun-in-hand.ts"
import { combatPose } from "./melee-poses.ts"
import { handOf, isAimed, personFrame, type PersonFrame } from "./person-figure.ts"

/** Below this speed (m/s) a person is drawn standing (TUNED: a chat partner turning on the spot is not walking). */
const STILL_SPEED = 0.2
/**
 * Above this speed a person is drawn running, m/s: the walk-to-run gait transition (Hreljac 1993, preferred transition speed
 * ≈ 2.06 m/s), kept over the player's brisk game walk (`WALK_SPEED`) so walking looks like walking.
 */
const RUN_GAIT = Math.max(2.06, WALK_SPEED * 1.1)
/** Step length as a share of height: walking ≈ 0.41 (the pedometer rule of thumb, estimate), running ≈ 0.8 (estimate), half a walk's hauling a body. */
const STEPS = { walk: 0.41, run: 0.8, drag: 0.205 } as const
/** Seconds between a talker's gestures (TUNED: about one per phrase). */
const TALK_BEAT = 1.1
/** A walk cycle by half steps: one leg forward, legs passing, the other forward, passing. */
const WALK_CYCLE = ["walk1", "stand", "walk2", "stand"] as const
/** Seconds an arm's stroke takes swimming (estimate: an unhurried crawl's 0.8 strokes a second). */
const STROKE_TIME = 1.25
/** How far under the surface a swimmer's feet float, as a share of its height: the water at its shoulders as it leans into the stroke. */
const SWIM_SINK = 0.66
/** How far under the surface a body lying in the water floats, m: face down, its back awash. */
const LYING_SINK = 0.15

/** What picks a person's frame: what it does, how fast it goes (m/s), how far it has gone (m), the sim time (s) and its height. */
export interface Doing {
  readonly mood: Mood
  readonly lying: boolean
  /** A dead body stays limp; a living body on the ground can still struggle while held. */
  readonly dead?: boolean
  readonly speed: number
  readonly walked: number
  readonly clock: number
  /** A stable phase in [0, 1) of its own, so two talkers do not gesture in step. */
  readonly phase: number
  readonly height: number
  /** Off its feet in a river. */
  readonly swimming: boolean
  /** The player is holding a body; a living person on the ground struggles. */
  readonly dragging?: boolean
  readonly dragged?: boolean
  /** A brief reaction to an insult. */
  readonly gesture?: "confused" | "angry" | undefined
}

/** A person's gait, and how many steps they have taken at it: even, the left foot is the one forward, odd, the right. */
export interface Stride {
  readonly gait: keyof typeof STEPS
  readonly steps: number
}

/** The stride of a person on their feet and going somewhere, running when fleeing or going faster than a walk; undefined standing, lying, swimming or hauled along. */
export const strideOf = (d: Doing): Stride | undefined => {
  if (d.lying || d.swimming || d.dragged === true || d.speed < STILL_SPEED) return undefined
  const gait =
    d.dragging === true ? "drag" : d.mood === "flee" || d.speed > RUN_GAIT ? "run" : "walk"
  return { gait, steps: Math.floor(d.walked / (STEPS[gait] * d.height)) }
}

/**
 * The frame for what a person is doing: lying flat (down or dead) on the standing frame; swimming, stroke by stroke; hands to
 * the head in shock; talking,
 * standing and gesturing by turns; running when fleeing or going faster than a walk, stepping by the distance covered;
 * walking through the walk cycle by half steps.
 */
export const framePerson = (d: Doing): PersonFrame => {
  if (d.lying)
    return d.dragged && !d.dead
      ? Math.floor(d.clock / 0.35 + d.phase * 2) % 2 === 0
        ? "struggle1"
        : "struggle2"
      : "stand"
  if (d.swimming)
    return Math.floor(d.clock / STROKE_TIME + d.phase * 2) % 2 === 0 ? "swim1" : "swim2"
  if (d.dragged)
    return Math.floor(d.clock / 0.35 + d.phase * 2) % 2 === 0 ? "struggle1" : "struggle2"
  if (d.dragging)
    return Math.floor(d.walked / (STEPS.drag * d.height)) % 2 === 0 ? "drag1" : "drag2"
  if (d.gesture !== undefined) return d.gesture
  if (d.mood === "shock") return "shock"
  const stride = strideOf(d)
  if (stride === undefined)
    return d.mood === "chat" && Math.floor(d.clock / TALK_BEAT + d.phase * 2) % 2 === 1
      ? "talk"
      : "stand"
  if (stride.gait === "run") return stride.steps % 2 === 0 ? "run1" : "run2"
  return WALK_CYCLE[Math.floor(d.walked / ((STEPS.walk * d.height) / 2)) % 4]!
}

/** How far a dead person's blood pool spreads, m (TUNED). */
const POOL = 0.8

/**
 * The frames each x-ray proxy encloses: the player walks and runs, but never shows the shock or talk frames, and a box round
 * those would reach into the walls beside them. Within a gait one box encloses every frame, so the silhouette does not jump
 * every half step, and the body's own limbs never poke out in front of it (they would show yellow).
 */
const GAITS = {
  walk: ["stand", "walk1", "walk2"],
  run: ["run1", "run2"],
  aim: ["aim-stand", "aim-walk1", "aim-walk2", "aim-run1", "aim-run2"],
  long: [
    "ready-stand",
    "ready-walk1",
    "ready-walk2",
    "ready-run1",
    "ready-run2",
    "long-stand",
    "long-walk1",
    "long-walk2",
    "long-run1",
    "long-run2",
  ],
  combat: ["stand", "punchHeavy", "stagger"],
} as const satisfies Record<string, ReadonlyArray<PersonFrame>>

/** The frames a fright calls for at once. */
const FRIGHT = ["run1", "run2", "shock"] as const satisfies ReadonlyArray<PersonFrame>

/** A person node: its look's frames, the one for what it does now, lying along its heading when down or dead. */
export class PersonNode extends FigureNode<PersonFrame> implements Doing {
  readonly height: number
  readonly phase: number
  /** What it does, how fast it goes (m/s) and the sim time (s), as of the last step. */
  mood: Mood = "walk"
  speed = 0
  clock = 0
  swimming = false
  dragging = false
  dragged = false
  dead = false
  gesture: "confused" | "angry" | undefined
  /** In a river: the water hides what is under its surface, and no x-ray shows it. */
  wet = false
  combat: CombatMoveValue | undefined
  armed: Armed | undefined
  private held: GunInHand | undefined
  /** The long guns on the back, and their meshes. */
  private slung: ReadonlyArray<Drawn> = []
  private onBack: Array<Mesh> = []
  private blendShape: BufferGeometry | undefined
  private xrayed = false

  constructor(look: Look, material: Material, seed = 0) {
    const frames = new Frames<PersonFrame>((frame) => personFrame(look, frame)),
      stand = frames.get("stand")
    stand.computeBoundingBox()
    const front = stand.boundingBox?.max.x ?? 0
    // Lying is the standing figure tipped forward about its right axis onto its face, the feet where it stood; the pool spreads
    // under the chest and head.
    super(
      frames,
      "stand",
      material,
      { turn: [0, 0, -Math.PI / 2], shift: [0, front, 0] },
      { x: 0.6 * look.height, z: 0, radius: POOL, seed },
    )
    this.height = look.height
    this.phase = seeded(seed + 0x9e3779b9)()
  }

  /** Where its mouth is, in its body's own frame (x forward, y up): before the face, or over the water as it leans into a stroke. */
  get mouth(): { readonly x: number; readonly y: number } {
    const [x, y] = this.swimming ? [0.4, 0.78] : [0.08, 0.9]
    return { x: x * this.height, y: y * this.height }
  }

  /** In the water (`wet`), floating in it when its surface is at render y `surface` (undefined: standing on the bed), swimming or lying. */
  floating(wet: boolean, surface: number | undefined, swimming: boolean): void {
    this.wet = wet
    this.afloat = surface
    this.swimming = surface !== undefined && swimming && !this.lying
    this.sink = this.lying ? LYING_SINK : SWIM_SINK * this.height
  }

  /** Puts `guns` on the back, and takes off those that left it. */
  sling(guns: ReadonlyArray<Drawn>): void {
    if (guns.join() === this.slung.join()) return
    this.slung = guns
    for (const mesh of this.onBack) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    this.onBack = guns.map((gun, at) => {
      const mesh = new Mesh(onBack(gun, this.height, at), actorMaterial)
      mesh.castShadow = true
      this.body.add(mesh)
      return mesh
    })
    if (this.xrayed) this.pose()
  }

  /** Shows the frame for what it is doing now, and the x-ray proxy that fits it if its silhouette shows. */
  pose(alpha = 1): void {
    const frame = framePerson(this)
    this.body.geometry = this.frames.get(frame)
    const raised = this.hold(frame)
    const combat = this.combat
    if (combat !== undefined && !this.wet && this.visible) {
      const [from, to, blend, tip] = combatPose(combat, this.clock / STEP.dt + alpha - 1)
      this.body.geometry =
        blend === 0 || from === to ? this.frames.get(from) : this.blendFrames(from, to, blend)
      if (this.armed !== undefined)
        this.take(this.armed.gun, handOf(this.frames.get(from)), handOf(this.frames.get(to)), blend)
      this.body.rotation.z = this.lies.turn[2] * tip
      this.body.position.y = this.lies.shift[1] * tip
    }
    const walks = frame === "run1" || frame === "run2" ? "run" : "walk",
      held = this.held?.visible === true ? this.armed?.gun : undefined,
      carries = held !== undefined && isLong(held) ? "long" : raised > 0 ? "aim" : walks,
      gait = combat === undefined ? carries : "combat"
    this.showProxy(
      this.xrayed && !this.wet
        ? this.lying
          ? "lying"
          : [gait, held ?? "-", ...this.slung].join(" ")
        : undefined,
    )
  }

  /**
   * Puts the gun in hand over the step `frame`, the arms as far up as it is raised (a long gun is carried in them when it is
   * down), and returns how far that is; 0 with no gun to show.
   */
  private hold(frame: PersonFrame): number {
    const { armed } = this
    if (
      armed === undefined ||
      this.lying ||
      this.wet ||
      this.combat !== undefined ||
      !isAimed(frame)
    ) {
      this.held?.stow()
      return 0
    }
    const long = isLong(armed.gun),
      down = long ? (`ready-${frame}` as const) : frame,
      held = long ? (`long-${frame}` as const) : (`aim-${frame}` as const),
      low = this.frames.get(down),
      up = armed.raised > 0 ? this.frames.get(held) : low,
      raised = raisedNow(armed, this.clock)
    this.body.geometry =
      raised === 0 ? low : raised === 1 ? up : this.blendFrames(down, held, raised)
    this.take(armed.gun, handOf(low), handOf(up), raised)
    return raised
  }

  /** Shows `gun` in the hand, `share` of the way from `from` to `to`. */
  private take(gun: Drawn, from: Hand, to: Hand, share: number): void {
    if (this.held === undefined) {
      this.held = new GunInHand()
      this.body.add(this.held)
    }
    this.held.hold(gun, from, to, share)
  }

  /** A melee knockout falls like the original downed pose but does not leave a blood pool. */
  override lie(down: boolean, dead: boolean): void {
    this.dead = dead
    super.lie(down, dead && this.combat?._tag !== "fall")
  }

  private blendFrames(from: PersonFrame, to: PersonFrame, blend: number): BufferGeometry {
    const a = this.frames.get(from),
      b = this.frames.get(to)
    if (this.blendShape === undefined) {
      this.blendShape = this.frames.get("stand").clone()
      this.blendShape.computeBoundingSphere()
      if (this.blendShape.boundingSphere !== null)
        this.blendShape.boundingSphere.radius += this.height
    }
    for (const key of ["position", "normal"]) {
      const src = a.getAttribute(key),
        dest = b.getAttribute(key),
        out = this.blendShape.getAttribute(key)
      for (let i = 0; i < src.count; i++)
        out.setXYZ(
          i,
          src.getX(i) + blend * (dest.getX(i) - src.getX(i)),
          src.getY(i) + blend * (dest.getY(i) - src.getY(i)),
          src.getZ(i) + blend * (dest.getZ(i) - src.getZ(i)),
        )
      out.needsUpdate = true
    }
    return this.blendShape
  }

  /** Releases the blended geometry and the guns on the back along with the original figure frames. */
  override dispose(): void {
    this.blendShape?.dispose()
    for (const mesh of this.onBack) mesh.geometry.dispose()
    super.dispose()
  }

  /** The next frame of a fright it has not made, if any: none while it is hidden in a car, down or dead. */
  get unready(): PersonFrame | undefined {
    if (!this.visible || this.lying) return undefined
    for (const frame of FRIGHT) if (!this.frames.has(frame)) return frame
    return undefined
  }

  /** Shows its x-ray silhouette (`on`), fitted to its gait or to its body lying down, or hides it. */
  override showXray(on: boolean): void {
    this.xrayed = on
    this.pose()
  }

  /** Builds the proxy round the frames of the gait `key`, round the gun in each and those on the back when it names them after it, or round the standing frame as it lies (`lying`). */
  protected override proxy(key: string): Mesh {
    const [gait, gun, ...slung] = key.split(" ") as [
      string,
      Drawn | "-" | undefined,
      ...Array<Drawn>,
    ]
    if (gait in GAITS) {
      const figures = GAITS[gait as keyof typeof GAITS].map((frame) => this.frames.get(frame)),
        guns = [
          ...(gun === undefined || gun === "-"
            ? []
            : figures.map((figure) => gunIn(gun, handOf(figure)))),
          ...slung.map((back, at) => onBack(back, this.height, at)),
        ],
        proxy = xray([...figures, ...guns])
      for (const shape of guns) shape.dispose()
      return proxy
    }
    // The box round the body as it lies, not the standing box turned with it: that would reach under the ground.
    const { turn, shift } = this.lies
    const lying = this.frames
      .get("stand")
      .clone()
      .applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...turn)).setPosition(...shift))
    const proxy = xray([lying])
    lying.dispose()
    return proxy
  }
}
