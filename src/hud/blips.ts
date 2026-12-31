/**
 * The maps' blips: the places a game map marks with a round icon (fuel, food and drink, shops,
 * banks, post offices, stations, pharmacies, landmarks and viewpoints), read from the map's OSM
 * points of interest, each drawn as a coloured disc with its own glyph, and the choice of which to
 * draw where they would crowd. The full map (`worldmap.ts`) and the minimap (`minimap.ts`) draw them.
 *
 * @module hud/blips
 */
import { css, PALETTE } from "../render/palette.ts"
import { MAP } from "../sim/map/index.ts"
import type { Box } from "./map-view.ts"

/** What a blip marks, most important first: where blips would crowd, the earlier kind is drawn. */
export const BLIP_KINDS = [
  "train",
  "fuel",
  "health",
  "bank",
  "post",
  "landmark",
  "view",
  "food",
  "shop",
] as const
/** What a blip marks. */
export type BlipKind = (typeof BLIP_KINDS)[number]

/** A blip: what it marks and where, map metres (x east, y north). */
export interface Blip {
  readonly kind: BlipKind
  readonly x: number
  readonly y: number
}

/** The OSM tags each kind marks (`Poi.kind`, `key=value`); a shop is any `shop=*` but a vacant one. */
const TAGS: Readonly<Record<Exclude<BlipKind, "shop">, ReadonlyArray<string>>> = {
  train: ["railway=station", "railway=halt"],
  fuel: ["amenity=fuel"],
  health: ["amenity=pharmacy", "amenity=hospital", "amenity=clinic", "amenity=doctors"],
  bank: ["amenity=bank", "amenity=atm"],
  post: ["amenity=post_office"],
  landmark: [
    "historic=castle",
    "historic=ruins",
    "historic=manor",
    "tourism=museum",
    "tourism=attraction",
  ],
  view: ["tourism=viewpoint"],
  food: [
    "amenity=restaurant",
    "amenity=bar",
    "amenity=cafe",
    "amenity=fast_food",
    "amenity=pub",
    "amenity=ice_cream",
  ],
}
const KIND_OF_TAG = new Map(
  Object.entries(TAGS).flatMap(([kind, tags]) => tags.map((tag) => [tag, kind as BlipKind])),
)

/**
 * The blip a point of interest of OSM kind `tag` makes, if any. A place OSM maps as an area comes
 * as `area:<kind>` (`extractPois`), so it makes its node's blip: a castle, manor, museum, attraction
 * or viewpoint keeps its `historic` or `tourism` value, an amenity its value, any shop but a vacant
 * one comes as `area:shop`, and ruins or an archaeological site as `area:ruins`.
 */
export const blipKindOf = (tag: string): BlipKind | undefined => {
  if (tag.startsWith("area:")) {
    const kind = tag.slice("area:".length)
    if (kind === "ruins") return "landmark"
    if (kind === "shop") return "shop"
    return (
      KIND_OF_TAG.get(`historic=${kind}`) ??
      KIND_OF_TAG.get(`tourism=${kind}`) ??
      KIND_OF_TAG.get(`amenity=${kind}`)
    )
  }
  return (
    KIND_OF_TAG.get(tag) ?? (tag.startsWith("shop=") && tag !== "shop=vacant" ? "shop" : undefined)
  )
}

/** The blips of `pois`, the most important kinds first (`BLIP_KINDS`), each kind in the pois' order. */
export const blipsOf = (
  pois: ReadonlyArray<{ readonly kind: string; readonly x: number; readonly y: number }>,
): Array<Blip> =>
  pois
    .flatMap((p) => {
      const kind = blipKindOf(p.kind)
      return kind === undefined ? [] : [{ kind, x: p.x, y: p.y }]
    })
    .sort((a, b) => BLIP_KINDS.indexOf(a.kind) - BLIP_KINDS.indexOf(b.kind))

/** The map's blips (its global points of interest), the most important first; made on first use. */
let mapBlips: ReadonlyArray<Blip> | undefined
/** The map's blips, the most important first. */
export const blips = (): ReadonlyArray<Blip> => (mapBlips ??= blipsOf(MAP.pois))

