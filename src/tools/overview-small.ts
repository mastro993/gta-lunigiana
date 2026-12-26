// The full map's small overview: a built map's overview (overview.ts) half as large
// each way and in at most `COLOURS` colours, a tenth of its bytes, which the full map
// (src/hud/worldmap.ts) shows while the overview itself downloads, and in place of it on a screen
// that could not show the difference. vite-overview.ts makes it when
// the page is built or the dev server is asked for it, so it is no part of the map: a map build
// neither writes it nor reads this file, which stays out of png.ts and overview.ts as those are map
// inputs. With + − × ÷ alone, as the overview is painted, so every machine makes the same pixels.
import { crc32, deflateSync } from "node:zlib"

import { pngData } from "./png.ts"

/**
 * Overview pixels averaged into one of the small overview's, each way. At 2, a map 600 to 1320 px
 * tall comes out as from the overview, but for the palette; at 4, 277 kB, it is softer (28 to 35 dB).
 */
const SHRINK = 2
/**
 * The small overview's colours, at most: Lunigiana's takes 777 kB, 43 to 48 dB from the overview on
 * a map 600 to 1320 px tall (docs/map.md, "The small overview").
 */
const COLOURS = 64

/** The straight RGBA pixels of an 8-bit RGBA PNG (`pngData`), its rows' filters undone. */
const pixelsOf = ({ width, height, data }: ReturnType<typeof pngData>): Uint8Array => {
  const stride = 4 * width,
    out = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = data[y * (stride + 1)]!,
      row = y * stride
    for (let k = 0; k < stride; k++) {
      const a = k < 4 ? 0 : out[row + k - 4]!,
        b = y === 0 ? 0 : out[row - stride + k]!,
        c = k < 4 || y === 0 ? 0 : out[row - stride + k - 4]!
      let predicted = 0
      if (filter === 1) predicted = a
      else if (filter === 2) predicted = b
      else if (filter === 3) predicted = (a + b) >> 1
      else if (filter === 4) {
        const pa = Math.abs(b - c),
          pb = Math.abs(a - c),
          pc = Math.abs(a + b - 2 * c)
        predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      out[row + k] = data[y * (stride + 1) + 1 + k]! + predicted
    }
  }
  return out
}

/** A picture of whole colours: 0xRRGGBB a pixel, row by row, top first, or `CLEAR`. */
interface Picture {
  readonly width: number
  readonly height: number
  readonly colours: Int32Array
}
const CLEAR = -1

/** The PNG `file` `SHRINK` times smaller each way: each pixel the mean colour of those it stands for, clear where they are mostly clear. */
const shrunk = (file: Uint8Array): Picture => {
  const png = pngData(file),
    from = pixelsOf(png)
  const width = Math.round(png.width / SHRINK),
    height = Math.round(png.height / SHRINK)
  /** Per small pixel: its reds, greens and blues, each weighted by its pixel's alpha, the alphas and the count. */
  const sums = new Float64Array(5 * width * height)
  for (let y = 0; y < png.height; y++)
    for (let x = 0; x < png.width; x++) {
      const i = 4 * (y * png.width + x),
        alpha = from[i + 3]!
      // By the pixel's middle, so the small picture spans the same ground when a side is no multiple of SHRINK.
      const u = Math.floor(((x + 0.5) * width) / png.width),
        v = Math.floor(((y + 0.5) * height) / png.height),
        k = 5 * (v * width + u)
      for (let c = 0; c < 3; c++) sums[k + c]! += from[i + c]! * alpha
      sums[k + 3]! += alpha
      sums[k + 4]!++
    }
  const colours = new Int32Array(width * height).fill(CLEAR)
  for (let k = 0; k < colours.length; k++) {
    const [r, g, b, alpha, count] = sums.subarray(5 * k, 5 * k + 5) as unknown as number[]
    if (alpha! / count! < 128) continue
    const mean = (sum: number) => Math.round(sum / alpha!)
    colours[k] = (mean(r!) << 16) | (mean(g!) << 8) | mean(b!)
  }
  return { width, height, colours }
}

const channel = (colour: number, c: number): number => (colour >> (16 - 8 * c)) & 255

/**
 * At most `COLOURS` colours for those of `picture` (median cut): all of them in one box, then the box
 * that errs most cut in two at its mean along the channel it errs most in, again and again.
 * Returns each box's mean colour, and the box each colour is in.
 */
const palette = (picture: Picture) => {
  const count = new Map<number, number>()
  for (const colour of picture.colours)
    if (colour !== CLEAR) count.set(colour, (count.get(colour) ?? 0) + 1)
  const boxOf = (colours: ReadonlyArray<number>) => {
    let pixels = 0
    for (const colour of colours) pixels += count.get(colour)!
    const means = [0, 1, 2].map((c) => {
      let sum = 0
      for (const colour of colours) sum += channel(colour, c) * count.get(colour)!
      return sum / pixels
    })
    const errors = means.map((mean, c) => {
      let sum = 0
      for (const colour of colours) sum += (channel(colour, c) - mean) ** 2 * count.get(colour)!
      return sum
    })
    const error = Math.max(...errors)
    return { colours, means, error, widest: errors.indexOf(error) }
  }
  const boxes = [boxOf([...count.keys()].sort((a, b) => a - b))]
  while (boxes.length < COLOURS) {
    const worst = boxes.reduce((a, b) => (b.error > a.error ? b : a))
    if (!(worst.error > 0)) break
    const { colours, means, widest } = worst
    const low = (colour: number) => channel(colour, widest) <= means[widest]!
    boxes.splice(
      boxes.indexOf(worst),
      1,
      boxOf(colours.filter(low)),
      boxOf(colours.filter((colour) => !low(colour))),
    )
  }
  return {
    means: boxes.map(({ means }) => means.map((mean) => Math.round(mean))),
    box: new Map(boxes.flatMap(({ colours }, i) => colours.map((colour) => [colour, i] as const))),
  }
}

const chunk = (type: string, data: Uint8Array): Buffer => {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]),
    length = Buffer.alloc(4),
    crc = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  crc.writeUInt32BE(crc32(body) >>> 0)
  return Buffer.concat([length, body, crc])
}

/** The small overview of the overview `file`, as a PNG with a palette, its first colour clear. */
export const smallOverview = (file: Uint8Array): Buffer => {
  const picture = shrunk(file),
    { means, box } = palette(picture)
  const { width, height, colours } = picture
  const rows = Buffer.alloc((width + 1) * height) // each row after its filter byte, 0: none
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const colour = colours[y * width + x]!
      if (colour !== CLEAR) rows[y * (width + 1) + 1 + x] = 1 + box.get(colour)!
    }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 3], 8) // 8 bits a pixel, each a colour of the palette
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("PLTE", Uint8Array.from([0, 0, 0, ...means.flat()])),
    chunk("tRNS", Uint8Array.of(0)),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ])
}
