/**
 * Guns: every `Shot` of the sim's sounds once from its muzzle, at its gun's level, late by its travel
 * from far off and answered by the rock faces in sight, as every loud one-shot is (one-shot.ts). The
 * air's and the ground's losses make a far shot's dry take dull and low.
 *
 * @module audio/director/gunfire
 */
import { makeGunshots } from "../synth/gunshot.ts"
import type { Frame } from "./frame.ts"
import { GUNSHOT } from "./levels.ts"

/** The guns' part of the director. */
export const makeGunfire = () => {
  const pick = makeGunshots()
  return {
    hear: (frame: Frame): void => {
      for (const h of frame.heard.happenings) {
        if (h.kind !== "shot" || !frame.live) continue
        frame.play(pick(h.gun, frame.random), frame.path(`person:${h.shooter}`, h, GUNSHOT[h.gun]))
      }
    },
  }
}
