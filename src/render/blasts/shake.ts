/**
 * The camera's shake after a blast: how far the view is knocked off the player, in the screen's
 * plane, dying away within `SHAKE.lasts` s and with the distance from the blast. By sim time, so a
 * paused game stands still.
 *
 * @module render/blasts/shake
 */

/** How far a blast right by the player knocks the view (m), how long it lasts (sim s), how fast it swings (rad/s: across, up) and how far off it is still felt (m). */
export const SHAKE = { most: 0.55, lasts: 0.55, swing: [71, 89], felt: 70 } as const

/** The view's offset (m: across the screen, up it) at `age` s after a blast `away` m from the player. */
export const shakeOf = (age: number, away: number): readonly [number, number] => {
  if (age < 0 || age >= SHAKE.lasts || away >= SHAKE.felt) return [0, 0]
  const k = SHAKE.most * (1 - age / SHAKE.lasts) ** 2 * (1 - away / SHAKE.felt) ** 2
  return [k * Math.sin(SHAKE.swing[0] * age + 0.9), k * Math.cos(SHAKE.swing[1] * age)]
}
