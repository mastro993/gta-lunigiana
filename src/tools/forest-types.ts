// The forest types of the map's woods: Regione Liguria's Tipi Forestali (data/raw/lig/<part>/
// tipi.json.gz, ed. 2025, 1:10 000, and tipi-2010.json.gz, ed. 2010, 1:25 000, written by
// fetch-lig.ts, EPSG:25832), each code as the type the tiles hold (`FOREST_TYPES`), rasterised on the
// land cover's 4 m cells. The 2025 edition maps every wood but those in the rivers' beds, which its
// land use (511x) takes whole, trees and all, and its typology leaves without a type: there alone the
// 2010 edition's types stand (the lower Magra's poplars). Its shrublands (AM, CP, MM) are no woods:
// `fetch-lig` leaves them out.
import { fillPolygon, type PixelBlock } from "../sim/collide.ts"
import { FOREST_TYPES, type ForestType } from "../sim/map/forest-types.ts"
import type { MonzoneMap } from "../sim/map/index.ts"
import { anchorOf } from "../sim/map/kinds.ts"
import { ringBox } from "./geometry.ts"
import type { Rect } from "./region.ts"
import type { LocalPolygon } from "./ucs.ts"

/**
 * The type each code of the survey's typology becomes: its category's (the two letters; the species
 * that holds half the canopy or more), or the one with a second tree where the code's variant ("var
 * con …", a species of 25 to 50% of the canopy) names one the category's own mix lacks. In the
 * order of the typology; "st" is a subtype, by its site.
 */
const TYPES: Readonly<Record<string, ForestType>> = {
  LE10X: "holm-oak", // lecceta xerofila
  LE10A: "holm-oak-pine", // var con pino d'Aleppo e/o pino marittimo
  LE11B: "holm-oak-pine", // st dei substrati silicatici var con pino marittimo
  LE20X: "holm-oak", // lecceta mesoxerofila
  LE20A: "holm-oak-broadleaf", // var con carpino nero
  LE20B: "holm-oak-broadleaf", // var con castagno
  LE20C: "holm-oak", // var con roverella, drawn as the holm-oak wood is, its downy oak at 2%
  PC10X: "pine", // pineta costiera di pino d'Aleppo
  PC10A: "pine-oak", // var con leccio
  PC20X: "pine", // pineta interna su ofioliti di pino marittimo
  PC20C: "pine-chestnut", // var con castagno
  PC30X: "pine", // pineta costiera di pino marittimo
  PC30A: "pine-oak", // var con leccio
  PC31X: "pine", // st mesoxerofilo
  PC31A: "pine-chestnut", // st mesoxerofilo var con castagno
  OS20X: "hornbeam", // ostrieto termofilo
  OS20A: "hornbeam-oak", // var con leccio, drawn as the other variants are, with deciduous oaks
  OS20B: "hornbeam", // var con castagno, drawn as the hornbeam is
  OS20C: "hornbeam-pine", // var con pino marittimo
  OS20D: "hornbeam-oak", // var con roverella
  OS30X: "hornbeam", // ostrieto mesoxerofilo
  OS30B: "hornbeam-beech", // var con faggio
  OS30C: "hornbeam-oak", // var con querce varie
  OS31X: "hornbeam", // st dei substrati silicatici
  OS31A: "hornbeam", // st dei substrati silicatici var con castagno
  FR10X: "willow", // saliceto arbustivo ripario
  FR30X: "poplar", // pioppeto ripario
  FR30A: "poplar", // var a pioppo nero
  FR40X: "alder", // alneto di ontano nero
  QU20X: "downy-oak", // querceto acidofilo di roverella a Erica arborea
  QU20A: "downy-oak-pine", // var con pino marittimo
  QU21X: "downy-oak", // st termofilo costiero
  QU30X: "downy-oak", // querceto neutro-calcifilo di roverella
  QU30A: "downy-oak-hornbeam", // var con carpino nero
  QU31A: "downy-oak-hornbeam", // st termofilo costiero var con orniello
  QU31B: "downy-oak-pine", // st termofilo costiero var con conifere varie
  CE10X: "turkey-oak", // cerreta acidofila
  CE10A: "turkey-oak-chestnut", // var con castagno
  CE10B: "turkey-oak", // var con rovere e/o roverella, oaks too
  CE11X: "turkey-oak", // st termofilo
  CE20X: "turkey-oak", // cerreta neutrofila
  CA10X: "chestnut", // castagneto da frutto
  CA20X: "chestnut", // castagneto termofilo
  CA20A: "chestnut-pine", // var con pino marittimo
  CA20B: "chestnut", // var con carpino nero, drawn as the chestnut is
  CA30X: "chestnut", // castagneto acidofilo
  CA30A: "chestnut-oak", // var con rovere e/o roverella
  CA30B: "chestnut-conifer", // var con pino silvestre e/o altre conifere
  CA30C: "chestnut-beech", // var con faggio
  CA30D: "chestnut-oak", // var con cerro
  CA40X: "chestnut", // castagneto neutrofilo
  CA40A: "chestnut", // var con carpino nero
  FA10X: "beech", // faggeta oligotrofica
  FA10A: "beech-chestnut", // var con castagno
  FA11X: "beech", // st ad accrescimento ridotto
  FA20X: "beech", // faggeta mesotrofica
  FA20B: "beech-chestnut", // var con castagno
  LM10X: "mixed-broadleaf", // carpineto misto submontano
  LM20X: "mixed-broadleaf", // acero-tiglio-frassineto di forra
  LM30X: "mixed-broadleaf", // acero-frassineto d'invasione
  PM20X: "mountain-pine", // pineta acidofila di pino silvestre
  BS10X: "mixed-broadleaf", // robinieto
  BS10A: "mixed-broadleaf", // var con latifoglie varie
  BS20X: "mixed-broadleaf", // corileto d'invasione
  BS20A: "mixed-broadleaf", // var con latifoglie varie
  BS30X: "mixed-broadleaf", // boscaglie d'invasione
  BS30C: "aspen", // var a pioppo tremolo e/o gatterino
  BS30F: "mixed-broadleaf", // var a ciliegio
  BS30G: "mixed-broadleaf", // var a orniello
  BS40X: "mixed-broadleaf", // boscaglie rupestri pioniere
  RI10X: "pine", // rimboschimenti mediterranei delle zone costiere
  RI10A: "pine", // var a pino marittimo
  RI20X: "plantation", // rimboschimenti collinari e montani interni
  RI20A: "plantation", // var con pino nero
  RI20D: "plantation", // var con douglasia
}

