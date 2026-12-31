/**
 * The cover shader's rules in JS, for the tests: what a spot's code holds, when a flower is open,
 * and how far a spot sinks under the snow. material.test.ts checks the patched vertex shader holds
 * each expression these mirror, so a test of a mirror is a test of the shader.
 */
import { FEATHER, ROCK_NORMAL_Y, snowEdge, SNOW_SETTLES } from "../../../sim/sky/local.ts"
import { zOf } from "../../ground.ts"
import { CODE, faceSteps } from "../lay.ts"
import type { FlowerFront } from "../material.ts"

/** A flower's own days: its seed modulo `cycle`, less `draw`; it stays open `lasts` days. */
export const FLOWER_DAYS = { cycle: 15, draw: 7, lasts: 42 } as const

const smooth = (from: number, to: number, x: number): number => {
  const s = Math.max(0, Math.min(1, (x - from) / (to - from)))
  return s * s * (3 - 2 * s)
}

/** What a spot's code holds: its seed, size and tint steps, and its ground face as the shader reads it. */
export interface Code {
  readonly seed: number
  readonly size: number
  readonly tint: number
  readonly north: number
  readonly east: number
  readonly up: number
  readonly settles: number
}

/** `code` unpacked (`CODE`), as the shader reads it. */
export const decode = (code: number): Code => {
  const field = ({ at, bits }: { readonly at: number; readonly bits: number }) =>
    (code >>> at) & ((1 << bits) - 1)
  const part = (f: { readonly at: number; readonly bits: number; readonly span: number }) =>
    (field(f) / faceSteps(f.bits)) * 2 * f.span - f.span
  const north = part(CODE.north),
    east = part(CODE.east),
    up = Math.sqrt(Math.max(0, 1 - north * north - east * east))
  return {
    seed: field(CODE.seed),
    size: field(CODE.size),
    tint: field(CODE.tint),
    north,
    east,
    up,
    settles: smooth(ROCK_NORMAL_Y, SNOW_SETTLES, up),
  }
}

/** Whether a flower of seed `seed` at render height `y` is open under `front`. */
export const flowerOpen = (front: FlowerFront, y: number, seed: number): boolean => {
  const since = (front.y - y) / front.rate - ((seed % FLOWER_DAYS.cycle) - FLOWER_DAYS.draw)
  return since >= 0 && since < FLOWER_DAYS.lasts
}

/**
 * How far a spot of code `code` at map point (x, y), render height `height`, has sunk under a snow
 * line at `snowLine` m a.s.l. and the snow aspect `aspect`, 0 to 1 of its height: the terrain's snow
 * cover at its root, as the sim's `snowCoverAt` has it on the face its code holds.
 */
export const sinkOf = (
  code: number,
  x: number,
  y: number,
  height: number,
  snowLine: number,
  aspect: number,
): number => {
  const { north, settles } = decode(code)
  return (
    smooth(-FEATHER, FEATHER, zOf(height) + snowEdge(x, y) + aspect * north - snowLine) * settles
  )
}
