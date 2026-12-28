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

/** One straight Manuzzi stand in the pitch frame. */
export type ManuzziStand = (typeof MANUZZI_STANDS)[number]

/** Point along a stand and at its given distance from the pitch centre. */
export const manuzziStandPoint = (s: ManuzziStand, along: number, depth: number) =>
  s.end ? manuzziPoint(along, s.sign * depth) : manuzziPoint(s.sign * depth, along)

/** Concrete terraces and the two pitch-line limits, in metres. */
export const MANUZZI_PITCH = { base: 31.3, halfWidth: 32.83, halfLength: 52.44 }

/** Terraces and their canopy elevations, with the rear tread serving as a circulation aisle. */
export const manuzziTiers = (s: ManuzziStand) =>
  !s.end && s.sign < 0
    ? [{ run: 16, rows: 13, low: 0.85, rise: 5.55 }]
    : [
        { run: 11.6, rows: 10, low: 0.85, rise: 4.8 },
        { run: 11.6, rows: 12, low: 6.8, rise: 6.8 },
      ]

/** The survey elevations of the tribuna roof and the shared roof over the Distinti and curves. */
export const manuzziRoofZ = (s: ManuzziStand) => (!s.end && s.sign < 0 ? 40.9 : 48.3)

/** Exterior flight and rear landing, fitted inside each forecourt from the club's exterior views. */
export const manuzziStair = (s: ManuzziStand) => {
  const tier = manuzziTiers(s).at(-1)!
  const top = MANUZZI_PITCH.base + tier.low + tier.rise
  const base = !s.end && s.sign < 0 ? 31.12 : s.end && s.sign < 0 ? 31.35 : 31.24
  const rows = Math.ceil((top - base) / 0.19)
  const center = (s.from + s.to) / 2 + 3.2,
    a = center - 1.35,
    b = center + 1.35
  return { width: 2.45, center, a, b, start: a - rows * 0.31, rows, base, top }
}

const EAST_STAND = MANUZZI_STANDS[1]

/** The upper joins start where the Distinti's tread reaches the end stands' east edge. */
export const MANUZZI_JOINS = [MANUZZI_STANDS[2], MANUZZI_STANDS[3]].map((end) => ({
  end,
  edge: end.sign < 0 ? -EAST_STAND.from : EAST_STAND.to,
  first: end.to - EAST_STAND.first,
  back: EAST_STAND.back - EAST_STAND.first,
}))

/** The two legs of a mitred tread edge, from the Distinti across to an end stand. */
export const manuzziCorner = (join: (typeof MANUZZI_JOINS)[number], depth: number) => {
  const u = EAST_STAND.first + depth
  const v = join.end.sign * (join.end.first + depth)
  return [
    manuzziPoint(u, join.end.sign * join.edge),
    manuzziPoint(u, v),
    manuzziPoint(join.end.to, v),
  ] as const
}

/** The last depth needing a side wall; the upper joins close the remaining exposed edges. */
export const manuzziSideDepth = (stand: ManuzziStand, side: number): number => {
  const join = MANUZZI_JOINS.find(
    ({ end }) => (stand === EAST_STAND && end.sign === side) || (stand === end && side > 0),
  )
  return join === undefined ? stand.back : stand.end ? stand.first : stand.first + join.first
}

const terraceZ = (stand: ManuzziStand, depth: number): number | undefined => {
  for (const tier of manuzziTiers(stand)) {
    if (depth <= tier.run + 1e-8) {
      const row = Math.min(tier.rows, Math.floor((depth * tier.rows) / tier.run) + 1)
      return MANUZZI_PITCH.base + tier.low + (tier.rise * row) / tier.rows
    }
    depth -= tier.run
  }
}

/** Stadium stairs and seating surfaces, on foot only. */
export const manuzziFootZ = (x: number, y: number): number | undefined => {
  const dx = x - 1515.85,
    dy = y - 141.9
  if (Math.abs(dx) > 102 || Math.abs(dy) > 105) return undefined
  const [cos, sin] = MANUZZI_AXIS
  const scale = cos * cos + sin * sin
  const u = (dx * cos + dy * sin) / scale,
    v = (dy * cos - dx * sin) / scale
  for (const stand of MANUZZI_STANDS) {
    const s = stand.end ? u : v,
      t = stand.sign * (stand.end ? v : u)
    if (s < stand.from || s > stand.to || t < stand.first) continue
    if (t <= stand.back) return terraceZ(stand, t - stand.first)
    const { a, b, start, width, top, base, rows } = manuzziStair(stand)
    if (s < start || s > b || t > stand.back + width) continue
    const row = Math.min(rows, Math.floor(((s - start) * rows) / (a - start)) + 1)
    return base + ((top - base) * row) / rows
  }
  for (const join of MANUZZI_JOINS) {
    const along = join.end.sign * v
    if (u < join.end.to || along < join.edge) continue
    // Both legs of the miter use their neighbouring stand's depth up to the diagonal.
    const depth = Math.max(u - EAST_STAND.first, along - join.end.first)
    if (depth <= join.back) return terraceZ(EAST_STAND, depth)
  }
}

/** Ground-founded floodlight positions outside the terraces; light heads face the field. */
export const MANUZZI_TOWERS = [-58, 62].flatMap((u) =>
  [-85, 84].map((v) => ({
    xy: manuzziPoint(u, v),
    head: 60.6,
    aim: manuzziPoint(u * 0.18, v * 0.23),
  })),
)

/** Sideline team shelters, opposite the Distinti. */
export const MANUZZI_DUGOUTS = [-15, 15].map((v) => ({ u: -34.04, v, half: 4.65, wide: 1.54 }))

/** Outline of a goal's net, open toward the pitch, in pitch coordinates. */
export const manuzziNet = (sign: number) =>
  [
    [-3.66, sign * MANUZZI_PITCH.halfLength],
    [-3.66, sign * (MANUZZI_PITCH.halfLength + 1.95)],
    [3.66, sign * (MANUZZI_PITCH.halfLength + 1.95)],
    [3.66, sign * MANUZZI_PITCH.halfLength],
  ] as const

/** Rear wall openings have an inset stop and jambs, the same as the modeled entrance bays. */
export const MANUZZI_RECESS = { jamb: 0.7, depth: 0.95, height: 3.1 }

/** Regular rear bays; the wall alongside the stair flight has no recesses opening onto it. */
export const manuzziBays = (stand: ManuzziStand) => {
  const { from, to } = stand
  const stair = manuzziStair(stand)
  return Array.from({ length: 12 }, (_, i) => {
    const a = from + (i * (to - from)) / 12,
      b = from + ((i + 1) * (to - from)) / 12
    return { a, b, entrance: i % 3 === 1 && (b < stair.start || a > stair.b) }
  })
}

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