/** The mark of a river bed's cell while a block is filled: past every type's value. */
const BED = 255

/**
 * The value the tiles hold for the survey's type `code`, or `BED` for a river bed's in the 2025
 * edition, the land use (511x) of ground it gives no type; throws on a code `TYPES` lacks, so a new
 * one is never dropped unseen (`fetch-lig` asks it of each code it fetches).
 */
export const forestValue = (code: string): number => {
  if (code.startsWith("511")) return BED
  const type = TYPES[code]
  if (type === undefined)
    throw new Error(`forest type ${code} not in TYPES (src/tools/forest-types.ts)`)
  return FOREST_TYPES.indexOf(type) + 1
}

/** A polygon ready to fill: its value, its flat rings and its box. */
interface Fill {
  readonly value: number
  readonly rings: ReadonlyArray<ReadonlyArray<number>>
  readonly box: Rect
}

const fillOf = ({ code, rings }: LocalPolygon): Fill => {
  const flat = rings.map((ring) => ring.flat())
  return { value: forestValue(code), rings: flat, box: ringBox(flat[0]!) }
}

/**
 * The forest types of `heightmap`'s land-cover cells, a block at a time as `coverBlocks` gives the
 * cover (row-major, row 0 = south): each cell the value of the 2025 polygon its centre lies in, in a
 * river bed the 2010 one's, 0 in neither.
 */
export const forestBlocks = (
  heightmap: MonzoneMap["heightmap"],
  ed2025: ReadonlyArray<LocalPolygon>,
  ed2010: ReadonlyArray<LocalPolygon>,
): ((block: PixelBlock) => Uint8Array) => {
  const now = ed2025.map(fillOf),
    beds = now.filter(({ value }) => value === BED),
    woods = now.filter(({ value }) => value !== BED),
    before = ed2010.map(fillOf)
  const { cell, x0, y0 } = heightmap,
    anchor = anchorOf(heightmap)
  return (block) => {
    const out = new Uint8Array(block.cols * block.rows),
      fromAnchor = { ...block, c0: block.c0 - anchor.i, r0: block.r0 - anchor.j }
    const west = x0 + block.c0 * cell,
      south = y0 + block.r0 * cell,
      east = west + block.cols * cell,
      north = south + block.rows * cell
    const fill = (list: ReadonlyArray<Fill>, paint: (k: number, value: number) => void) => {
      for (const { value, rings, box } of list)
        if (box[2] >= west && box[0] <= east && box[3] >= south && box[1] <= north)
          fillPolygon(rings, anchor.x, anchor.y, cell, fromAnchor, (k) => paint(k, value))
    }
    fill(beds, (k, value) => (out[k] = value))
    fill(before, (k, value) => {
      if (out[k] === BED) out[k] = value
    })
    for (let k = 0; k < out.length; k++) if (out[k] === BED) out[k] = 0
    fill(woods, (k, value) => (out[k] = value))
    return out
  }
}
