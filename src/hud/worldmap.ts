/**
 * The full map (M or a tap on the minimap; Esc or a tap closes it): the whole play area north-up
 * over the screen, the build's overview of it (src/tools/overview.ts, downloaded when the map first
 * opens, its small copy first) scaled to fit, with the frame, the cities, towns, villages and hamlets named, the scale
 * bar and the player as an arrow painted afresh at screen resolution over it. The wheel or a pinch zooms it and a drag
 * pans it (`map-view.ts`). While it is open the host stops ticking the simulation and drawing the
 * world (`main.ts`).
 *
 * @module hud/worldmap
 */
import { type MapId, mapForSearch } from "../maps.ts"
import { css, PALETTE } from "../render/palette.ts"
import { districtAt, inPlay, MAP } from "../sim/map/index.ts"
import { fetchFile } from "../stream.ts"
import { BLIP_KINDS, BLIP_NAMES, type BlipKind, blips, paintBlip, placeBlips } from "./blips.ts"
import { placeLabels } from "./labels.ts"
import { makeMapDetail } from "./map-detail.ts"
import { NAME_FONT, nameWidth } from "./map-font.ts"
import {
  type Box,
  type Fit,
  fitMap,
  mapGestures,
  mapPointAt,
  panView,
  wholeMap,
  zoomView,
} from "./map-view.ts"
import { paintArrow } from "./minimap.ts"
import { overviewPicture, SMALL_OVERVIEWS } from "./overview-bitmap.ts"
import { element } from "./title.ts"

/**
 * A named place: `rank` is its kind's place in RANKS, the order labels are placed in; cities,
 * towns and villages are `major` (big labels), hamlets and peaks are not.
 */
export interface Place {
  readonly name: string
  readonly x: number
  readonly y: number
  readonly rank: number
  readonly major: boolean
}

/**
 * The zooms, px/m, from which the full map shows the middle tier (villages, the places the user
 * asked for, and the services' and sights' blips: 1 km 30 px) and the close one (hamlets, peaks,
 * food and drink, and shops: 1 km 80 px). As on a game's map, zoomed out it names the towns alone
 * and the detail comes with the zoom (the user's choice, 2026-12-31). Set in px/m, not in times
 * the fit, so every screen is as crowded at a zoom: fitted on 1280 × 720 (0.012 px/m), the middle
 * tier shows from about 2.5 times the fit and the close one from about 6.7.
 */
const MIDDLE = 0.03,
  CLOSE = 0.08

/**
 * The kinds of place the full map names, in the order their labels are placed, each with its
 * label's look: the name's size, the room kept round its point, px, and its colour, and the zoom it
 * is named from (`from`, px/m). As on a game's map, a name stands on its place with no dot, white
 * with a dark outline in a condensed bold face (`NAME_FONT`), larger as the place matters more:
 * cities and towns, then villages, then hamlets, and the peaks in pale stone.
 */
const RANKS = [
  { kind: "place=city", size: 18, point: 6, hex: PALETTE.marbleWhite, from: 0 },
  { kind: "place=town", size: 18, point: 6, hex: PALETTE.marbleWhite, from: 0 },
  { kind: "place=village", size: 15, point: 6, hex: PALETTE.marbleWhite, from: MIDDLE },
  { kind: "place=hamlet", size: 12, point: 4, hex: PALETTE.marbleWhite, from: CLOSE },
  { kind: "natural=peak", size: 12, point: 4, hex: PALETTE.limestone, from: CLOSE },
] as const
const rankOf = (kind: string) => RANKS.findIndex((r) => r.kind === kind)
/** The village's rank (the first after cities and towns) and the hamlet's (the first not a major). */
const VILLAGE = rankOf("place=village"),
  HAMLET = rankOf("place=hamlet")

/**
 * The places the user asked the full map to name. The hamlets and peaks among them are placed with
 * the towns and the villages (as majors, `placeLabels`), ranked between the towns and the villages,
 * and may take the corners round their dots as a village's name does, so a map crowded by a taller
 * box still names them (the user's choice on issue #21).
 */
export const ASKED: ReadonlySet<string> = new Set([
  "Monzone",
  "Equi Terme",
  "Gragnola",
  "Colognola",
  "Campiglione",
  "Viano",
  "Vinca",
  "Ugliancaldo",
  "Tenerano",
  "Monte Sagro",
  "Pizzo d'Uccello",
])

const isPlace = (kind: string) =>
  kind === "place=city" ||
  kind === "place=town" ||
  kind === "place=village" ||
  kind === "place=hamlet"
