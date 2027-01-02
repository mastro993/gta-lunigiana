/**
 * A person's figure: the frames there are, the pose of each, and the low-poly boxes built for one from
 * the whole look (height and age, sex, outfit, hairdo, colours). A figure faces local +X with its right
 * on +Z; its feet stand on y = 0.
 *
 * @module render/person-figure
 */
import type { BufferGeometry } from "three"

import type { Look } from "../sim/index.ts"
import { MEAN_HEIGHT } from "../sim/population/looks.ts"
import { at, Figure, leaning, type Basis, type Vec } from "./figure.ts"
import type { Hand } from "./gun-in-hand.ts"
import { COMBAT_STANCES } from "./melee-poses.ts"
import { PALETTE } from "./palette.ts"

/** A person's frames. */
export const PERSON_FRAMES = [
  "stand",
  "walk1",
  "walk2",
  "run1",
  "run2",
  "shock",
  "talk",
  "confused",
  "angry",
  "drag1",
  "drag2",
  "struggle1",
  "struggle2",
  "swim1",
  "swim2",
] as const
/**
 * The frames that have others with the arms holding a gun, its way before their name: `aim` a pistol held up, `long` a long
 * gun held up and `ready` one carried. A person aims on any step they take.
 */
const AIMED = ["stand", "walk1", "walk2", "run1", "run2"] as const
type Aimed = (typeof AIMED)[number]
const HOLDS = ["aim", "long", "ready"] as const
type AimFrame = `${(typeof HOLDS)[number]}-${Aimed}`
/** Whether `frame` is one of them. */
export const isAimed = (frame: PersonFrame): frame is Aimed =>
  (AIMED as ReadonlyArray<PersonFrame>).includes(frame)
/** A person's frame. */
export type PersonFrame = (typeof PERSON_FRAMES)[number] | keyof typeof COMBAT_STANCES | AimFrame

/** The height the figure's widths are drawn for, m: an Italian man's mean, the one people are drawn from. */
const ADULT = MEAN_HEIGHT.adult[0]
/** How far an elder's back bends forward, rad (TUNED: a visible stoop, about 10°). */
const STOOP = 0.17

/** A leg's swing (thigh forward of vertical +) and knee bend (shin back +), rad. */
type Leg = readonly [thigh: number, knee: number]
/** An arm's swing (upper arm forward +) and elbow bend (forearm forward +), rad; `head`: the hand on the side of the head. */
type Arm = readonly [upper: number, elbow: number] | "head"
/** A frame's body pose: forward lean (rad), left and right leg, left and right arm. */
export interface Stance {
  readonly lean: number
  readonly legs: readonly [Leg, Leg]
  readonly arms: readonly [Arm, Arm]
}

const STILL: Leg = [0, 0]
const HANG: Arm = [0, 0.1]
/**
 * The arms that hold a gun (TUNED by eye), left then right. Up, a pistol: the right one straight ahead, the left bent in under
 * it. A long gun: the right hand at the grip by the hip, forearm level, the left reaching to the barrel; carried, both lower,
 * the barrel down and ahead.
 */
