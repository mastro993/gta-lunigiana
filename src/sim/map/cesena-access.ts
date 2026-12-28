/** Fontana Masini's clipped stone step, in the axes of pinned OSM way 354608075. */
export const MASINI_STEP = [
  [-3.35, -3.76],
  [3.35, -3.76],
  [4.52, -2.59],
  [4.52, 2.59],
  [3.35, 3.76],
  [-3.35, 3.76],
  [-4.52, 2.59],
  [-4.52, -2.59],
] as const

/** Reorients the model and its obstacle about the same mapped fountain centre. */
export const masiniPoint = (
  x: number,
  y: number,
  u: number,
  v: number,
): readonly [number, number] => {
  // Cosine and sine of the step's -25.3° bearing, kept identical across the bake and browser.
  const c = 0.9040825496607784,
    s = -0.42735786338719245
  return [x + c * u - s * v, y + s * u + c * v]
}

/** The Manuzzi's surveyed pitch frame (pinned OSM pitch corners), in metres across and along. */
export const MANUZZI_AXIS = [0.9945, 0.1046] as const

/** Point in the Manuzzi pitch frame. */
export const manuzziPoint = (u: number, v: number): readonly [number, number] => [
  1515.85 + MANUZZI_AXIS[0] * u - MANUZZI_AXIS[1] * v,
  141.9 + MANUZZI_AXIS[1] * u + MANUZZI_AXIS[0] * v,
]

/** The lower west tribuna and the taller U-shaped bowl, in the surveyed pitch frame. */
export const MANUZZI_STANDS = [
  { end: false, sign: -1, first: 35.2, from: -52, to: 52, back: 51.2 },
  { end: false, sign: 1, first: 35.2, from: -54.9, to: 54.9, back: 58.4 },
  { end: true, sign: -1, first: 55.3, from: -55, to: 55, back: 78.5 },
  { end: true, sign: 1, first: 55.3, from: -52.8, to: 55, back: 78.5 },
] as const

type Stand = (typeof MANUZZI_STANDS)[number]

/** Point along a stand and at its given distance from the pitch centre. */
export const manuzziStandPoint = (s: Stand, along: number, depth: number) =>
  s.end ? manuzziPoint(along, s.sign * depth) : manuzziPoint(s.sign * depth, along)

/** Endpoints of the chamfer tying the east stand to either curve, from inside to outside. */
export const manuzziCorner = (sign: -1 | 1, depth: number) => {
  const east = MANUZZI_STANDS[1],
    end = MANUZZI_STANDS[sign < 0 ? 2 : 3]
  return [
    manuzziStandPoint(east, sign < 0 ? east.from : east.to, east.first + depth),
    manuzziStandPoint(end, end.to, end.first + depth),
  ] as const
}

/** Rear wall openings have an inset stop and jambs, the same as the modeled entrance bays. */
export const MANUZZI_RECESS = { jamb: 0.7, depth: 0.95, height: 3.1 }

/** End limits of each regular rear façade bay, which has an opening in every third bay. */
export const manuzziBays = ({ from, to }: Stand) =>
  Array.from({ length: 12 }, (_, i) => ({
    a: from + (i * (to - from)) / 12,
    b: from + ((i + 1) * (to - from)) / 12,
    entrance: i % 3 === 1,
  }))

/**
 * Exterior fence and open spectator gates, set inside the surrounding streets. The openings face
 * the mapped Via dello Stadio, Via Maratona and Piazzale Olimpia approaches; their widths and
 * setbacks are visual estimates, not the stadium's access-control plan.
 */
export const MANUZZI_ACCESS = [
  { end: false, cross: -63, from: -88, to: 87, gate: 67, width: 10 },
  { end: true, cross: -88, from: -63, to: 65, gate: 14, width: 8 },
  { end: false, cross: 65, from: -88, to: 87, gate: -59, width: 8 },
  { end: true, cross: 87, from: -63, to: 65, gate: -34, width: 7 },
] as const

/** Turns a position along a Manuzzi fence into a world point, optionally toward the pitch. */
export const manuzziFencePoint = (
  side: (typeof MANUZZI_ACCESS)[number],
  along: number,
  inward = 0,
): readonly [number, number] => {
  const cross = side.cross - Math.sign(side.cross) * inward
  return side.end ? manuzziPoint(along, cross) : manuzziPoint(cross, along)
}

/** The two fence runs on each side stop at the entrance break. */
export const manuzziFenceRuns = (side: (typeof MANUZZI_ACCESS)[number]) =>
  [
    [side.from, side.gate - side.width / 2],
    [side.gate + side.width / 2, side.to],
  ] as const