const place = (
  name: string,
  p: { readonly x: number; readonly y: number; readonly kind: string },
): Place => {
  const rank = rankOf(p.kind)
  return { name, x: p.x, y: p.y, rank, major: rank < HAMLET }
}

/**
 * The cities, towns, villages and hamlets OSM names inside the map (its `place=*` POIs; localities
 * left out), then the peaks the HUD names (inside a landmark district of the same name: Sarzana's Monte
 * Grosso, not Fivizzano's, one of five peaks of that name, issue #20), once per place: two of one
 * name within SAME_PLACE are one (OSM has two Argigliano nodes, 198 m apart, and two Monte Borla
 * summits), farther apart two (Sarzana's village Castello and Bagnone's hamlet, 21.1 km apart, since
 * issue #22: once per name, the hamlet's lower OSM id had taken the village's label; Comano's hamlet
 * Castello, 11.4 km east of Bagnone's, since issue #23).
 */
/** How far apart two places of one name may lie and be one, m. */
const SAME_PLACE = 1000

export const PLACES: ReadonlyArray<Place> = [
  ...MAP.pois.flatMap((p) => (p.name !== undefined && isPlace(p.kind) ? [place(p.name, p)] : [])),
  ...MAP.pois.flatMap((p) =>
    p.name !== undefined &&
    p.kind === "natural=peak" &&
    MAP.districts.some((d) => d.name === p.name && Math.hypot(p.x - d.x, p.y - d.y) <= d.r)
      ? [place(p.name, p)]
      : [],
  ),
].filter((p, i, all) =>
  all.every((q, k) => k >= i || q.name !== p.name || Math.hypot(q.x - p.x, q.y - p.y) > SAME_PLACE),
)

const PAD = 2 // px around a label's box

/** The most zoom, px/m (1 km 2000 px): a street and its houses across a good part of the screen. */
const MAX_SCALE = 2
/** How long the player marker shows, then hides, ms. */
const BLINK = 500
/** How long the map holds still before its detail is painted again for where it stands, ms. */
const SETTLE = 120

/** Where the north arrow stands over a map fitted as `fit`: by its frame's top-right corner. */
const northOf = ({ frame }: Fit) => ({ x: frame.x1 - 20, y: frame.y0 + 12 })

/** A blip's radius on the full map, px. */
const BLIP_R = 8
/** The zoom each kind's blips show from on the full map, px/m: the stations always. */
const BLIP_FROM: Readonly<Record<BlipKind, number>> = {
  train: 0,
  fuel: MIDDLE,
  health: MIDDLE,
  bank: MIDDLE,
  post: MIDDLE,
  landmark: MIDDLE,
  view: MIDDLE,
  food: CLOSE,
  shop: CLOSE,
}
/** The legend's rows: each kind's blip and its names, `LEGEND_ROW` px apart. */
const LEGEND_ROW = 24
/** How wide the legend is, px: drawn only where the left margin holds it. */
const LEGEND_WIDTH = 150

/**
 * Draws `text` at (x, y) in the current font, outlined in the outline colour and filled in `hex`,
 * no wider than `width`, as `nameWidth` measured it: drawn in a fallback face (the names' own not
 * yet in, or failed), a name is squeezed into the room it was placed in rather than crossing
 * another's. A hair over `width` keeps the names' own face from being squeezed by rounding.
 */
export const outlined = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  hex: number,
) => {
  ctx.strokeStyle = css(PALETTE.outline)
  ctx.strokeText(text, x, y, width + 0.5)
  ctx.fillStyle = css(hex)
  ctx.fillText(text, x, y, width + 0.5)
}

/**
 * The blips' legend, a game map's key: each kind's blip with its Italian name and its English one
 * smaller, from the top of the frame down the left margin, if the margin is `LEGEND_WIDTH` wide (a
 * phone's is not).
 */
const paintLegend = (ctx: CanvasRenderingContext2D, { frame }: Fit) => {
  if (frame.x0 < LEGEND_WIDTH + 24) return
  const x = frame.x0 - LEGEND_WIDTH - 16
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  BLIP_KINDS.forEach((kind, k) => {
    const y = frame.y0 + BLIP_R + k * LEGEND_ROW,
      [it, en] = BLIP_NAMES[kind]
    paintBlip(ctx, kind, x + BLIP_R, y, BLIP_R)
    ctx.lineWidth = 4
    ctx.font = `700 15px ${NAME_FONT}`
    outlined(ctx, it, x + 2 * BLIP_R + 8, y, nameWidth(it, 15), PALETTE.marbleWhite)
    const after = x + 2 * BLIP_R + 8 + nameWidth(it, 15) + 5
    ctx.font = `700 12px ${NAME_FONT}`
    outlined(ctx, en, after, y + 1, nameWidth(en, 12), PALETTE.stoneLight)
  })
}