const ARMS = {
  aim: [
    [1.1, 0.75],
    [1.45, 0.1],
  ],
  long: [
    [0.5, 0.9],
    [0.2, 1.4],
  ],
  ready: [
    [0.35, 0.9],
    [0.1, 1.2],
  ],
} as const satisfies Record<(typeof HOLDS)[number], Stance["arms"]>
/** Each frame's pose but the aimed ones' (TUNED by eye: the walk's legs ≈ ±20°, the run's thigh up 43° and the rear heel kicked up, arms bent 90°). */
const STANCES: Record<Exclude<PersonFrame, AimFrame>, Stance> = {
  ...COMBAT_STANCES,
  stand: { lean: 0, legs: [STILL, STILL], arms: [HANG, HANG] },
  walk1: {
    lean: 0,
    legs: [
      [0.35, 0.05],
      [-0.3, 0.3],
    ],
    arms: [
      [-0.3, 0.2],
      [0.3, 0.3],
    ],
  },
  walk2: {
    lean: 0,
    legs: [
      [-0.3, 0.3],
      [0.35, 0.05],
    ],
    arms: [
      [0.3, 0.3],
      [-0.3, 0.2],
    ],
  },
  run1: {
    lean: 0.2,
    legs: [
      [0.75, 0.5],
      [-0.45, 1.3],
    ],
    arms: [
      [-0.6, 1.5],
      [0.6, 1.5],
    ],
  },
  run2: {
    lean: 0.2,
    legs: [
      [-0.45, 1.3],
      [0.75, 0.5],
    ],
    arms: [
      [0.6, 1.5],
      [-0.6, 1.5],
    ],
  },
  shock: { lean: 0, legs: [STILL, STILL], arms: ["head", "head"] },
  talk: { lean: 0, legs: [STILL, STILL], arms: [HANG, [0.25, 1.5]] },
  confused: { lean: 0, legs: [STILL, STILL], arms: ["head", HANG] },
  angry: {
    lean: 0.05,
    legs: [STILL, STILL],
    arms: [
      [0.8, 1.45],
      [0.8, 1.45],
    ],
  },
  drag1: {
    lean: 0.2,
    legs: [
      [0.45, 0.15],
      [-0.25, 0.35],
    ],
    arms: [
      [-0.8, 0.3],
      [-0.8, 0.3],
    ],
  },
  drag2: {
    lean: 0.2,
    legs: [
      [-0.25, 0.35],
      [0.45, 0.15],
    ],
    arms: [
      [-0.75, 0.35],
      [-0.75, 0.35],
    ],
  },
  struggle1: {
    lean: -0.12,
    legs: [
      [0.2, 0.35],
      [-0.2, 0.35],
    ],
    arms: [
      [-0.35, 1.35],
      [0.65, 1.5],
    ],
  },
  struggle2: {
    lean: 0.12,
    legs: [
      [-0.2, 0.35],
      [0.2, 0.35],
    ],
    arms: [
      [0.65, 1.5],
      [-0.35, 1.35],
    ],
  },
  // A crawl, the body leaning into the water: one arm reaching ahead over the head, the other pulling back, the legs kicking.
  swim1: {
    lean: 0.9,
    legs: [
      [0.3, 0.5],
      [-0.3, 0.2],
    ],
    arms: [
      [2.6, 0.3],
      [-0.5, 0.5],
    ],
  },
  swim2: {
    lean: 0.9,
    legs: [
      [-0.3, 0.2],
      [0.3, 0.5],
    ],
    arms: [
      [-0.5, 0.5],
      [2.6, 0.3],
    ],
  },
}

/** The pose of `frame`: an armed one's is its step's, with the arms on the gun. */
const stanceOf = (frame: PersonFrame): Stance => {
  const [way, base] = frame.split("-") as [string, Aimed | undefined]
  return base === undefined
    ? STANCES[frame as Exclude<PersonFrame, AimFrame>]
    : { ...STANCES[base], arms: ARMS[way as keyof typeof ARMS] }
}

/** The point `length` m from `from` along a limb swung `angle` rad forward of straight down. */
const swing = (from: Vec, length: number, angle: number): Vec => [
  from[0] + Math.sin(angle) * length,
  from[1] - Math.cos(angle) * length,
  from[2],
]

/**
 * A person's build, m. Stylised like the old figure (a big head reads at the game's pixel size): head 0.19 of the height,
 * legs 0.47. A kid's head is relatively bigger and its legs shorter (the artists' canon: a 6-year-old is about six heads tall,
 * an adult seven and a half); widths follow the height, kids a little stockier, women narrower in the shoulders.
 */