/**
 * Which of the blips at `points` (screen px, in the order to try them, the most important first) to
 * draw as discs of radius `r`: each that overlaps no box of `taken` (the names, the north arrow and
 * the scale bar) nor a blip drawn before it, its indices in order. A grid of cells `2r` wide holds the
 * blips drawn, so each is tested against its neighbours only.
 */
export const placeBlips = (
  points: ReadonlyArray<{ readonly x: number; readonly y: number }>,
  r: number,
  taken: ReadonlyArray<Box> = [],
): Array<number> => {
  const cell = 2 * r,
    grid = new Map<string, Array<{ readonly x: number; readonly y: number }>>()
  const out: Array<number> = []
  points.forEach((p, k) => {
    if (taken.some((b) => p.x + r > b.x0 && p.x - r < b.x1 && p.y + r > b.y0 && p.y - r < b.y1))
      return
    const ci = Math.floor(p.x / cell),
      cj = Math.floor(p.y / cell)
    for (let i = ci - 1; i <= ci + 1; i++)
      for (let j = cj - 1; j <= cj + 1; j++)
        for (const q of grid.get(`${i} ${j}`) ?? [])
          if (Math.hypot(q.x - p.x, q.y - p.y) < 2 * r) return
    const key = `${ci} ${cj}`
    grid.set(key, [...(grid.get(key) ?? []), p])
    out.push(k)
  })
  return out
}

/** A blip's look: its disc's colour and its glyph's, and the glyph, drawn in a unit box (−1 to 1, y down). */
interface Look {
  readonly disc: number
  readonly ink: number
  readonly glyph: (g: CanvasRenderingContext2D) => void
}

const line = (g: CanvasRenderingContext2D, ...pts: Array<number>) => {
  g.beginPath()
  g.moveTo(pts[0]!, pts[1]!)
  for (let k = 2; k + 1 < pts.length; k += 2) g.lineTo(pts[k]!, pts[k + 1]!)
  g.stroke()
}