/** The scale bar's lengths, m, longest first: the first no longer than BAR_MOST px is drawn. */
const BAR_METRES = [1000, 500, 200, 100, 50] as const
const BAR_MOST = 160

/**
 * Where the scale bar starts under a map fitted as `fit` (below its frame's bottom-left corner),
 * its length in px and its label: 1 km, or as zoomed in the longest of 500, 200, 100 and 50 m no
 * longer than BAR_MOST px.
 */
const barOf = (fit: Fit) => {
  const metres = BAR_METRES.find((m) => m * fit.scale <= BAR_MOST) ?? BAR_METRES.at(-1)!
  return {
    x: fit.frame.x0,
    y: fit.frame.y1 + 12,
    length: metres * fit.scale,
    text: metres === 1000 ? "1 km" : `${metres} m`,
  }
}

/**
 * What no name or blip may cover over a map fitted as `fit`: the north arrow, and the scale bar with
 * its end ticks and its length after it (a name below a place near the bottom edge can reach down
 * into the bar's margin).
 */
const fixedOf = (fit: Fit): Array<Box> => {
  const n = northOf(fit),
    bar = barOf(fit)
  return [
    { x0: n.x - 6, x1: n.x + 6, y0: n.y - 9, y1: n.y + 14 },
    {
      x0: bar.x,
      x1: bar.x + bar.length + 8 + nameWidth(bar.text, 16),
      y0: bar.y - 5,
      y1: bar.y + 9,
    },
  ]
}

/** A place's name as the full map paints it: the place's point on screen, and the name in `box`. */
interface MapLabel {
  readonly place: Place
  readonly name: string
  readonly look: (typeof RANKS)[number]
  readonly x: number
  readonly y: number
  readonly box: Box
}

/**
 * The place names the full map paints over the map fitted as `fit`, measured in the names' font
 * (`nameWidth`): each place whose point is on the frame (the part of the map on screen), at its
 * kind's zoom or closer (`from`; a place the user asked for from the middle tier's, the player's
 * place at any zoom), named centred on it, else above it, below it, right or left of it, else (a city, town or village)
 * above or below it to the right or the left; one with no side free is left out (`placeLabels`).
 * No dot is drawn, but each place keeps the room round its point (`point`) as the dot took: a name
 * may stand on its own place, never on another's, which would read as that place's. The place named `first` (the player's district, as the header names it) is
 * named with the cities, towns and villages and before them when not all fit, so a crowded map still
 * names the place the player is in. Every name slides across to stay inside the frame; when that
 * leaves out a city, town, village or the player's place and the whole map is narrower than the room
 * within the margins, those names may slide out to the room's sides instead, if that leaves out
 * fewer of them, as on Sarzana's plain by the frame's west edge at 1280 × 720.
 */