const measure = (look: Look) => {
  const h = look.height,
    kid = look.age === "kid"
  const head = kid ? 0.3 * Math.sqrt(h / 1.2) : 0.19 * h,
    legs = (kid ? 0.42 : 0.47) * h
  const w = kid ? (1.1 * h) / ADULT : Math.sqrt(h / ADULT)
  return {
    head,
    legs,
    torso: h - legs - head,
    foot: 0.07 * w,
    depth: 0.13 * w,
    shoulder: (look.female ? 0.21 : 0.245) * w,
    hip: 0.1 * w,
    leg: 0.17 * w,
    arm: 0.12 * w,
    // Upper arm, forearm and hand as shares of the height (Drillis & Contini 1966: 0.186, 0.146, 0.108; the hand drawn shorter).
    upper: 0.186 * h,
    fore: 0.146 * h,
    hand: 0.09 * h,
  }
}

/** The colour of a flat cap: one of two tweeds, fixed by the look. */
const tweed = (look: Look): number =>
  ((look.shirt ^ look.pants) & 1) === 0 ? PALETTE.tweedBrown : PALETTE.tweedGrey

/**
 * Whether a person wears long sleeves: elders do, and about a third of the others, fixed by the look (the hair, skin and shirt
 * colours: not the trousers, which a dress sets to the shirt's colour).
 */
export const longSleeves = (look: Look): boolean =>
  look.age === "elder" || (look.hair ^ look.skin ^ look.shirt) % 3 === 0

const HANDS = new WeakMap<BufferGeometry, Hand>()
/** Where the right hand is in a figure `personFrame` made: what it holds goes there. */
export const handOf = (figure: BufferGeometry): Hand => HANDS.get(figure)!

/** The figure of a person with this `look` in `frame`. */
export const personFrame = (look: Look, frame: PersonFrame): BufferGeometry => {
  const f = new Figure(),
    m = measure(look),
    stance = stanceOf(frame)
  const lean = stance.lean + (look.age === "elder" ? STOOP : 0)
  const sleeve = longSleeves(look) ? look.shirt : look.skin
  const skirted = look.outfit === "skirt" || look.outfit === "dress"
  const thighColour = skirted ? look.skin : look.pants,
    shinColour = look.outfit === "trousers" ? look.pants : look.skin
  const half = (m.legs - m.foot) / 2

  let lowest = Infinity
  stance.legs.forEach(([thigh, knee], side) => {
    const hip: Vec = [0, m.legs, (side === 0 ? -1 : 1) * m.hip]
    const kneeAt = swing(hip, half, thigh),
      ankle = swing(kneeAt, half, thigh - knee)
    f.limb(hip, kneeAt, m.leg, m.leg, thighColour)
    f.limb(kneeAt, ankle, m.leg * 0.9, m.leg * 0.9, shinColour)
    f.box(
      leaning([ankle[0], ankle[1] - m.foot, ankle[2]]),
      [-0.05, 0, -m.leg / 2],
      [0.1 + m.leg / 2, m.foot, m.leg / 2],
      PALETTE.shoe,
    )
    lowest = Math.min(lowest, ankle[1] - m.foot)
  })
  if (skirted) {
    // A skirt flares from the waist to just over the knee; a dress is the same in the shirt's colour.
    const top: [number, number] = [m.depth + 0.01, m.hip + m.leg / 2 + 0.01],
      flare: [number, number] = [m.depth + 0.08, top[1] + 0.06]
    f.frustum(
      leaning([0, 0, 0]),
      m.legs * 0.5,
      m.legs + 0.06,
      flare,
      top,
      look.outfit === "dress" ? look.shirt : look.pants,
    )
  }

  const torso: Basis = leaning([0, m.legs, 0], lean)
  f.box(torso, [-m.depth, 0, -m.shoulder], [m.depth, m.torso, m.shoulder], look.shirt)
  const head: Basis = leaning(at(torso, [0.01, m.torso, 0]), lean * 0.4)
  const hx = m.head * 0.47,
    hz = m.head * 0.45,
    hs = m.head
  f.box(head, [-hx, 0, -hz], [hx, hs, hz], look.skin)
  hair(f, head, look, hx, hz, hs)

  let hand: Hand = { x: 0, y: 0, z: 0, angle: 0 }
  stance.arms.forEach((arm, side) => {
    const s = side === 0 ? -1 : 1
    const shoulder = at(torso, [0, m.torso - m.arm / 2 - 0.02, s * (m.shoulder + m.arm / 2)])
    let elbow: Vec, wrist: Vec, tip: Vec
    if (arm === "head") {
      // Elbows out and up, the hands flat on the sides of the head.
      elbow = [
        shoulder[0] + 0.3 * m.upper,
        shoulder[1] + 0.45 * m.upper,
        shoulder[2] + s * 0.84 * m.upper,
      ]
      wrist = at(head, [hx * 0.2, hs * 0.35, s * (hz + m.arm / 2)])
      tip = [wrist[0], wrist[1] + m.hand, wrist[2]]
    } else {
      const [upper, bend] = arm
      elbow = swing(shoulder, m.upper, upper)
      wrist = swing(elbow, m.fore, upper + bend)
      tip = swing(wrist, m.hand, upper + bend)
      const [x, y, z] = swing(wrist, m.hand / 2, upper + bend)
      hand = { x, y: y - lowest, z, angle: upper + bend }
    }
    f.limb(shoulder, elbow, m.arm, m.arm, look.shirt)
    f.limb(elbow, wrist, m.arm * 0.9, m.arm * 0.9, sleeve)
    f.limb(wrist, tip, m.arm * 0.8, m.arm * 0.6, look.skin)
  })
  const geometry = f.geometry(lowest)
  HANDS.set(geometry, hand)
  return geometry
}

