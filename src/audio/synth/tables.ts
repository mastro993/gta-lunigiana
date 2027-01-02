/**
 * Every sound kind and its synth, vehicles' and the world's together: what the speaker plays in the
 * game (main.ts) and on the audition page.
 *
 * @module audio/synth/tables
 */
import type { Shots, Voices } from "../types.ts"
import { gunshot, type GunTakes } from "./gunshot.ts"
import { VEHICLE_SHOTS, VEHICLE_VOICES } from "./vehicles.ts"
import { WORLD_SHOTS, WORLD_VOICES } from "./world.ts"

/** Every continuous kind's voice. The world's first: the water is heard sooner than a wall scraped, and the voices prepare in this order. */
export const VOICES = { ...WORLD_VOICES, ...VEHICLE_VOICES } satisfies Voices

/** Every one-shot kind's shot, the gunshots playing `takes` (none: the guns are silent). */
export const shotsWith = (takes: GunTakes) =>
  ({ ...VEHICLE_SHOTS, ...WORLD_SHOTS, gunshot: gunshot(takes) }) satisfies Shots