export const mapLabels = (fit: Fit, first?: string): Array<MapLabel> => {
  const { bounds } = MAP,
    { frame, room } = fit
  /** The labels of the places on the frame, the majors' names slid across inside `across`. */
  const labelsWithin = (across: Box) =>
    PLACES.flatMap((p) => {
      const x = fit.ox + (p.x - bounds.minX) * fit.scale,
        y = fit.oy + (bounds.maxY - p.y) * fit.scale
      if (x < frame.x0 || x > frame.x1 || y < frame.y0 || y > frame.y1) return []
      const from = RANKS[p.rank]!.from
      if (p.name !== first && fit.scale < (ASKED.has(p.name) ? Math.min(from, MIDDLE) : from))
        return []
      const look = RANKS[p.rank]!,
        major = p.major || p.name === first,
        { x0, x1 } = major ? across : frame
      const w = nameWidth(p.name, look.size),
        h = look.size,
        d = look.point
      // The name's box centred at (x, y), slid across to stay between x0 and x1: a slid box takes
      // the edge itself, as a centre taken back off it can land a hair outside (Ara del Cerro's,
      // by the frame's west edge, 5.7e-14 px at 1920 × 1080).
      const box = (cx: number, cy: number): Box => {
        const across = w + 2 * PAD,
          left = Math.max(x0, cx - across / 2),
          [bx0, bx1] = left + across > x1 ? [x1 - across, x1] : [left, left + across]
        return { x0: bx0, x1: bx1, y0: cy - h / 2 - PAD, y1: cy + h / 2 + PAD }
      }
      const above = y - d - h / 2,
        below = y + d + h / 2,
        right = x + d + w / 2,
        left = x - d - w / 2
      return [
        {
          place: p,
          name: p.name,
          look,
          x,
          y,
          rank: p.name === first ? -1 : !p.major && ASKED.has(p.name) ? VILLAGE - 0.5 : p.rank,
          major: major || ASKED.has(p.name),
          first: p.name === first || p.rank < VILLAGE,
          dot: { x0: x - d / 2, x1: x + d / 2, y0: y - d / 2, y1: y + d / 2 },
          onDot: 0,
          // A town's or a village's name, and an asked place's, may also take the corners round its
          // point, which the dense villages of the plains need to be named together. Another hamlet's
          // or peak's keeps the four sides: with the corners too, more hamlets are named, but round
          // Monzone they take each other's room, and Campiglione, which the user asked for, was left
          // out at 1920 × 1080.
          sides: [
            box(x, y),
            box(x, above),
            box(x, below),
            box(right, y),
            box(left, y),
            ...(p.major || ASKED.has(p.name)
              ? [box(right, above), box(left, above), box(right, below), box(left, below)]
              : []),
          ],
        },
      ]
    })
  const fixed = fixedOf(fit)
  const named = (across: Box) => {
    const labels = labelsWithin(across)
    return { labels, placed: placeLabels(labels, fixed) }
  }
  const majorsLeft = ({ labels, placed }: ReturnType<typeof named>) =>
    labels.filter((l, i) => l.major && placed[i] === undefined).length
  let { labels, placed } = named(frame)
  if (majorsLeft({ labels, placed }) > 0 && (frame.x0 > room.x0 || frame.x1 < room.x1)) {
    const wide = named(room)
    if (majorsLeft(wide) < majorsLeft({ labels, placed })) ({ labels, placed } = wide)
  }
  return labels.flatMap(({ place, name, look, x, y, sides }, i) => {
    const side = placed[i]
    return side === undefined ? [] : [{ place, name, look, x, y, box: sides[side]! }]
  })
}

/**
 * Binds the full map to its markup (#hud-map). `show` paints it for the player at (x, y) heading
 * `angle` (radians CCW from east), over the overview and, zoomed in, the tiles' detail of `map` (the
 * page's map, `src/maps.ts`).
 */