/** The hair (or cap) on a head spanning x ±hx (the face at +x), y 0…hs and z ±hz in `head`'s frame. */
const hair = (f: Figure, head: Basis, look: Look, hx: number, hz: number, hs: number): void => {
  const o = 0.015,
    colour = look.hair
  const top = () => f.box(head, [-hx - o, hs * 0.78, -hz - o], [hx + o, hs + 0.03, hz + o], colour)
  const back = (from: number) =>
    f.box(head, [-hx - 0.02, from, -hz - o], [-hx + 0.06, hs + 0.03, hz + o], colour)
  switch (look.hairdo) {
    case "short":
      top()
      back(hs * 0.35)
      break
    case "long":
      // Falls to the shoulders at the back and covers the sides of the head.
      top()
      f.box(head, [-hx - 0.03, -0.12 * hs, -hz - 0.02], [-hx + 0.07, hs + 0.03, hz + 0.02], colour)
      for (const s of [-1, 1])
        f.box(
          head,
          [-hx - o, hs * 0.25, s > 0 ? hz : -hz - 0.025],
          [0, hs, s > 0 ? hz + 0.025 : -hz],
          colour,
        )
      break
    case "bun":
      top()
      back(hs * 0.45)
      f.box(head, [-hx - 0.12, hs * 0.65, -0.06], [-hx, hs * 0.92, 0.06], colour)
      break
    case "bald":
      // A horseshoe fringe round the back and the sides; the crown shows the skin.
      f.box(head, [-hx - o, hs * 0.35, -hz - o], [-hx + 0.04, hs * 0.62, hz + o], colour)
      for (const s of [-1, 1])
        f.box(
          head,
          [-hx, hs * 0.35, s > 0 ? hz : -hz - o],
          [0, hs * 0.62, s > 0 ? hz + o : -hz],
          colour,
        )
      break
    case "cap": {
      // A flat cap (coppola) with a short brim over the eyes, short hair showing under it at the back.
      back(hs * 0.4)
      const cap = tweed(look)
      f.box(head, [-hx - 0.02, hs * 0.74, -hz - 0.02], [hx + 0.02, hs + 0.06, hz + 0.02], cap)
      f.box(head, [hx, hs * 0.72, -hz], [hx + 0.07, hs * 0.8, hz], cap)
      break
    }
  }
}
