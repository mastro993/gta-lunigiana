/**
 * The draw order of the transparent effects (`renderOrder`): three otherwise sorts transparents by
 * distance, and their order flips as the camera moves. The blob shadows first (Shadows Off), then
 * the tyre marks over them and the wakes on the water; then the smoke (tyres, engines, blasts, chimneys) and a crash's dust, the
 * falling leaves (the smoke's program) and the x-ray silhouettes; fire over the smoke it burns in
 * (a wreck's flames and a blast's flash, and the birds over the smoke, then the fireball, its embers and a crash's sparks
 * through them); the bolts; the rain and
 * snow; and the lamp beams and the fireflies last, light added over everything, the rain and snow
 * they light included.
 *
 * Two opaque things take an order too, as three draws the opaque list by it before the transparent
 * one: the x-ray silhouettes after the opaque world, so the depth they test is complete, and the
 * ground cover after them, so a tuft in front of the player's legs hides them as grass, never
 * lighting the silhouette (render/ground-cover/shapes).
 *
 * @module render/order
 */
export const DRAW_ORDER = {
  blobs: 0,
  marks: 1,
  wakes: 1,
  smoke: 2,
  leaves: 2,
  xray: 2,
  cover: 3,
  birds: 3,
  flames: 3,
  fireball: 4,
  bolt: 5,
  precipitation: 6,
  beams: 7,
  fireflies: 7,
} as const