export const makeWorldMap = (
  document: Document,
  map: {
    readonly id: MapId
    readonly overview: URL
    readonly tileUrl: (key: string) => URL
  } = mapForSearch(document.defaultView!.location.search),
) => {
  const root = element(document, "hud-map"),
    here = element(document, "hud-map-here")
  const window = document.defaultView!
  // The player marker has its own canvas over the map, so it blinks without repainting it: by a timer, twice a
  // second (hud.css hides it), as a CSS animation makes the page draw every frame of the screen.
  const canvas = document.createElement("canvas"),
    marker = document.createElement("canvas")
  marker.className = "marker"
  root.prepend(canvas, marker)
  const ctx = canvas.getContext("2d"),
    mark = marker.getContext("2d")
  let player = { x: Number.NaN, y: Number.NaN, angle: 0 },
    /** The player's district, which the header names and whose place is labelled first; "" with no position. */
    district = "",
    /** How the map is zoomed and panned: the whole map at each opening. */
    view = wholeMap(MAP.bounds),
    /** The repaint `schedule` asked for, until its frame comes. */
    pending = 0,
    /** The detail's painting `refine` waits to make, until the map holds still. */
    settling: ReturnType<typeof setTimeout> | undefined,
    /** The marker's blinking, while the map is open. */
    blinking: ReturnType<typeof setInterval> | undefined

  // The dialog's own box, not the window's: a phone held upright lays the page out sideways (hud.css).
  const screen = () => ({ bounds: MAP.bounds, width: root.clientWidth, height: root.clientHeight })
  /** The most zoom: MAX_SCALE, as a zoom of the whole map. */
  const most = (): number => MAX_SCALE / fitMap(screen()).scale

  const paint = () => {
    if (ctx === null || mark === null) return
    const s = screen(),
      { width, height } = s,
      dpr = window.devicePixelRatio
    for (const [c, g] of [
      [canvas, ctx],
      [marker, mark],
    ] as const) {
      // Sized only when the box or the pixel ratio changed: a drag repaints every frame.
      const w = Math.round(width * dpr),
        h = Math.round(height * dpr)
      if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h]
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, width, height)
    }
    const { bounds } = MAP
    const fit = fitMap(s, view),
      { frame } = fit
    const px = (x: number) => fit.ox + (x - bounds.minX) * fit.scale,
      py = (y: number) => fit.oy + (bounds.maxY - y) * fit.scale
    // The overview spans the bounds exactly: the part of it under the frame is drawn there,
    // smoothed, as it is drawn smaller than it is (zoomed in, larger: the detail then covers it).
    const image = overviewMap.at((bounds.maxX - bounds.minX) * fit.scale * dpr)
    if (image !== undefined) {
      const ix = image.width / ((bounds.maxX - bounds.minX) * fit.scale),
        iy = image.height / ((bounds.maxY - bounds.minY) * fit.scale)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = "high"
      ctx.drawImage(
        image,
        (frame.x0 - fit.ox) * ix,
        (frame.y0 - fit.oy) * iy,
        (frame.x1 - frame.x0) * ix,
        (frame.y1 - frame.y0) * iy,
        frame.x0,
        frame.y0,
        frame.x1 - frame.x0,
        frame.y1 - frame.y0,
      )
    }
    detail.draw(ctx, fit, width, height)
    // The frame's corners and the labels' outlines are round, as the map's lines are.
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    ctx.lineWidth = 2
    ctx.strokeStyle = css(PALETTE.marbleWhite)
    ctx.strokeRect(frame.x0 - 1, frame.y0 - 1, frame.x1 - frame.x0 + 2, frame.y1 - frame.y0 + 2)

    // Place names, on their places; names that would collide are left out. Kerning off, so a name
    // is as wide as `nameWidth` measures it.
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fontKerning = "none"
    const labels = mapLabels(fit, district)
    for (const l of labels) {
      // The name is centred in its box.
      const x = (l.box.x0 + l.box.x1) / 2,
        y = (l.box.y0 + l.box.y1) / 2
      ctx.font = `700 ${l.look.size}px ${NAME_FONT}`
      ctx.lineWidth = 4
      outlined(ctx, l.name, x, y, l.box.x1 - l.box.x0 - 2 * PAD, l.look.hex)
    }

    // The blips, round icons on the places a game map marks, where they crowd no name, the north
    // arrow, the scale bar or each other, the most important kinds first; then their legend, in the left margin where it fits.
    const shown = blips().flatMap((b) => {
      const x = px(b.x),
        y = py(b.y)
      return fit.scale >= BLIP_FROM[b.kind] &&
        x >= frame.x0 &&
        x <= frame.x1 &&
        y >= frame.y0 &&
        y <= frame.y1
        ? [{ ...b, x, y }]
        : []
    })
    for (const k of placeBlips(shown, BLIP_R, [...labels.map((l) => l.box), ...fixedOf(fit)]))
      paintBlip(ctx, shown[k]!.kind, shown[k]!.x, shown[k]!.y, BLIP_R)
    paintLegend(ctx, fit)

    // North arrow (top right of the map) and a 1 km scale bar (bottom left).
    const { x: nx, y: ny } = northOf(fit)
    ctx.font = `700 16px ${NAME_FONT}`
    ctx.textAlign = "center" // the legend, painted just before, leaves it left
    ctx.textBaseline = "top"
    ctx.lineWidth = 3
    ctx.strokeText("N", nx, ny)
    ctx.fillStyle = css(PALETTE.marbleWhite)
    ctx.fillText("N", nx, ny)
    ctx.beginPath()
    ctx.moveTo(nx, ny - 8)
    ctx.lineTo(nx - 5, ny - 1)
    ctx.lineTo(nx + 5, ny - 1)
    ctx.closePath()
    ctx.fill()
    const { x: bx, y: by, length: bar, text: barText } = barOf(fit)
    ctx.fillStyle = css(PALETTE.marbleWhite)
    ctx.fillRect(bx, by, bar, 3)
    ctx.fillRect(bx, by - 4, 2, 11)
    ctx.fillRect(bx + bar - 2, by - 4, 2, 11)
    ctx.textAlign = "left"
    ctx.fillText(barText, bx + bar + 8, by - 5, nameWidth(barText, 16) + 0.5)

    // The player, on the blinking canvas above everything, in red: no label is red, so it never
    // melts into a village name. Zoomed away from them, it is not drawn.
    const mx = px(player.x),
      my = py(player.y)
    if (mx >= frame.x0 && mx <= frame.x1 && my >= frame.y0 && my <= frame.y1) {
      mark.translate(Math.round(mx), Math.round(my))
      mark.beginPath()
      mark.arc(0, 0, 13, 0, 2 * Math.PI)
      mark.lineWidth = 5
      mark.strokeStyle = css(PALETTE.outline)
      mark.stroke()
      mark.lineWidth = 2
      mark.strokeStyle = css(PALETTE.signalRed)
      mark.stroke()
      mark.rotate(-player.angle)
      paintArrow(mark, 18, PALETTE.signalRed)
    }
  }
  const fileAt = (url: URL) => async () => (await fetchFile(url)).blob()
  const overviewMap = overviewPicture(
    { small: fileAt(SMALL_OVERVIEWS[map.id]), full: fileAt(map.overview) },
    (file) => createImageBitmap(file),
    paint,
  )
  /** Paints the detail for where the map stands, then the map. */
  const settle = () => {
    settling = undefined
    if (root.hidden) return
    const s = screen()
    detail.paint(fitMap(s, view), s.width, s.height, window.devicePixelRatio)
    paint()
  }
  /** Paints the detail again once the map has held still for SETTLE ms (a tile came, or a gesture moved it). */
  const refine = () => {
    clearTimeout(settling)
    settling = setTimeout(settle, SETTLE)
  }
  const detail = makeMapDetail(document, map.tileUrl, refine)
  const onResize = () => {
    paint()
    refine()
  }
  /** Repaints at the next frame, once however many gestures come before it, and the detail once they stop. */
  const schedule = () => {
    pending ||= window.requestAnimationFrame(() => {
      pending = 0
      if (!root.hidden) paint()
    })
    refine()
  }
  const pan = (dx: number, dy: number): void => {
    view = panView(screen(), view, dx, dy)
    schedule()
  }
  const zoom = (factor: number, sx: number, sy: number): void => {
    view = zoomView(screen(), view, factor, sx, sy, most())
    schedule()
  }
  const onMap = (target: EventTarget | null) => target === canvas || target === marker
  const gestures = mapGestures(root, canvas, onMap, { pan, zoom })

  return {
    get open(): boolean {
      return !root.hidden
    },
    /** Opens the map for the player at (x, y) heading `angle`, the whole of it in view, or repaints it as zoomed when it is open. */
    show: (x: number, y: number, angle: number): void => {
      player = { x, y, angle }
      district = here.textContent = Number.isFinite(x) ? districtAt(x, y).name : ""
      if (root.hidden) {
        view = wholeMap(MAP.bounds)
        blinking = setInterval(() => marker.classList.toggle("off"), BLINK)
      }
      root.hidden = false
      root.focus({ preventScroll: true }) // the dialog takes focus, so screen readers announce it
      settle()
      overviewMap.want()
      // The names' face (hud.css) downloads at its first use: painted before it came, the names
      // showed in the fallback face, so the map is painted again once it is in.
      document.fonts?.load(`700 16px ${NAME_FONT}`).then(schedule, () => {})
      window.addEventListener("resize", onResize)
    },
    /**
     * The play-area point (x east, y north) a click on the map lands on, as zoomed, or undefined
     * off it: in the header, the margins or outside the outline. The click's offset is in the dialog's own
     * box, which both canvases fill (the blinking marker lets clicks through while it is off), so a
     * phone held upright (laid out sideways) reads true.
     */
    pointAt: (event: MouseEvent): { readonly x: number; readonly y: number } | undefined => {
      if (event.target !== canvas && event.target !== marker) return undefined
      const at = mapPointAt(MAP.bounds, fitMap(screen(), view), event.offsetX, event.offsetY)
      return at !== undefined && inPlay(at.x, at.y) ? at : undefined
    },
    /** Whether the click now heard ends a drag or a pinch of the map, rather than a tap. */
    dragged: gestures.dragged,
    /** Slides the map (dx, dy) px across the screen. */
    pan,
    /** Zooms the map `factor` times about the middle of the screen. */
    zoom: (factor: number): void => {
      const { width, height } = screen()
      zoom(factor, width / 2, height / 2)
    },
    hide: (): void => {
      root.hidden = true
      clearTimeout(settling)
      clearInterval(blinking)
      marker.classList.remove("off")
      overviewMap.release()
      detail.release()
      window.removeEventListener("resize", onResize)
    },
  }
}
