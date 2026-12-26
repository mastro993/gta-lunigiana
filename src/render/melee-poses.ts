import type { CombatMoveValue } from "../sim/schema.ts"
import type { Stance } from "./people.ts"

const GUARD: Stance = {
  lean: 0.15,
  legs: [
    [0.24, 0.26],
    [-0.23, 0.32],
  ],
  arms: [
    [0.6, 1.75],
    [0.5, 1.85],
  ],
}

/** Key poses in the same figure topology as the walk cycle, so their vertices can blend. */
export const COMBAT_STANCES = {
  guard: GUARD,
  loadLeft: { lean: -0.1, legs: GUARD.legs, arms: [[-0.57, 1.45], GUARD.arms[1]] },
  loadRight: { lean: -0.12, legs: GUARD.legs, arms: [GUARD.arms[0], [-0.68, 1.5]] },
  loadHeavy: {
    lean: -0.31,
    legs: [
      [0.52, 0.8],
      [-0.19, 0.7],
    ],
    arms: [GUARD.arms[0], [-0.81, 1.96]],
  },
  punchLeft: {
    lean: 0.3,
    legs: [
      [0.37, 0.33],
      [-0.34, 0.27],
    ],
    arms: [[1.61, 0.11], GUARD.arms[1]],
  },
  punchRight: {
    lean: 0.36,
    legs: [
      [0.31, 0.2],
      [-0.26, 0.41],
    ],
    arms: [GUARD.arms[0], [1.66, 0.08]],
  },
  punchHeavy: {
    lean: 0.58,
    legs: [
      [0.57, 0.45],
      [-0.39, 0.35],
    ],
    arms: [
      [0.71, 1.1],
      [1.48, 0.26],
    ],
  },
  loadKick: {
    lean: -0.21,
    legs: [
      [1.45, 1.65],
      [-0.11, 0.16],
    ],
    arms: GUARD.arms,
  },
  kick: {
    lean: -0.28,
    legs: [
      [1.57, 0.08],
      [-0.18, 0.13],
    ],
    arms: [[-0.4, 0.65], GUARD.arms[1]],
  },
  dodge: {
    lean: -0.58,
    legs: [
      [0.6, 0.85],
      [-0.27, 0.62],
    ],
    arms: [
      [0.3, 1.47],
      [0.16, 1.45],
    ],
  },
  stagger: {
    lean: -0.48,
    legs: [
      [-0.17, 0.35],
      [0.56, 0.85],
    ],
    arms: [
      [0.66, 0.55],
      [-0.54, 0.39],
    ],
  },
  rise: {
    lean: 0.7,
    legs: [
      [0.85, 1.75],
      [0.71, 1.53],
    ],
    arms: [
      [0.71, 0.57],
      [0.92, 0.37],
    ],
  },
} as const satisfies Record<string, Stance>

type Frame = "stand" | keyof typeof COMBAT_STANCES
const STRIKE = {
  left: ["loadLeft", "punchLeft"],
  right: ["loadRight", "punchRight"],
  heavy: ["loadHeavy", "punchHeavy"],
  kick: ["loadKick", "kick"],
} as const

const ease = (t: number): number => {
  const p = Math.max(0, Math.min(1, t))
  return p * p * (3 - 2 * p)
}

/** The two drawn poses and their blend, plus fall pitch as a share of the lying body's tilt. */
export const combatPose = (
  move: CombatMoveValue,
  step: number,
  dead: boolean,
): readonly [Frame, Frame, number, number] => {
  const elapsed = step - move.since,
    p = elapsed / (move.until - move.since)
  switch (move._tag) {
    case "windup": {
      const [load, extend] = STRIKE[move.kind]
      return p < 0.62
        ? ["stand", load, ease(p / 0.62), 0]
        : [load, extend, ease((p - 0.62) / 0.38), 0]
    }
    case "recovery":
      return [STRIKE[move.kind][1], "stand", ease(p), 0]
    case "guard":
      return ["stand", "guard", ease(elapsed / 7), 0]
    case "dodge":
      return ["guard", "dodge", ease(Math.sin(Math.PI * Math.max(0, Math.min(1, p)))), 0]
    case "counter":
      return ["guard", "stand", ease(p), 0]
    case "stagger":
      return ["stand", "stagger", p < 0.24 ? ease(p / 0.24) : ease((1 - p) / 0.76), 0]
    case "fall": {
      if (elapsed < 13) return ["stagger", "stand", ease(elapsed / 13), ease(elapsed / 13)]
      const left = move.until - step
      if (dead || left > 28) return ["stand", "stand", 0, 1]
      if (left > 13) return ["stand", "rise", ease((28 - left) / 15), 1 - ease((28 - left) / 15)]
      return ["rise", "stand", ease((13 - left) / 13), 0]
    }
  }
}
