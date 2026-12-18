/**
 * The draw order of the transparent effects (`renderOrder`): three otherwise sorts transparents by
 * distance, and their order flips as the camera moves. The blob shadows first (Shadows Off), then
 * the tyre marks over them; then the smoke (tyres, engines, blasts) and the x-ray silhouettes; fire
 * over the smoke it burns in (a wreck's flames and a blast's flash, then the fireball and its
 * embers through them); the bolts; the rain and snow; and the lamp beams last, light added over
 * everything, the rain and snow they light included.
 *
 * @module render/order
 */
export const DRAW_ORDER = {
  blobs: 0,
  marks: 1,
  smoke: 2,
  xray: 2,
  flames: 3,
  fireball: 4,
  bolt: 5,
  precipitation: 6,
  beams: 7,
} as const