/** Each kind's look: own glyphs on discs in the palette's colours, white on dark, dark on light. */
const LOOKS: Readonly<Record<BlipKind, Look>> = {
  // A train's front: its body, a window band and two lamps.
  train: {
    disc: PALETTE.rfiBlue,
    ink: PALETTE.marbleWhite,
    glyph: (g) => {
      g.beginPath()
      g.roundRect(-0.55, -0.7, 1.1, 1.25, 0.3)
      g.fill()
      g.fillStyle = css(PALETTE.rfiBlue)
      g.fillRect(-0.4, -0.5, 0.8, 0.4)
      g.beginPath()
      g.arc(-0.27, 0.25, 0.1, 0, 2 * Math.PI)
      g.arc(0.27, 0.25, 0.1, 0, 2 * Math.PI)
      g.fill()
      g.fillStyle = css(PALETTE.marbleWhite)
      line(g, -0.35, 0.6, -0.55, 0.85)
      line(g, 0.35, 0.6, 0.55, 0.85)
    },
  },
  // A fuel pump: its body, its window and the hose to the nozzle.
  fuel: {
    disc: PALETTE.signalRed,
    ink: PALETTE.marbleWhite,
    glyph: (g) => {
      g.fillRect(-0.6, -0.65, 0.75, 1.35)
      g.fillStyle = css(PALETTE.signalRed)
      g.fillRect(-0.45, -0.5, 0.45, 0.35)
      g.fillStyle = css(PALETTE.marbleWhite)
      line(g, 0.15, -0.35, 0.45, -0.35, 0.45, 0.35, 0.6, 0.35, 0.6, -0.5)
    },
  },
  // A cross, the pharmacy's sign.
  health: {
    disc: PALETTE.marbleWhite,
    ink: PALETTE.pharmacyGreen,
    glyph: (g) => {
      g.fillRect(-0.22, -0.7, 0.44, 1.4)
      g.fillRect(-0.7, -0.22, 1.4, 0.44)
    },
  },
  // The euro sign.
  bank: {
    disc: PALETTE.flagGreen,
    ink: PALETTE.marbleWhite,
    glyph: (g) => {
      g.beginPath()
      g.arc(0.1, 0, 0.6, 0.75, 2 * Math.PI - 0.75)
      g.stroke()
      line(g, -0.75, -0.15, 0.15, -0.15)
      line(g, -0.75, 0.2, 0.05, 0.2)
    },
  },
  // An envelope.
  post: {
    disc: PALETTE.dprYellow,
    ink: PALETTE.outline,
    glyph: (g) => {
      g.strokeRect(-0.7, -0.45, 1.4, 0.95)
      line(g, -0.7, -0.45, 0, 0.1, 0.7, -0.45)
    },
  },
  // A castle's tower: its battlements on a wall with a door.
  landmark: {
    disc: PALETTE.stoneBrown,
    ink: PALETTE.marbleWhite,
    glyph: (g) => {
      g.fillRect(-0.55, -0.35, 1.1, 1.05)
      for (const x of [-0.55, -0.1, 0.35]) g.fillRect(x, -0.7, 0.2, 0.4)
      g.fillStyle = css(PALETTE.stoneBrown)
      g.beginPath()
      g.arc(0, 0.7, 0.22, Math.PI, 0)
      g.fill()
    },
  },
  // An eye: a view.
  view: {
    disc: PALETTE.shutterGreen,
    ink: PALETTE.marbleWhite,
    glyph: (g) => {
      g.beginPath()
      g.moveTo(-0.8, 0)
      g.quadraticCurveTo(0, -0.75, 0.8, 0)
      g.quadraticCurveTo(0, 0.75, -0.8, 0)
      g.stroke()
      g.beginPath()
      g.arc(0, 0, 0.25, 0, 2 * Math.PI)
      g.fill()
    },
  },
  // A fork and a knife.
  food: {
    disc: PALETTE.flameOrange,
    ink: PALETTE.marbleWhite,
    glyph: (g) => {
      line(g, -0.35, -0.7, -0.35, 0.75)
      line(g, -0.6, -0.7, -0.6, -0.2, -0.1, -0.2, -0.1, -0.7)
      g.beginPath()
      g.moveTo(0.35, 0.75)
      g.lineTo(0.35, -0.7)
      g.quadraticCurveTo(0.75, -0.3, 0.55, 0.05)
      g.lineTo(0.35, 0.05)
      g.fill()
    },
  },
  // A shopping bag and its handle.
  shop: {
    disc: PALETTE.dprLime,
    ink: PALETTE.outline,
    glyph: (g) => {
      g.fillRect(-0.6, -0.25, 1.2, 0.95)
      g.beginPath()
      g.arc(0, -0.25, 0.32, Math.PI, 0)
      g.stroke()
    },
  },
}

/** Draws a blip of `kind` centred at (x, y), radius `r` px: a disc with a dark rim and its glyph. */
export const paintBlip = (
  g: CanvasRenderingContext2D,
  kind: BlipKind,
  x: number,
  y: number,
  r: number,
): void => {
  const look = LOOKS[kind]
  g.save()
  g.beginPath()
  g.arc(x, y, r, 0, 2 * Math.PI)
  g.fillStyle = css(look.disc)
  g.fill()
  g.lineWidth = Math.max(1, r / 6)
  g.strokeStyle = css(PALETTE.outline)
  g.stroke()
  const s = r * 0.58
  g.translate(x, y)
  g.scale(s, s)
  g.fillStyle = g.strokeStyle = css(look.ink)
  g.lineWidth = 0.22
  g.lineCap = "round"
  g.lineJoin = "round"
  look.glyph(g)
  g.restore()
}

/** Each kind's name in the full map's legend: Italian, as the HUD speaks, with the English after it. */
export const BLIP_NAMES: Readonly<Record<BlipKind, readonly [string, string]>> = {
  train: ["Stazione", "station"],
  fuel: ["Benzina", "fuel"],
  health: ["Farmacia", "pharmacy"],
  bank: ["Banca", "bank"],
  post: ["Posta", "post"],
  landmark: ["Monumento", "landmark"],
  view: ["Panorama", "view"],
  food: ["Mangiare e bere", "food"],
  shop: ["Negozi", "shops"],
}
